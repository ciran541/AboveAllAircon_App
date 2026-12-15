"use client";

import { Job } from "./JobsClient";
import { getStageDisplay } from "@/lib/constants";
import { useRouter } from "next/navigation";
import { todayInBusinessTz } from "@/lib/appointments";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/components/ui/cn";
import { formatMoney, stageDateText, stageDot } from "./jobDates";

const TH = "px-5 py-3 text-xs font-medium text-ink-muted";

export default function JobListView({
  jobs,
  onJobClick,
  selected,
  onToggle,
  onToggleAll,
}: {
  jobs: Job[];
  onJobClick: (job: Job) => void;
  /** When given, rows get tick boxes for bulk actions. */
  selected?: Set<string>;
  onToggle?: (id: string) => void;
  onToggleAll?: (ids: string[]) => void;
}) {
  const selectable = !!(selected && onToggle);
  // Closed jobs can't be closed again, so they can't be ticked either.
  const openIds = jobs.filter((j) => !j.status || j.status === "open").map((j) => j.id);
  const allTicked = selectable && openIds.length > 0 && openIds.every((id) => selected!.has(id));
  const router = useRouter();
  const today = todayInBusinessTz();

  if (jobs.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-line bg-surface">
        <EmptyState
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
          }
          title="No jobs match these filters"
        >
          Try a shorter search, or clear the filters to see everything.
        </EmptyState>
      </div>
    );
  }

  return (
    // shrink-0: inside the page's flex column an overflow-hidden box would be
    // squashed to the window height, hiding every row below it.
    <div className="shrink-0 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface shadow-card">
      <table className="w-full min-w-[880px] table-fixed border-collapse text-left">
        <thead className="border-b border-line bg-canvas/70">
          <tr>
            {selectable && (
              <th className="w-11 py-3 pl-5">
                <input
                  type="checkbox"
                  aria-label="Select all open jobs on this page"
                  checked={allTicked}
                  onChange={() => onToggleAll?.(openIds)}
                  className="size-4 cursor-pointer accent-brand"
                />
              </th>
            )}
            <th className={TH}>Customer</th>
            <th className={cn(TH, "w-[19%]")}>Job</th>
            <th className={cn(TH, "w-60")}>Stage</th>
            <th className={cn(TH, "w-48")}>When</th>
            <th className={cn(TH, "w-40 text-right")}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => {
            const stageDisplay = getStageDisplay(job.stage);
            const when = stageDateText(job, stageDisplay, today);
            const closed = !!job.status && job.status !== "open";
            const ticked = !!selected?.has(job.id);

            return (
              <tr
                key={job.id}
                tabIndex={0}
                onClick={() => onJobClick(job)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onJobClick(job);
                }}
                onMouseEnter={() => router.prefetch(`/dashboard/jobs/${job.id}`)}
                className={cn(
                  "list-row-v2 cursor-pointer border-b border-line/70 last:border-0 hover:bg-canvas/60 focus-visible:bg-canvas/60 focus-visible:outline-none",
                  ticked && "bg-brand-soft/60 hover:bg-brand-soft/80",
                  closed && "opacity-70"
                )}
              >
                {selectable && (
                  <td className="py-3.5 pl-5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${job.customer_name || "job"}`}
                      checked={ticked}
                      disabled={closed}
                      onChange={() => onToggle!(job.id)}
                      className="size-4 cursor-pointer accent-brand disabled:cursor-not-allowed"
                    />
                  </td>
                )}
                <td className="px-5 py-3.5">
                  <div className={cn("truncate text-sm font-semibold", job.customer_name ? "text-ink" : "text-ink-muted italic")}>
                    {job.customer_name || "No name yet"}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-ink-muted" title={job.customer_address || undefined}>
                    {[job.customer_phone, job.customer_address].filter(Boolean).join(" · ")}
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <div className="text-[13px] text-ink">{job.service_type || "—"}</div>
                  <div className="mt-0.5 truncate text-xs text-ink-muted">
                    {[job.ac_brand?.trim(), job.unit_count > 0 ? `${job.unit_count} unit${job.unit_count !== 1 ? "s" : ""}` : null]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center gap-2 text-[13px] whitespace-nowrap text-ink-soft">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: stageDot(job.stage) }} />
                    {stageDisplay}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  {closed ? (
                    <Badge tone="neutral" title={job.loss_reason || undefined}>
                      Lost{job.loss_reason ? ` · ${job.loss_reason}` : ""}
                    </Badge>
                  ) : when ? (
                    <Badge tone={when.tone}>{when.text}</Badge>
                  ) : (
                    <span className="text-xs text-ink-muted">Not scheduled</span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right">
                  {job.quoted_amount > 0 ? (
                    <>
                      <div className="text-sm font-semibold text-ink tabular-nums">{formatMoney(Number(job.quoted_amount))}</div>
                      <div className={cn("mt-0.5 text-xs", job.payment_status === "Paid" ? "text-good" : "text-warn")}>
                        {job.payment_status === "Paid" ? "Paid" : "Awaiting payment"}
                      </div>
                    </>
                  ) : (
                    <span className="text-xs text-ink-muted">No quote yet</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
