import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth";
import { addDays, todayInBusinessTz } from "@/lib/appointments";
import { isOverdue } from "./jobDates";
import { getAcceptedQuotes } from "@/app/services/quoteService";
import JobsClient from "./JobsClient";
import { getStageDB } from "@/lib/constants";
import { getCachedStaffProfiles } from "@/lib/staffCache";

export const dynamic = "force-dynamic";

/** Max jobs fetched per Kanban lane. */
const KANBAN_PER_STAGE = 40;
/** Jobs per page in list view (keyset pagination). */
const LIST_PAGE_SIZE = 50;

/**
 * Only what a board card or list row actually shows (JobColumn, JobListView).
 *
 * This used to be ~45 columns including notes and the quotation text blobs,
 * for up to 340 jobs, all serialized into the page. The stage pop-ups that
 * need the rest load the full row on demand — see loadFullJob in JobsClient.
 */
const JOB_SELECT = [
  "id", "stage", "status", "assigned_to",
  "customer_name", "customer_phone", "customer_address",
  "service_type", "ac_brand", "unit_count",
  "visit_date", "job_date", "second_visit_date", "expiry_date",
  "payment_status", "quoted_amount", "created_at", "loss_reason",
].join(",");

/** The columns the board's stage lanes cover, as DB values (Completed aside). */
const ACTIVE_STAGES = ["Site Visit Scheduled", "Quotation Sent", "Job Scheduled", "In Progress", "Second Visit", "Job Done (Payment Pending)"];

/** Narrow columns for counting and totalling, never for display. */
const STATS_SELECT = "id,stage,status,quoted_amount,payment_status,visit_date,job_date,second_visit_date,expiry_date";

/** A job nobody has closed or marked lost. */
const OPEN_ONLY = "status.is.null,status.eq.open";

/** PostgREST needs values with spaces or brackets in double quotes. */
const quoted = (value: string) => `"${value}"`;

/**
 * The one-click filters. Each is an or() group; overdue mirrors isOverdue()
 * in jobDates.ts stage by stage. The >= 2000-01-01 guards keep a blank date
 * (these columns are text) from counting as "in the past".
 */
function quickFilter(name: string, today: string): string | null {
  const real = (col: string) => `${col}.gte.2000-01-01`;
  switch (name) {
    case "today":
      return `visit_date.eq.${today},job_date.eq.${today},second_visit_date.eq.${today}`;
    case "overdue":
      return [
        `and(stage.eq.${quoted("Site Visit Scheduled")},${real("visit_date")},visit_date.lt.${today})`,
        `and(stage.eq.${quoted("Quotation Sent")},${real("expiry_date")},expiry_date.lt.${today})`,
        `and(stage.in.(${quoted("Job Scheduled")},${quoted("In Progress")}),${real("job_date")},job_date.lt.${today})`,
        `and(stage.eq.${quoted("Second Visit")},or(and(${real("second_visit_date")},second_visit_date.lt.${today}),and(second_visit_date.is.null,${real("job_date")},job_date.lt.${today})))`,
        `and(stage.eq.${quoted("Job Done (Payment Pending)")},${real("job_date")},job_date.lt.${today})`,
      ].join(",");
    case "unpaid":
      return `stage.eq.${quoted("Job Done (Payment Pending)")},and(stage.eq.Completed,payment_status.eq.Pending)`;
    case "expiring":
      return `and(stage.eq.${quoted("Quotation Sent")},expiry_date.gte.${today},expiry_date.lte.${addDays(today, 7)})`;
    default:
      return null;
  }
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    service?: string;
    stage?: string;
    source?: string;
    view?: string;
    date_from?: string;
    date_to?: string;
    quick?: string;
    cursor_created_at?: string;
    cursor_id?: string;
  }>;
}) {
  const supabase = await createClient();
  const params = await searchParams;
  const q         = params.q?.trim() || "";
  const service   = params.service || "All";
  const stage     = params.stage   || "All";
  const source    = params.source  || "All";
  const view      = params.view    || "board";
  const dateFrom  = params.date_from || "";
  const dateTo    = params.date_to   || "";
  const today     = todayInBusinessTz();
  const quick     = quickFilter(params.quick || "", today) ? params.quick! : "";

  // The search text goes inside a PostgREST or() filter, where , ( ) are
  // syntax and % * are wildcards — strip them so a search like "Blk 12, #03"
  // can't break (or rewrite) the filter.
  const term = q.replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ").trim();

  // ── Builds a Supabase query with all filters applied.
  // Every or() group is collected and sent as ONE or=(and(or(..),or(..)))
  // condition, so several groups are always ANDed together, whatever PostgREST
  // does with a repeated or= parameter.
  function applyFilters(query: any, { openOnly = false }: { openOnly?: boolean } = {}) {
    const groups: string[] = [];
    if (openOnly || quick) groups.push(OPEN_ONLY);
    const quickGroup = quickFilter(quick, today);
    if (quickGroup) groups.push(quickGroup);

    if (service !== "All") query = query.eq("service_type", service);

    if (stage !== "All") {
      const dbStage = getStageDB(stage);
      query = query.eq("stage", dbStage);
    }

    if (source !== "All") query = query.eq("source", source);

    // Text search — one query now that contact details live on the job.
    if (term) {
      groups.push(
        [
          "customer_name", "customer_phone", "customer_address",
          "ac_brand", "service_report_no", "notes", "visit_phone",
        ].map((column) => `${column}.ilike.%${term}%`).join(",")
      );
    }

    // Date range filter — matches jobs where ANY of visit_date, job_date,
    // or second_visit_date falls within [dateFrom, dateTo].
    if (dateFrom && dateTo) {
      groups.push(
        `and(visit_date.gte.${dateFrom},visit_date.lte.${dateTo}),` +
        `and(job_date.gte.${dateFrom},job_date.lte.${dateTo}),` +
        `and(second_visit_date.gte.${dateFrom},second_visit_date.lte.${dateTo})`
      );
    } else if (dateFrom) {
      groups.push(`visit_date.gte.${dateFrom},job_date.gte.${dateFrom},second_visit_date.gte.${dateFrom}`);
    } else if (dateTo) {
      groups.push(`visit_date.lte.${dateTo},job_date.lte.${dateTo},second_visit_date.lte.${dateTo}`);
    }

    if (groups.length === 1) query = query.or(groups[0]);
    else if (groups.length > 1) query = query.or(`and(${groups.map((g) => `or(${g})`).join(",")})`);
    return query;
  }

  const hasFilters = !!(term || service !== "All" || stage !== "All" || source !== "All" || dateFrom || dateTo || quick);

  // Counts for the quick-filter chips: across every open job, whatever else
  // is filtered, so the chips always say how big each pile really is.
  const chipStatsPromise = Promise.all([
    supabase.from("jobs").select(STATS_SELECT).in("stage", ACTIVE_STAGES).or(OPEN_ONLY).limit(5000),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("stage", "Completed").eq("payment_status", "Pending").or(OPEN_ONLY),
  ]).then(([active, completedUnpaid]) => {
    const rows = (active.data ?? []) as any[];
    const weekAhead = addDays(today, 7);
    const onDay = (r: any) => [r.visit_date, r.job_date, r.second_visit_date].some((d) => d?.slice(0, 10) === today);
    return {
      overdue: rows.filter((r) => isOverdue(r, r.stage === "In Progress" ? "First Visit" : r.stage, today)).length,
      today: rows.filter(onDay).length,
      unpaid: rows.filter((r) => r.stage === "Job Done (Payment Pending)").length + (completedUnpaid.count ?? 0),
      expiring: rows.filter((r) => r.stage === "Quotation Sent" && r.expiry_date && r.expiry_date >= today && r.expiry_date <= weekAhead).length,
      rows,
    };
  });

  let initialJobs: any[] = [];
  let hasNextPage = false;
  let staffProfiles: { id: string; role: string; full_name?: string; email?: string }[] = [];
  /** Real size and value of each board lane, keyed by DB stage. amount null = not shown. */
  const laneTotals: Record<string, { count: number; amount: number | null }> = {};
  let chipCounts: { overdue: number; today: number; unpaid: number; expiring: number } | null = null;

  // Parallelize auth check, staff profiles, and jobs fetch. getAuthUser is
  // shared with the layout's check and redirects to /login on its own.
  const userPromise = getAuthUser();
  const profilesPromise = getCachedStaffProfiles();
  // Reads with the service role, so only once the sign-in check has passed.
  const acceptedPromise = userPromise.then((user) => (user.role === "admin" ? getAcceptedQuotes() : []));
  acceptedPromise.catch(() => {}); // a failed sign-in redirects through userPromise

  if (view === "list") {
    const { cursor_created_at, cursor_id } = params;
    let query = applyFilters(
      supabase
        .from("jobs")
        .select(JOB_SELECT)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(LIST_PAGE_SIZE + 1)
    );

    if (cursor_created_at && cursor_id) {
      query = query.or(`created_at.lt.${cursor_created_at},and(created_at.eq.${cursor_created_at},id.lt.${cursor_id})`);
    }

    const [, profilesRes, jobsRes, chipStats] = await Promise.all([userPromise, profilesPromise, query, chipStatsPromise]);
    chipCounts = { overdue: chipStats.overdue, today: chipStats.today, unpaid: chipStats.unpaid, expiring: chipStats.expiring };

    const rows = jobsRes.data || [];
    hasNextPage = rows.length > LIST_PAGE_SIZE;
    initialJobs = hasNextPage ? rows.slice(0, LIST_PAGE_SIZE) : rows;
    staffProfiles = (profilesRes || []).map((p: any) => ({ ...p, email: p.email || "" }));
  } else {
    // Pipeline view - we fetch active stages, but if a specific stage filter is active, we might narrow it down
    let activeStages = ["Site Visit Scheduled", "Quotation Sent", "Job Scheduled", "In Progress", "Second Visit", "Job Done (Payment Pending)"];
    
    // If a stage filter is active, only show that stage
    if (stage !== "All") {
      activeStages = [getStageDB(stage)];
    }

    // The board shows open jobs only: closed / lost ones live in the list.
    const qActive = applyFilters(supabase.from("jobs").select(JOB_SELECT).in("stage", activeStages).order("created_at", { ascending: false }).limit(300), { openOnly: true });
    const qCompleted = stage === "All" || stage === "Completed" 
      ? applyFilters(supabase.from("jobs").select(JOB_SELECT).eq("stage", "Completed").order("created_at", { ascending: false }).limit(KANBAN_PER_STAGE), { openOnly: true })
      : null;
    // True per-lane counts and money (the lanes only load KANBAN_PER_STAGE
    // cards). Unfiltered, the chip query already has every row needed.
    const qLaneStats = hasFilters
      ? applyFilters(supabase.from("jobs").select(STATS_SELECT).in("stage", activeStages).limit(5000), { openOnly: true })
      : null;
    const qCompletedCount = stage === "All" || stage === "Completed"
      ? applyFilters(supabase.from("jobs").select("id", { count: "exact", head: true }).eq("stage", "Completed"), { openOnly: true })
      : null;

    const [, profilesRes, activeRes, completedRes, chipStats, laneStatsRes, completedCountRes] = await Promise.all([
      userPromise, 
      profilesPromise, 
      qActive, 
      qCompleted || Promise.resolve({ data: [] }),
      chipStatsPromise,
      qLaneStats || Promise.resolve(null),
      qCompletedCount || Promise.resolve(null),
    ]);

    const laneRows = ((laneStatsRes as any)?.data ?? (hasFilters ? [] : chipStats.rows)) as any[];
    for (const row of laneRows) {
      const lane = (laneTotals[row.stage] ??= { count: 0, amount: 0 });
      lane.count += 1;
      lane.amount = (lane.amount ?? 0) + (Number(row.quoted_amount) || 0);
    }
    if (completedCountRes) laneTotals["Completed"] = { count: (completedCountRes as any).count ?? 0, amount: null };
    chipCounts = { overdue: chipStats.overdue, today: chipStats.today, unpaid: chipStats.unpaid, expiring: chipStats.expiring };

    const allActive = activeRes.data || [];
    const grouped: Record<string, any[]> = {};
    for (const job of allActive) {
      if (!grouped[job.stage]) grouped[job.stage] = [];
      if (grouped[job.stage].length < KANBAN_PER_STAGE) grouped[job.stage].push(job);
    }

    const merged = [...Object.values(grouped).flat(), ...(completedRes.data || [])];
    // Deduplicate by id — guards against edge cases where the same job
    // appears in both the active and completed queries
    const seen = new Map<string, any>();
    for (const job of merged) {
      if (!seen.has(job.id)) seen.set(job.id, job);
    }
    initialJobs = Array.from(seen.values());
    staffProfiles = (profilesRes || []).map((p: any) => ({ ...p, email: p.email || "" }));
  }

  const userId = (await userPromise).id;

  // ── Cursor for next page (list view) ────────────────────────────────────────
  const lastJob = initialJobs[initialJobs.length - 1];
  const nextCursor =
    hasNextPage && lastJob
      ? { created_at: lastJob.created_at, id: lastJob.id }
      : null;

  return (
    <JobsClient
      initialJobs={initialJobs}
      userId={userId}
      role={"admin"}
      staffProfiles={staffProfiles}
      initialFilters={{ q, service, stage, source, view, dateFrom, dateTo, quick }}
      nextCursor={nextCursor}
      laneTotals={laneTotals}
      chipCounts={chipCounts}
      acceptedJobIds={(await acceptedPromise).map((a) => a.jobId)}
    />
  );
}
