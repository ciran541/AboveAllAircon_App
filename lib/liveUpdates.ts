/**
 * lib/liveUpdates.ts — what a change made by someone else means for the page
 * you're on. Pure; components/LiveUpdates.tsx does the listening.
 */

import { getStageDisplay } from "@/lib/constants";

/** A job_activity row as it arrives over Realtime. */
export type ActivityRow = {
  job_id: string;
  actor_id: string | null;
  action: "created" | "updated" | "deleted";
  changes: { field: string; from: unknown; to: unknown }[] | null;
  job_label?: string | null;
};

const JOB_PAGE = /^\/dashboard\/jobs\/([^/]+)$/;
const LIVE_PAGES = new Set(["/dashboard/jobs", "/dashboard/overview", "/dashboard/calendar", "/dashboard/alerts"]);

/** Pages that show jobs. Not the sync log: every load of it asks Google for the whole calendar. */
export const isLivePage = (pathname: string) => LIVE_PAGES.has(pathname) || JOB_PAGE.test(pathname);

/** A job's own page only cares about that job. */
export function affectsPage(pathname: string, jobId: string): boolean {
  const open = pathname.match(JOB_PAGE)?.[1];
  return open ? open === jobId : LIVE_PAGES.has(pathname);
}

/**
 * The note to show for a change, or null when it isn't worth interrupting
 * for. Your own changes are never announced back to you.
 */
export function describeActivity(
  row: ActivityRow,
  { me, pathname, actorName, jobName }: { me: string; pathname: string; actorName: string | null; jobName: string | null }
): string | null {
  if (row.actor_id && row.actor_id === me) return null;
  const who = actorName || "Someone";
  const job = jobName || row.job_label || "a job";
  const change = (field: string) => row.changes?.find((c) => c.field === field);

  // News wherever you are.
  const accepted = change("quote_accepted");
  if (accepted) return `${accepted.to || job} accepted their quote.`;
  if (row.action === "created") return `${who} added a new job: ${job}.`;

  // Only where you'd see the card move.
  if (!isLivePage(pathname)) return null;
  if (row.action === "deleted") return `${who} deleted the job for ${job}.`;
  if (change("status")?.to === "closed") return `${who} marked ${job} as lost.`;
  const stage = change("stage");
  if (stage?.to) return `${who} moved ${job} to ${getStageDisplay(String(stage.to))}.`;
  // On the open job, say why a value just changed under you.
  if (affectsPage(pathname, row.job_id) && JOB_PAGE.test(pathname) && row.changes?.length) return `${who} just updated this job.`;
  return null;
}
