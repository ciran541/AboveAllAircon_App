/**
 * lib/sheetsBackup.ts
 *
 * Posts a job snapshot to the Google Apps Script Web App which writes/updates
 * a row in the "Above_All_Aircon_Backup" sheet (and, for Meta-sourced leads,
 * a separate lead-tracking sheet).
 *
 * Both functions are awaited by the sync queue processor (lib/syncProcessor.ts)
 * and throw on failure so the processor can record it and retry — they used to
 * be fire-and-forget with errors only console.warn'd, which meant a failed
 * backup was both unreliable (an un-awaited promise can be killed by the
 * serverless runtime before it finishes) and untraceable.
 */

import { JOB_STAGES, getStageDisplay } from "@/lib/constants";
import { balanceOf } from "@/lib/messageTemplates";

const SHEETS_WEBHOOK_URL    = process.env.GOOGLE_SHEETS_BACKUP_URL    ?? "";
const SHEETS_BACKUP_SECRET  = process.env.GOOGLE_SHEETS_BACKUP_SECRET ?? "";

const META_LEADS_WEBHOOK_URL  = process.env.GOOGLE_SHEETS_META_LEADS_URL    ?? "";
const META_LEADS_SECRET       = process.env.GOOGLE_SHEETS_META_LEADS_SECRET ?? "";

// Keep in sync with app/dashboard/analytics/MetaLeadsReport.tsx
// Qualified: lead reached "Site Visit Scheduled" — the first pipeline stage,
// so this covers every lead keyed into the CRM.
const QUALIFIED_FROM = "Site Visit Scheduled";
// Confirmed: lead reached "Job Scheduled" — quote accepted, job booked.
const CONFIRMED_FROM = "Job Scheduled";

/** Maps a raw job DB row into a flat, ops-friendly payload. */
export function buildPayload(job: any): Record<string, string> {
  const quoted = parseFloat(job.quoted_amount ?? 0) || 0;
  const deposit = parseFloat(job.deposit_amount ?? 0) || 0;
  const cv = parseFloat(job.cv_amount ?? 0) || 0;
  // What actually came in, not what was agreed. Rounded so cents stay clean.
  const remaining = Math.round(balanceOf(job) * 100) / 100;

  return {
    job_id: job.id ?? "",
    customer_name: job.customer_name ?? "",
    contact: job.customer_phone ?? "",
    address: job.customer_address ?? "",
    unit_type: job.customer_unit_type ?? "",
    service_type: job.service_type ?? "",
    stage: job.stage ?? "",
    ac_brand: job.ac_brand ?? "",
    unit_count: String(job.unit_count ?? ""),
    visit_date: job.visit_date ?? "",
    visit_time: job.visit_time ?? "",
    job_date: job.job_date ?? "",
    job_time: job.job_time ?? "",
    second_visit_date: job.second_visit_date ?? "",
    second_visit_time: job.second_visit_time ?? "",
    quoted_amount: String(quoted),
    deposit_amount: String(deposit),
    deposit_collected: job.deposit_collected ? "Yes" : "No",
    cv_redeemed: job.cv_redeemed ? "Yes" : "No",
    cv_amount: String(cv),
    final_payment_collected: job.final_payment_collected ? "Yes" : "No",
    remaining_balance: String(remaining),
    payment_status: job.payment_status ?? "",
    engineer_name: job.engineer_name ?? "",
    notes: job.notes ?? "",
    created_at: job.created_at ?? "",
    last_synced: new Date().toISOString(),
  };
}

/**
 * Call this AFTER a successful DB write. Throws on any failure (missing env,
 * non-OK response, network error) — the caller (sync queue processor) is
 * responsible for catching, recording, and retrying.
 */
export async function logJobToSheets(job: any): Promise<void> {
  if (!SHEETS_WEBHOOK_URL) {
    // Env var not set — silently skip (e.g. in local dev without the URL)
    return;
  }

  const payload = buildPayload(job);

  const res = await fetch(SHEETS_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: SHEETS_BACKUP_SECRET, ...payload }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sheets backup failed: ${res.status} ${text}`);
  }
}

/**
 * Call this AFTER a successful DB write, alongside logJobToSheets.
 * Pushes only Meta-sourced leads to a separate sheet the ad agency can
 * access, so they can see lead volume / qualification / conversion and
 * optimize their campaigns. No-op for jobs from any other source.
 *
 * Throws on failure — see logJobToSheets doc above.
 */
export async function logMetaLeadToSheets(job: any): Promise<void> {
  if (!META_LEADS_WEBHOOK_URL || job?.source !== "Meta") return;

  const stageIdx = JOB_STAGES.indexOf(getStageDisplay(job.stage ?? "") as any);

  const payload = {
    job_id: job.id ?? "",
    customer_name: job.customer_name ?? "",
    contact: job.customer_phone ?? "",
    stage: job.stage ?? "",
    qualified: stageIdx >= JOB_STAGES.indexOf(QUALIFIED_FROM) ? "Yes" : "No",
    confirmed: stageIdx >= JOB_STAGES.indexOf(CONFIRMED_FROM) ? "Yes" : "No",
    created_at: job.created_at ?? "",
    last_synced: new Date().toISOString(),
  };

  const res = await fetch(META_LEADS_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: META_LEADS_SECRET, ...payload }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Meta lead sync failed: ${res.status} ${text}`);
  }
}
