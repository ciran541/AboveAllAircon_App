"use client";

import { useState, useTransition, useCallback, useMemo, useRef, useEffect } from "react";
import JobColumn from "./JobColumn";
import JobListView from "./JobListView";
import JobModal from "./JobModal";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { SiteVisitModal, QuotationModal, WhatsAppTemplateModal, ConfirmJobModal, SecondVisitModal, CompleteJobModal } from "@/components/StageModals";
import { updateJobStage, deleteJob, updateJobFields, closeJobsAsLost, restoreJobs } from "@/app/actions/jobActions";
import { JOB_STAGES, getStageDisplay, getStageDB, LEAD_SOURCES, LOSS_REASONS, getSourceDisplay } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { createQuoteLink } from "@/app/actions/quoteActions";
import { quoteUrl, type QuoteLinkInput, type QuoteLinkState } from "@/lib/onlineQuote";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/components/ui/cn";

/**
 * The board loads only card fields (see JOB_SELECT in page.tsx). The stage
 * pop-ups read and write the rest (quotation text, times, payments), so they
 * get the full row, never a card: a pop-up prefilled from a card would show
 * blanks and save them over the real values.
 */
const FULL_JOB_SELECT = "*";

export type Job = {
  id: string;
  created_by: string;
  assigned_to: string | null;
  stage: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_address: string | null;
  customer_unit_type?: string | null;
  customer_email?: string | null;
  service_type: string;
  ac_brand: string;
  unit_count: number;
  visit_date: string | null;
  visit_time: string | null;
  visit_phone: string | null;
  job_date: string | null;
  job_time: string | null;
  payment_status: string;
  notes: string;
  labor_cost: number;
  quoted_amount: number;
  material_cost?: number;
  priority: string;
  source: string;
  service_report_no: string | null;
  internal_notes: string | null;
  quoted_date: string | null;
  expiry_date: string | null;
  status: string;
  loss_reason: string | null;
  closed_at: string | null;
  created_at: string;
  deposit_amount?: number;
  deposit_collected?: number;
  cv_redeemed?: boolean;
  cv_amount?: number;
  final_payment_collected?: number;
  quotation_breakdown?: string | null;
  quotation_materials?: string | null;
  quotation_warranty?: string | null;
  engineer_name?: string | null;
  google_calendar_event_id?: string | null;
  visit_event_id?: string | null;
  job_event_id?: string | null;
  second_visit_event_id?: string | null;
  second_visit_date?: string | null;
  second_visit_time?: string | null;
};


export const STAGES = JOB_STAGES;
export const STAGE_DISPLAY: Record<string, string> = { "In Progress": "First Visit" };
export const getStageDisplayLocal = getStageDisplay;

export default function JobsClient({
  initialJobs,
  userId,
  role,
  staffProfiles,
  initialFilters,
  nextCursor,
  laneTotals = {},
  chipCounts = null,
  acceptedJobIds = [],
}: {
  initialJobs: Job[];
  userId: string;
  role: "admin" | "staff";
  staffProfiles: { id: string; role: string; full_name?: string; email?: string }[];
  initialFilters: { q: string; service: string; stage: string; source: string; view: string; dateFrom: string; dateTo: string; quick?: string };
  nextCursor: { created_at: string; id: string } | null;
  /** Real size and value of each lane, keyed by DB stage (lanes only load 40 cards). */
  laneTotals?: Record<string, { count: number; amount: number | null }>;
  /** Jobs whose customer accepted the quote online and are waiting for a date. */
  acceptedJobIds?: string[];
  /** How many open jobs each quick filter would show. */
  chipCounts?: { overdue: number; today: number; unpaid: number; expiring: number } | null;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [jobs, setJobs] = useState<Job[]>(initialJobs);
  const toast = useToast();

  // Full-row requests started on drag start, consumed on drop.
  const fullJobRequests = useRef(new Map<string, Promise<Job | null>>());
  const loadFullJob = useCallback((jobId: string): Promise<Job | null> => {
    let request = fullJobRequests.current.get(jobId);
    if (!request) {
      request = Promise.resolve(
        createClient().from("jobs").select(FULL_JOB_SELECT).eq("id", jobId).single()
      ).then(({ data, error }) => {
        if (error || !data) {
          fullJobRequests.current.delete(jobId);
          return null;
        }
        return data as unknown as Job;
      });
      fullJobRequests.current.set(jobId, request);
    }
    return request;
  }, []);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  // Delete confirmation state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [jobToDelete, setJobToDelete] = useState<Job | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // URL-driven filter state (initialised from server-side searchParams)
  const [searchTermRaw, setSearchTermRaw] = useState(initialFilters.q);
  const [serviceTypeFilter, setServiceTypeFilter] = useState(initialFilters.service);
  const [stageFilter, setStageFilter] = useState(initialFilters.stage);
  const [sourceFilter, setSourceFilter] = useState(initialFilters.source);
  const [viewMode, setViewMode] = useState<"board" | "list">(initialFilters.view === "list" ? "list" : "board");
  const [dateFrom, setDateFrom] = useState(initialFilters.dateFrom);
  const [dateTo, setDateTo] = useState(initialFilters.dateTo);
  const [quickFilter, setQuickFilter] = useState(initialFilters.quick || "");

  // ── Bulk selection (list view) ──
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeReason, setCloseReason] = useState<string>(LOSS_REASONS[0]);
  const [closeReasonOther, setCloseReasonOther] = useState("");
  const [closing, setClosing] = useState(false);
  // Deletes wait for the Undo note to close before they really happen.
  const pendingDeletes = useRef(new Set<string>());
  const [showDateFilter, setShowDateFilter] = useState(!!(initialFilters.dateFrom || initialFilters.dateTo));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTerm = searchTermRaw;

  // Stage action modals
  const [pendingJob, setPendingJob] = useState<Job | null>(null);
  const [targetStage, setTargetStage] = useState<string>("");
  const [showSiteVisitModal, setShowSiteVisitModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [showWhatsAppTemplate, setShowWhatsAppTemplate] = useState(false);
  const [whatsappText, setWhatsappText] = useState("");
  const [quoteLink, setQuoteLink] = useState<QuoteLinkState | null>(null);
  const [showConfirmJobModal, setShowConfirmJobModal] = useState(false);
  const [showSecondVisitModal, setShowSecondVisitModal] = useState(false);
  const [showCompleteJobModal, setShowCompleteJobModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [isPending, startTransition] = useTransition();

  // ── URL-based filter helpers ──────────────────────────────────────────────
  const pushFilters = useCallback((overrides: Record<string, string>) => {
    const sp = new URLSearchParams({
      q:          searchTermRaw,
      service:    serviceTypeFilter,
      stage:      stageFilter,
      source:     sourceFilter,
      view:       viewMode,
      date_from:  dateFrom,
      date_to:    dateTo,
      quick:      quickFilter,
      ...overrides,
    });
    // Strip defaults to keep URLs clean
    ["q", "service", "stage", "source", "quick"].forEach(k => { if (sp.get(k) === "All" || sp.get(k) === "") sp.delete(k); });
    if (sp.get("view") === "board") sp.delete("view");
    if (!sp.get("date_from")) sp.delete("date_from");
    if (!sp.get("date_to")) sp.delete("date_to");
    router.push(`${pathname}?${sp.toString()}`);
  }, [searchTermRaw, serviceTypeFilter, stageFilter, sourceFilter, viewMode, dateFrom, dateTo, quickFilter, pathname, router]);

  // Debounced search — waits 300ms after typing stops before pushing to URL
  const setSearchTerm = useCallback((val: string) => {
    setSearchTermRaw(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => pushFilters({ q: val }), 300);
  }, [pushFilters]);

  // Keep jobs in sync when server sends fresh data (after navigation)
  // Deduplicate by id to guard against React duplicate key warnings
  useEffect(() => {
    const seen = new Map<string, Job>();
    for (const j of initialJobs) {
      // Deleted here, but the real delete waits for the Undo note to close.
      if (pendingDeletes.current.has(j.id)) continue;
      if (!seen.has(j.id)) seen.set(j.id, j);
    }
    setJobs(Array.from(seen.values()));
  }, [initialJobs]);

  const normalizeStage = getStageDisplay;

  // Group jobs by stage for optimized Kanban rendering
  const groupedJobs = useMemo(() => {
    const groups: Record<string, Job[]> = {};
    STAGES.forEach(s => groups[s] = []);
    jobs.forEach(j => {
      const stage = normalizeStage(j.stage);
      if (groups[stage]) groups[stage].push(j);
    });
    return groups;
  }, [jobs]);

  const filteredJobs = jobs;

  const advanceStageJobsClient = async (jobId: string, newStage: string, updates: any, before?: Partial<Job>, onSettled?: (saved: boolean) => void) => {
    setActionLoading(true);
    const dbStage = getStageDB(newStage);
    const finalUpdates = { stage: dbStage, ...updates };
    // Exactly what this move changes, as it was before — the Undo payload.
    const revert: Record<string, any> | null = before
      ? Object.fromEntries(Object.keys(finalUpdates).map((k) => [k, (before as any)[k] ?? null]))
      : null;

    // Optimistic Update
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...finalUpdates } : j)));

    startTransition(async () => {
      const result = await updateJobStage(jobId, newStage, updates);
      if (result.error) {
        toast.error(`Couldn't update the job: ${result.error}`);
        router.refresh(); // rollback on error
      } else {
        const name = before?.customer_name || "the job";
        toast.success(`Moved ${name} to ${getStageDisplay(dbStage)}.`, revert ? {
          action: {
            label: "Undo",
            onClick: async () => {
              setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...revert } : j)));
              const undo = await updateJobFields(jobId, revert);
              if (undo.error) {
                toast.error(`Couldn't undo: ${undo.error}`);
                router.refresh();
              } else {
                toast.info(`${name} is back in ${getStageDisplay(revert.stage)}.`);
              }
            },
          },
        } : undefined);
      }
      setActionLoading(false);
      onSettled?.(!result.error);
    });
  };

  const handleDragDrop = async (jobId: string, newStage: string) => {
    const card = jobs.find((j) => j.id === jobId);
    if (!card) return;

    const currentIndex = JOB_STAGES.indexOf(normalizeStage(card.stage) as any);
    const newIndex = JOB_STAGES.indexOf(newStage as any);

    if (newIndex < currentIndex) {
      fullJobRequests.current.delete(jobId);
      toast.info("Jobs only move forward. To go back a stage, open the job and edit it.");
      return;
    }

    // Every stage below opens a pop-up that needs the full job. Usually
    // already loaded, since the request started when the drag did.
    const fullJob = await loadFullJob(jobId);
    fullJobRequests.current.delete(jobId); // never reuse a possibly stale copy
    if (!fullJob) {
      toast.error("Couldn't load this job's details. Check your connection and try again.");
      return;
    }
    const job = { ...card, ...fullJob };

    if (newStage === "Site Visit Scheduled") {
      setPendingJob(job);
      setShowSiteVisitModal(true);
      return;
    }
    if (newStage === "Quotation Sent") {
      setPendingJob(job);
      setShowQuotationModal(true);
      return;
    }
    if (newStage === "Job Scheduled" || newStage === "First Visit") {
      setPendingJob(job);
      setTargetStage(newStage);
      setShowConfirmJobModal(true);
      return;
    }
    if (newStage === "Second Visit") {
      setPendingJob(job);
      setShowSecondVisitModal(true);
      return;
    }
    if (newStage === "Job Done (Payment Pending)" || newStage === "Completed") {
      setPendingJob(job);
      setTargetStage(newStage);
      setShowCompleteJobModal(true);
      return;
    }

    // Map "First Visit" back to DB value "In Progress" for now
    await advanceStageJobsClient(jobId, newStage, {}, job);
  };

  const handleSiteVisitSubmit = async (updates: any) => {
    if (!pendingJob) return;
    await advanceStageJobsClient(pendingJob.id, "Site Visit Scheduled", updates, pendingJob);
    setShowSiteVisitModal(false);
    setPendingJob(null);
  };

  const handleQuotationSubmit = async (updates: any, wpText: string, link: QuoteLinkInput) => {
    if (!pendingJob) return;
    const jobId = pendingJob.id;
    setQuoteLink({ state: "loading" });
    // The link copies what's saved on the job, so it waits for the save.
    await advanceStageJobsClient(jobId, "Quotation Sent", updates, pendingJob, async (saved) => {
      if (!saved) return setQuoteLink({ state: "failed", error: "The quotation didn't save." });
      const result = await createQuoteLink(jobId, link).catch(() => null);
      setQuoteLink(result?.quote
        ? { state: "ready", url: quoteUrl(result.quote.token, window.location.origin) }
        : { state: "failed", error: result?.error ?? "The online link couldn't be created." });
    });
    setWhatsappText(wpText);
    setShowQuotationModal(false);
    setShowWhatsAppTemplate(true);
  };

  const handleConfirmJobSubmit = async (updates: any) => {
    if (!pendingJob) return;
    await advanceStageJobsClient(pendingJob.id, targetStage || "Job Scheduled", updates, pendingJob);
    setShowConfirmJobModal(false);
    setPendingJob(null);
    setTargetStage("");
  };

  const handleSecondVisitSubmit = async (updates: any) => {
    if (!pendingJob) return;
    await advanceStageJobsClient(pendingJob.id, "Second Visit", updates, pendingJob);
    setShowSecondVisitModal(false);
    setPendingJob(null);
  };

  const handleCompleteJobSubmit = async (updates: any) => {
    if (!pendingJob) return;

    // Automatically move to "Completed" if user marked it as "Paid"
    let finalStage = targetStage || "Job Done (Payment Pending)";
    if (updates.payment_status === "Paid") {
      finalStage = "Completed";
    }

    await advanceStageJobsClient(pendingJob.id, finalStage, updates, pendingJob);
    setShowCompleteJobModal(false);
    setPendingJob(null);
    setTargetStage("");
  };


  const openNewJob = () => { setSelectedJob(null); setIsModalOpen(true); };

  // ?new=1 (from the Ctrl+K palette) opens the New job form once, then drops
  // the parameter so a refresh doesn't open it again.
  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete("new");
    router.replace(sp.toString() ? `${pathname}?${sp}` : pathname);
    openNewJob();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Keyboard: N = new job, / = search. Ignored while typing or in a dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openNewJob();
      } else if (e.key === "/") {
        e.preventDefault();
        (document.getElementById("jobs-search") as HTMLInputElement | null)?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openJobDetail = (job: Job) => { router.push(`/dashboard/jobs/${job.id}`); };

  const handleSaveJob = (savedJob: Job) => {
    const isExisting = jobs.some((j) => j.id === savedJob.id);
    if (isExisting) setJobs(jobs.map((j) => (j.id === savedJob.id ? savedJob : j)));
    else setJobs([savedJob, ...jobs]);
    setIsModalOpen(false);
  };

  const requestDeleteJob = (job: Job) => {
    setJobToDelete(job);
    setShowDeleteModal(true);
  };

  const confirmDeleteJob = async () => {
    if (!jobToDelete) return;
    const target = jobToDelete;

    // The card goes at once; the real delete waits until the Undo note
    // closes. Closing the tab inside that window simply cancels the delete,
    // which is the safe way round.
    setJobs((prev) => prev.filter((j) => j.id !== target.id));
    setShowDeleteModal(false);
    setJobToDelete(null);
    setDeleteLoading(false);
    pendingDeletes.current.add(target.id);

    toast.success(`Deleted the job for ${target.customer_name || "this customer"}.`, {
      action: {
        label: "Undo",
        onClick: () => {
          pendingDeletes.current.delete(target.id);
          setJobs((prev) => (prev.some((j) => j.id === target.id) ? prev : [target, ...prev]));
        },
      },
      onExpire: async () => {
        if (!pendingDeletes.current.delete(target.id)) return;
        const result = await deleteJob(target.id);
        if (result.error) {
          toast.error(`Couldn't delete the job: ${result.error}`);
          router.refresh(); // restore true server state
        }
      },
    });
  };

  // ── Bulk: mark selected jobs as lost ──
  const toggleSelected = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const confirmCloseSelected = async () => {
    const reason = closeReason === "Other" ? closeReasonOther.trim() : closeReason;
    if (!reason) {
      toast.error("Please say why these jobs didn't go ahead.");
      return;
    }
    const ids = Array.from(selected);
    setClosing(true);
    const result = await closeJobsAsLost(ids, reason);
    setClosing(false);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    setShowCloseModal(false);
    setSelected(new Set());
    const closedIds = new Set(result.closed.map((s) => s.id));
    setJobs((prev) => prev.filter((j) => !closedIds.has(j.id)));
    const n = result.closed.length;
    const extra = [
      result.skipped ? `${result.skipped} already closed` : null,
      result.failed.length ? `${result.failed.length} failed` : null,
    ].filter(Boolean).join(", ");
    toast.success(`Marked ${n} job${n === 1 ? "" : "s"} as lost${extra ? ` (${extra})` : ""}.`, n ? {
      action: {
        label: "Undo",
        onClick: async () => {
          const undo = await restoreJobs(result.closed);
          if (undo.failed) toast.error(`Restored ${undo.restored}, but ${undo.failed} couldn't be restored.`);
          else toast.info(`Restored ${undo.restored} job${undo.restored === 1 ? "" : "s"}.`);
          router.refresh();
        },
      },
      onExpire: () => router.refresh(),
    } : undefined);
  };

  const hasActiveFilters = !!(searchTerm || serviceTypeFilter !== "All" || stageFilter !== "All" || sourceFilter !== "All" || dateFrom || dateTo || quickFilter);

  // A sentence about the board rather than a bare count. Uses the server's
  // real totals where it has them: lanes only load their first 40 cards.
  const laneCount = Object.entries(laneTotals).filter(([s]) => s !== "Completed").reduce((n, [, t]) => n + t.count, 0);
  const openCount = laneCount || jobs.filter((j) => getStageDisplay(j.stage) !== "Completed").length;
  const summary = hasActiveFilters
    ? viewMode === "board"
      ? `${openCount} open ${openCount === 1 ? "job matches" : "jobs match"} your filters`
      : `${jobs.length}${nextCursor ? "+" : ""} ${jobs.length === 1 ? "job matches" : "jobs match"} your filters`
    : `${openCount} open`;

  const setQuick = (name: string) => {
    const next = quickFilter === name ? "" : name;
    setQuickFilter(next);
    setSelected(new Set());
    pushFilters({ quick: next });
  };
  const CHIPS: { key: string; label: string; count?: number; tone: "bad" | "brand" | "warn" | "neutral" }[] = [
    { key: "overdue", label: "Overdue", count: chipCounts?.overdue, tone: "bad" },
    { key: "today", label: "Today", count: chipCounts?.today, tone: "brand" },
    { key: "unpaid", label: "Awaiting payment", count: chipCounts?.unpaid, tone: "warn" },
    { key: "expiring", label: "Quotes expiring", count: chipCounts?.expiring, tone: "neutral" },
  ];

  const clearFilters = () => {
    setSearchTermRaw(""); setServiceTypeFilter("All"); setStageFilter("All"); setSourceFilter("All");
    setDateFrom(""); setDateTo(""); setShowDateFilter(false); setQuickFilter(""); setSelected(new Set());
    pushFilters({ q: "", service: "All", stage: "All", source: "All", date_from: "", date_to: "", quick: "" });
  };

  const viewButton = (mode: "board" | "list", label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => { setViewMode(mode); pushFilters({ view: mode }); }}
      aria-pressed={viewMode === mode}
      aria-label={`${label} view`}
      title={`${label} view`}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors",
        viewMode === mode ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink"
      )}
    >
      {icon}
      <span className="hidden min-[1400px]:inline">{label}</span>
    </button>
  );

  return (
    <div className={cn("page-fade-in flex min-h-0 flex-1 flex-col", isFullscreen && "fixed inset-0 z-[1000] overflow-hidden bg-canvas")}>
      {/* ── Header ── */}
      <header className="flex shrink-0 flex-col gap-3 border-b border-line bg-surface px-7 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink">Jobs</h1>
            <p className="text-[13px] whitespace-nowrap text-ink-muted">{summary}</p>
          </div>
          <div className="order-last flex w-full flex-wrap items-center gap-2 min-[1240px]:order-none min-[1240px]:mr-auto min-[1240px]:ml-1 min-[1240px]:w-auto" role="group" aria-label="Quick filters" data-tour="quick-filters">
            {CHIPS.map((chip) => {
              const active = quickFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setQuick(chip.key)}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
                    active ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink"
                  )}
                >
                  {chip.label}
                  {chip.count !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums",
                        active ? "bg-white/20 text-white"
                          : chip.count === 0 ? "bg-surface-muted text-ink-muted"
                          : chip.tone === "bad" ? "bg-bad-soft text-bad"
                          : chip.tone === "warn" ? "bg-warn-soft text-warn"
                          : chip.tone === "brand" ? "bg-brand-soft text-brand"
                          : "bg-surface-muted text-ink-soft"
                      )}
                    >
                      {chip.count}
                    </span>
                  )}
                </button>
              );
            })}
            {quickFilter === "overdue" && viewMode === "board" && (
              <button
                type="button"
                onClick={() => { setViewMode("list"); pushFilters({ view: "list" }); }}
                className="ml-1 text-[13px] font-medium text-brand hover:text-brand-hover"
              >
                Clean these up in the list →
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-[10px] bg-surface-muted p-1" data-tour="view-switch">
              {viewButton("board", "Board", (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="5" height="16" rx="1"/>
                </svg>
              ))}
              {viewButton("list", "List", (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>
                </svg>
              ))}
            </div>
            <Button
              variant="ghost"
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={isFullscreen ? "Exit full screen" : "Full screen"}
              aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
              className="w-10 px-0"
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {isFullscreen
                    ? <path d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3"/>
                    : <path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/>}
                </svg>
              }
            />
            <Button
              variant="primary"
              onClick={openNewJob}
              icon={
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14"/>
                </svg>
              }
            >
              New job
              <kbd className="ml-1 hidden rounded border border-white/30 px-1 text-[10px] font-medium text-white/80 min-[1400px]:inline">N</kbd>
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative max-w-xs min-w-48 flex-1">
            <svg
              width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <Input
              placeholder="Search name, phone, address…"
              id="jobs-search"
              aria-label="Search jobs (press /)"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 pl-9"
            />
          </div>

          <Select
            aria-label="Service"
            value={serviceTypeFilter}
            onChange={(e) => { setServiceTypeFilter(e.target.value); pushFilters({ service: e.target.value }); }}
            className="h-9 w-auto"
          >
            <option value="All">All services</option>
            <option value="Servicing">Servicing</option>
            <option value="Installation">Installation</option>
          </Select>

          <Select
            aria-label="Stage"
            value={stageFilter}
            onChange={(e) => { setStageFilter(e.target.value); pushFilters({ stage: e.target.value }); }}
            className="h-9 w-auto"
          >
            <option value="All">All stages</option>
            {STAGES.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>

          <Select
            aria-label="Lead source"
            value={sourceFilter}
            onChange={(e) => { setSourceFilter(e.target.value); pushFilters({ source: e.target.value }); }}
            className="h-9 w-auto"
          >
            <option value="All">All sources</option>
            {LEAD_SOURCES.map(s => (
              <option key={s} value={s}>{getSourceDisplay(s)}</option>
            ))}
          </Select>

          <Button
            size="sm"
            variant={dateFrom || dateTo ? "secondary" : "ghost"}
            onClick={() => setShowDateFilter(!showDateFilter)}
            aria-expanded={showDateFilter}
            className={cn("h-9", (dateFrom || dateTo) && "border-brand/40 bg-brand-soft text-brand")}
            icon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
              </svg>
            }
          >
            Dates
          </Button>

          {hasActiveFilters && (
            <Button size="sm" variant="ghost" onClick={clearFilters} className="h-9 text-brand hover:text-brand-hover">
              Clear filters
            </Button>
          )}
        </div>

        {showDateFilter && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-3">
            <div className="text-[13px] text-ink-soft">
              Show jobs with a visit or job date
            </div>
            <div className="ml-auto flex items-center gap-2 text-[13px] text-ink-soft">
              <label htmlFor="jobs-date-from">from</label>
              <Input
                id="jobs-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); pushFilters({ date_from: e.target.value }); }}
                className="h-9 w-auto"
              />
              <label htmlFor="jobs-date-to">to</label>
              <Input
                id="jobs-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); pushFilters({ date_to: e.target.value }); }}
                className="h-9 w-auto"
              />
              {(dateFrom || dateTo) && (
                <Button size="sm" variant="ghost" onClick={() => { setDateFrom(""); setDateTo(""); pushFilters({ date_from: "", date_to: "" }); }}>
                  Clear dates
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      <div className="dashboard-content" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, padding: viewMode === "list" ? "24px 28px" : "24px 28px 0" }}>
        {viewMode === "board" ? (
          <div className="pipeline-container scroll-quiet" style={{ flex: 1, height: "auto", maxHeight: "100%" }}>
            {JOB_STAGES.map((stage) => {
              const columnJobs = groupedJobs[stage] || [];
              return (
                <JobColumn
                  key={stage}
                  stage={stage}
                  jobs={columnJobs}
                  total={laneTotals[getStageDB(stage)]}
                  acceptedJobIds={acceptedJobIds}
                  onJobClick={openJobDetail}
                  onDropJob={handleDragDrop}
                  onDeleteJob={requestDeleteJob}
                  onDragStartJob={loadFullJob}
                />
              );
            })}
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 16 }}>
            {selected.size > 0 && (
              <div className="sticky top-0 z-10 flex items-center gap-3 rounded-xl border border-ink/10 bg-ink px-4 py-2.5 text-sm text-white shadow-lift">
                <span className="font-medium">{selected.size} selected</span>
                <span className="text-white/40">·</span>
                <button type="button" onClick={() => setShowCloseModal(true)} className="font-semibold hover:underline">
                  Mark as lost…
                </button>
                <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-white/70 hover:text-white">
                  Clear selection
                </button>
              </div>
            )}
            <JobListView
              jobs={filteredJobs}
              onJobClick={openJobDetail}
              selected={selected}
              onToggle={toggleSelected}
              onToggleAll={(ids) =>
                setSelected((prev) => (ids.every((id) => prev.has(id)) ? new Set() : new Set(ids)))
              }
            />
            {/* Keyset pagination controls */}
            {nextCursor && (
              <div style={{ display: "flex", justifyContent: "center", paddingBottom: 24 }}>
                <button
                  onClick={() => {
                    const sp = new URLSearchParams({
                      q: searchTerm, service: serviceTypeFilter,
                      stage: stageFilter,
                      source: sourceFilter,
                      view: "list",
                      cursor_created_at: nextCursor.created_at,
                      cursor_id: nextCursor.id,
                    });
                    router.push(`${pathname}?${sp.toString()}`);
                  }}
                  className="h-10 rounded-[10px] border border-line bg-surface px-5 text-sm font-semibold text-ink shadow-card transition-colors hover:bg-surface-muted"
                >
                  Show older jobs
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {isModalOpen && (
        <JobModal
          job={selectedJob}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveJob}
          userId={userId}
          role={role}
          staffProfiles={staffProfiles}
        />
      )}

      {/* ══ SITE VISIT MODAL ══ */}
      {showSiteVisitModal && pendingJob && (
        <SiteVisitModal job={pendingJob} loading={actionLoading} onClose={() => setShowSiteVisitModal(false)} onSubmit={handleSiteVisitSubmit} />
      )}

      {/* ══ QUOTATION MODAL ══ */}
      {showQuotationModal && pendingJob && (
        <QuotationModal job={pendingJob} loading={actionLoading} onClose={() => setShowQuotationModal(false)} onSubmit={handleQuotationSubmit} />
      )}

      {/* ══ WHATSAPP TEMPLATE MODAL ══ */}
      {showWhatsAppTemplate && (
        <WhatsAppTemplateModal whatsappText={whatsappText} link={quoteLink} onClose={() => setShowWhatsAppTemplate(false)} />
      )}

      {/* ══ CONFIRM JOB MODAL ══ */}
      {showConfirmJobModal && pendingJob && (
        <ConfirmJobModal job={pendingJob} loading={actionLoading} onClose={() => setShowConfirmJobModal(false)} onSubmit={handleConfirmJobSubmit} />
      )}

      {/* ══ SECOND VISIT MODAL ══ */}
      {showSecondVisitModal && pendingJob && (
        <SecondVisitModal job={pendingJob} loading={actionLoading} onClose={() => setShowSecondVisitModal(false)} onSubmit={handleSecondVisitSubmit} />
      )}

      {/* ══ COMPLETE JOB MODAL ══ */}
      {showCompleteJobModal && pendingJob && (
        <CompleteJobModal job={pendingJob} loading={actionLoading} targetStage={targetStage} onClose={() => setShowCompleteJobModal(false)} onSubmit={handleCompleteJobSubmit} />
      )}


      {/* ── Mark selected as lost ── */}
      <Modal
        open={showCloseModal}
        onClose={() => setShowCloseModal(false)}
        size="sm"
        title={`Mark ${selected.size} job${selected.size === 1 ? "" : "s"} as lost?`}
        description="They'll leave the board and their calendar events are removed. What was scheduled is kept in each job's notes, and you can undo this straight after."
        footer={
          <>
            <Button onClick={() => setShowCloseModal(false)} disabled={closing}>Cancel</Button>
            <Button variant="primary" onClick={confirmCloseSelected} loading={closing}>
              Mark as lost
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Why didn't they go ahead?" htmlFor="close-reason">
            <Select id="close-reason" value={closeReason} onChange={(e) => setCloseReason(e.target.value)}>
              {LOSS_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
          {closeReason === "Other" && (
            <Field label="Reason" htmlFor="close-reason-other">
              <Input
                id="close-reason-other"
                autoFocus
                maxLength={200}
                value={closeReasonOther}
                onChange={(e) => setCloseReasonOther(e.target.value)}
                placeholder="e.g. Moved overseas"
              />
            </Field>
          )}
        </div>
      </Modal>

      {/* ── Delete confirmation ── */}
      <Modal
        open={showDeleteModal && !!jobToDelete}
        onClose={() => { setShowDeleteModal(false); setJobToDelete(null); }}
        tone="danger"
        size="sm"
        title="Delete this job?"
        description="The job and its calendar events will be removed for good. This can't be undone."
        footer={
          <>
            <Button onClick={() => { setShowDeleteModal(false); setJobToDelete(null); }} disabled={deleteLoading}>
              Keep it
            </Button>
            <Button variant="danger" onClick={confirmDeleteJob} loading={deleteLoading}>
              Delete job
            </Button>
          </>
        }
      >
        {jobToDelete && (
          <div className="rounded-xl border border-line bg-canvas px-4 py-3">
            <div className="text-[15px] font-semibold text-ink">{jobToDelete.customer_name || "Unnamed job"}</div>
            <div className="mt-0.5 text-[13px] text-ink-muted">
              {[jobToDelete.service_type, getStageDisplay(jobToDelete.stage)].filter(Boolean).join(" · ")}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
