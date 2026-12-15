"use client";

import { Job } from "./JobsClient";
import { getStageDisplay } from "@/lib/constants";
import { useRouter } from "next/navigation";
import { todayInBusinessTz } from "@/lib/appointments";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";
import { STAGE_DOT, formatCompactMoney, formatMoney, isOverdue, stageDateText } from "./jobDates";

// ── Icons ─────────────────────────────────────────────────────────────────────

function IconCalendar() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
    </svg>
  );
}

/** What an empty column says, in plain words. */
const EMPTY_COPY: Record<string, string> = {
  "Site Visit Scheduled":       "No site visits booked.",
  "Quotation Sent":             "No quotes waiting on a reply.",
  "Job Scheduled":              "Nothing scheduled yet.",
  "First Visit":                "No first visits under way.",
  "Second Visit":               "No second visits pending.",
  "Job Done (Payment Pending)": "Nobody owes you money. Nice.",
  "Completed":                  "Finished jobs will land here.",
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function JobColumn({
  stage,
  jobs,
  onJobClick,
  onDropJob,
  onDeleteJob,
  onDragStartJob,
  total,
  acceptedJobIds = [],
}: {
  stage: string;
  jobs: Job[];
  /** Real lane size and value from the server; the lane itself holds at most 40 cards. */
  total?: { count: number; amount: number | null };
  acceptedJobIds?: string[];
  onJobClick: (job: Job) => void;
  onDropJob: (jobId: string, newStage: string) => void;
  onDeleteJob: (job: Job) => void;
  /** Lets the board start loading the full job before it is dropped. */
  onDragStartJob?: (jobId: string) => void;
}) {
  const router = useRouter();
  const dot = STAGE_DOT[stage] ?? "#9c9488";
  // Business timezone, not UTC: in Singapore the UTC date is yesterday until
  // 8am, which made cards flip to "overdue" at the wrong time.
  const today = todayInBusinessTz();

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.add("pipeline-col-drop-target");
  };
  const handleDragLeave = (e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove("pipeline-col-drop-target");
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove("pipeline-col-drop-target");
    const jobId = e.dataTransfer.getData("text/plain");
    if (jobId) onDropJob(jobId, stage);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex h-full max-w-[320px] min-w-[280px] flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-surface-muted/70"
    >
      {/* ── Header ── */}
      <div className="flex shrink-0 items-center justify-between px-4 pt-3.5 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-2 shrink-0 rounded-full" style={{ background: dot, boxShadow: `0 0 0 3px ${dot}22` }} />
          <span className="truncate text-[13px] font-semibold text-ink">{getStageDisplay(stage)}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {total?.amount ? (
            <span className="text-xs font-medium text-ink-soft tabular-nums" title={`${formatMoney(total.amount)} quoted in this stage`}>
              {formatCompactMoney(total.amount)}
            </span>
          ) : null}
          <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted tabular-nums">{total?.count ?? jobs.length}</span>
        </div>
      </div>

      {/* ── Cards ── */}
      <div className="scroll-quiet flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-3">
        {jobs.map((job) => {
          const stageDisplay = getStageDisplay(job.stage);
          // An accepted quote matters more than the date it would have expired.
          const accepted = stageDisplay === "Quotation Sent" && acceptedJobIds.includes(job.id);
          const when = accepted ? { text: "Accepted", tone: "good" as const } : stageDateText(job, stageDisplay, today);
          const overdue = !accepted && isOverdue(job, stageDisplay, today);
          const details = [
            job.service_type,
            job.unit_count > 0 ? `${job.unit_count} unit${job.unit_count !== 1 ? "s" : ""}` : null,
            job.ac_brand?.trim() || null,
          ].filter(Boolean).join(" · ");

          return (
            <div
              key={job.id}
              draggable
              tabIndex={0}
              role="button"
              aria-label={`Open job for ${job.customer_name || "unnamed customer"}`}
              className={cn(
                "job-card-v2 relative flex cursor-pointer flex-col gap-2 rounded-xl border bg-surface px-3.5 py-3 shadow-card",
                overdue ? "border-bad/30" : "border-line"
              )}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", job.id);
                onDragStartJob?.(job.id);
              }}
              onClick={() => onJobClick(job)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onJobClick(job);
              }}
              onMouseEnter={() => router.prefetch(`/dashboard/jobs/${job.id}`)}
            >
              {/* Name + delete */}
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className={cn("truncate text-sm leading-snug font-semibold", job.customer_name ? "text-ink" : "text-ink-muted italic")}>
                    {job.customer_name || "No name yet"}
                  </div>
                  {job.customer_address && (
                    <div className="mt-0.5 truncate text-xs text-ink-muted" title={job.customer_address}>
                      {job.customer_address}
                    </div>
                  )}
                </div>
                <button
                  title="Delete job"
                  aria-label="Delete job"
                  className="job-card-delete-btn -mt-0.5 -mr-1 grid size-6 shrink-0 place-items-center rounded-md text-ink-muted/60 hover:bg-bad-soft hover:text-bad"
                  onClick={(e) => { e.stopPropagation(); onDeleteJob(job); }}
                >
                  <IconTrash />
                </button>
              </div>

              {details && <div className="truncate text-xs text-ink-soft">{details}</div>}

              {/* When + money */}
              {(when || job.quoted_amount > 0) && (
                <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2">
                  {when ? <Badge tone={when.tone} icon={<IconCalendar />} title={when.text}>{when.text}</Badge> : <span />}
                  {job.quoted_amount > 0 && (
                    <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-ink tabular-nums">
                      {formatMoney(Number(job.quoted_amount))}
                      <span
                        className={cn("size-1.5 rounded-full", job.payment_status === "Paid" ? "bg-good" : "bg-warn")}
                        title={job.payment_status === "Paid" ? "Paid" : "Payment pending"}
                      />
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {total && total.count > jobs.length && (
          <p className="px-2 pt-1 text-center text-xs text-ink-muted">
            Showing the newest {jobs.length} of {total.count}. Use search or the list to find the rest.
          </p>
        )}

        {jobs.length === 0 && (
          <div className="flex flex-1 items-center justify-center px-4 py-10 text-center text-[13px] text-ink-muted">
            {EMPTY_COPY[getStageDisplay(stage)] ?? "No jobs here."}
          </div>
        )}
      </div>
    </div>
  );
}
