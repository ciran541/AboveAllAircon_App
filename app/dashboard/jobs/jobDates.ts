/**
 * Stage colours and the stage-relevant date, shared by the board cards
 * (JobColumn) and the list rows (JobListView) so the two views never drift.
 */

import type { Job } from "./JobsClient";
import { getStageDisplay } from "@/lib/constants";
import { friendlyDay } from "@/lib/friendlyDate";

/** One colour per stage, keyed by display label. */
export const STAGE_DOT: Record<string, string> = {
  "New Enquiry":                "#94a3b8",
  "Site Visit Scheduled":       "#8b5cf6",
  "Quotation Sent":             "#f59e0b",
  "Job Scheduled":              "#3b82f6",
  "First Visit":                "#f97316",
  "Second Visit":               "#a855f7",
  "Job Done (Payment Pending)": "#10b981",
  "Completed":                  "#059669",
};

export function stageDot(dbStage: string): string {
  return STAGE_DOT[getStageDisplay(dbStage)] ?? "#94a3b8";
}

/** The date that matters at each stage, and what to call it. */
export function stageDate(job: Job, stageDisplay: string): { label: string; date: string | null } | null {
  switch (stageDisplay) {
    case "Site Visit Scheduled":       return { label: "Visit", date: job.visit_date ?? null };
    case "Quotation Sent":             return { label: "Quote expires", date: job.expiry_date ?? null };
    case "Job Scheduled":
    case "First Visit":                return { label: "Job", date: job.job_date ?? null };
    case "Second Visit":               return { label: "2nd visit", date: job.second_visit_date ?? job.job_date ?? null };
    case "Job Done (Payment Pending)": return { label: "Done", date: job.job_date ?? null };
    default:                           return null;
  }
}

/** Past its stage date while still open. `today` is in the business timezone. */
export function isOverdue(job: Job, stageDisplay: string, today: string): boolean {
  if (stageDisplay === "Completed") return false;
  if (job.status && job.status !== "open") return false;
  const date = stageDate(job, stageDisplay)?.date;
  return !!(date && date.slice(0, 10) < today);
}

/**
 * The card's date as a short phrase: "Visit tomorrow", "Job Tue 29 Dec",
 * "Job was 3 Dec". Lateness is in the words, not only the red, and the past
 * date drops its weekday so the phrase fits a card beside the amount.
 */
export function stageDateText(
  job: Job,
  stageDisplay: string,
  today: string
): { text: string; tone: "bad" | "brand" | "neutral" } | null {
  const when = stageDate(job, stageDisplay);
  const day = friendlyDay(when?.date, today);
  if (!when || !day) return null;

  const spoken = day.replace(/^(Today|Tomorrow|Yesterday)$/, (d) => d.toLowerCase());
  if (isOverdue(job, stageDisplay, today)) {
    const past = spoken.replace(/^[A-Z][a-z]{2} (?=\d)/, "");
    const text =
      stageDisplay === "Quotation Sent" ? `Expired ${past}`
      : stageDisplay === "Job Done (Payment Pending)" ? `Unpaid since ${past}`
      : `${when.label} was ${past}`;
    return { text, tone: "bad" };
  }
  const label = stageDisplay === "Quotation Sent" ? "Expires" : when.label;
  return { text: `${label} ${spoken}`, tone: day === "Today" ? "brand" : "neutral" };
}

/** "$186K", "$1.2M" — for lane totals. */
export function formatCompactMoney(amount: number): string {
  return "$" + new Intl.NumberFormat("en-SG", { notation: "compact", maximumFractionDigits: 1 }).format(amount);
}

export function formatMoney(amount: number): string {
  // Whole dollars stay short; cents are always two digits ("$3,215.50").
  const digits = Number.isInteger(Math.round(amount * 100) / 100) ? 0 : 2;
  return "$" + amount.toLocaleString("en-SG", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
