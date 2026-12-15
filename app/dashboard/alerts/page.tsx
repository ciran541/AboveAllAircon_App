import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayInBusinessTz } from "@/lib/appointments";
import { friendlyDay } from "@/lib/friendlyDate";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import AttentionGrid from "../AttentionGrid";
import { loadAttentionLists } from "../attentionData";
import { getAcceptedQuotes } from "@/app/services/quoteService";
import { formatMoney } from "../jobs/jobDates";

export const dynamic = "force-dynamic";

/** The daily cron hasn't reported in for two days (or ever). */
function isCronStale(lastRunAt: string | null): boolean {
  return !lastRunAt || Date.now() - new Date(lastRunAt).getTime() > 48 * 3600 * 1000;
}

/** What each integration is, in the office's words, and what to do when it fails. */
const INTEGRATIONS: Record<string, { name: string; fix: string }> = {
  calendar: {
    name: "Google Calendar",
    fix: "The job's calendar event may be out of date. Open the job and press Retry on the red banner.",
  },
  sheets: {
    name: "Sheets backup",
    fix: "The backup copy of this job wasn't updated. Open the job and press Retry; the job itself is safe.",
  },
  meta_lead: {
    name: "Ad agency leads sheet",
    fix: "The agency's sheet is missing this lead's latest stage. Open the job and press Retry.",
  },
};

/**
 * One inbox for everything that needs a person: integrations that failed
 * (with what to do about it), then the same follow-up lists as the Today page.
 */
export default async function AlertsPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const today = todayInBusinessTz();

  const [{ data: failures }, { data: alertState }, attention, accepted] = await Promise.all([
    admin
      .from("sync_queue")
      .select("job_id, integration, last_error, updated_at")
      .not("last_error", "is", null)
      .order("updated_at", { ascending: false })
      .limit(100),
    admin.from("sync_alert_state").select("last_cron_run_at").eq("id", 1).maybeSingle(),
    loadAttentionLists(today),
    getAcceptedQuotes(),
  ]);

  const jobIds = Array.from(new Set((failures ?? []).map((f) => f.job_id)));
  const names: Record<string, string> = {};
  if (jobIds.length) {
    const { data: jobs } = await admin.from("jobs").select("id, customer_name").in("id", jobIds);
    for (const j of (jobs as any[]) ?? []) names[j.id] = j.customer_name || "Unnamed job";
  }

  // The daily check can't report its own absence, so it's surfaced here.
  const lastCron = alertState?.last_cron_run_at ?? null;
  const cronStale = isCronStale(lastCron);

  const problems = (failures ?? []).length + (cronStale ? 1 : 0);

  return (
    <div className="page-fade-in flex flex-col gap-6 px-7 py-6">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Alerts</h1>
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {problems === 0 && attention.total === 0 && accepted.length === 0
              ? "All clear. Nothing needs you right now."
              : [
                  accepted.length ? `${accepted.length} ${accepted.length === 1 ? "quote" : "quotes"} accepted` : null,
                  problems ? `${problems} system ${problems === 1 ? "problem" : "problems"}` : null,
                  attention.total ? `${attention.total} ${attention.total === 1 ? "thing" : "things"} to follow up` : null,
                ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Link href="/dashboard/logs" className="text-[13px] font-medium text-ink-soft hover:text-ink">
          Technical sync log →
        </Link>
      </header>

      {accepted.length > 0 && (
        <Card className="border-good/30">
          <CardHeader
            title="Quotes accepted online"
            subtitle="They said yes. Check the deposit and give them an installation date."
            actions={<Badge tone="good">{accepted.length}</Badge>}
          />
          <ul className="divide-y divide-line border-t border-line">
            {accepted.map((a) => (
              <li key={a.jobId}>
                <Link href={`/dashboard/jobs/${a.jobId}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-canvas/60">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">{a.name}</span>
                    <span className="block text-xs text-ink-muted">
                      {new Date(a.acceptedAt).toLocaleString("en-SG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" })}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-ink tabular-nums">{formatMoney(a.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Calendar & backups"
          subtitle="Things the app tried to update elsewhere and couldn't."
          actions={problems ? <Badge tone="bad">{problems}</Badge> : <Badge tone="good">All working</Badge>}
        />
        {problems === 0 ? (
          <EmptyState compact title="Everything is in sync.">
            Calendar events, the Sheets backup and the agency sheet are all up to date.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {cronStale && (
              <li className="flex flex-col gap-1 px-5 py-3.5">
                <span className="text-sm font-medium text-ink">The daily sync check hasn&apos;t run for over two days</span>
                <span className="text-[13px] text-ink-muted">
                  {lastCron ? `Last ran ${friendlyDay(lastCron.slice(0, 10), today)?.toLowerCase()}.` : "It has never run."}{" "}
                  Failed updates won&apos;t be retried automatically until it does. Check the cron job in Vercel.
                </span>
              </li>
            )}
            {(failures ?? []).map((f) => {
              const info = INTEGRATIONS[f.integration] ?? { name: f.integration, fix: "Open the job and press Retry." };
              return (
                <li key={`${f.job_id}-${f.integration}`}>
                  <Link href={`/dashboard/jobs/${f.job_id}`} className="flex items-start gap-4 px-5 py-3.5 hover:bg-canvas/60">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink">{names[f.job_id] ?? "A job"}</span>
                        <Badge tone="bad">{info.name}</Badge>
                      </div>
                      <p className="mt-1 text-[13px] text-ink-soft">{info.fix}</p>
                      {f.last_error && (
                        <p className="mt-0.5 truncate text-xs text-ink-muted" title={f.last_error}>
                          Error: {f.last_error}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 pt-0.5 text-xs text-ink-muted">
                      {f.updated_at ? friendlyDay(String(f.updated_at).slice(0, 10), today) : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <section className="ov-section">
        <div className="ov-section-head">
          <h2 className="ov-section-title">
            To follow up
            {attention.total > 0 && <span className="ov-section-sub">{attention.total} items</span>}
          </h2>
        </div>
        <AttentionGrid attention={attention} />
      </section>
    </div>
  );
}
