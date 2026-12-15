/**
 * app/services/quoteService.ts — online quotes, server only.
 *
 * quote_links is closed to the browser (RLS on, no policies), so everything
 * goes through the service role here. Callers must check who is asking: the
 * office actions require an admin; the public page is limited to what one
 * unguessable token unlocks.
 */

import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayInBusinessTz, addDays } from "@/lib/appointments";
import { buildSnapshot, isQuoteToken, quoteStatus, type QuoteLink, type QuoteStatus } from "@/lib/onlineQuote";
import { isPayTo, type PayTo } from "@/lib/paynow";
import { recordJobActivity } from "@/app/services/jobService";

const JOB_FIELDS =
  "id, status, stage, customer_name, customer_address, service_type, engineer_name, quoted_amount, cv_redeemed, cv_amount, " +
  "quotation_breakdown, quotation_materials, quotation_warranty";

/** What the office screens need to know about a job's live link. */
export type QuoteSummary = {
  token: string;
  status: QuoteStatus;
  amount: number;
  deposit: number;
  payTo: PayTo;
  expiresOn: string;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedName: string | null;
  /** Accepted, but the job's quote has been edited since. */
  changedSinceAccepted: boolean;
};

const normalise = (row: any): QuoteLink => ({ ...row, amount: Number(row.amount), deposit: Number(row.deposit) });

function summarise(quote: QuoteLink, job: any): QuoteSummary {
  const today = todayInBusinessTz();
  return {
    token: quote.token,
    status: quoteStatus(quote, job, today),
    amount: quote.amount,
    deposit: quote.deposit,
    payTo: quote.pay_to,
    expiresOn: quote.expires_on,
    viewedAt: quote.first_viewed_at,
    acceptedAt: quote.accepted_at,
    acceptedName: quote.accepted_name,
    changedSinceAccepted: !!quote.accepted_at && quoteStatus({ ...quote, accepted_at: null }, { ...job, status: "open" }, "0000-00-00") === "changed",
  };
}

export async function createQuoteLink(
  jobId: string,
  input: { deposit: number; payTo: string; expiresOn: string },
  createdBy: string
): Promise<{ quote?: QuoteSummary; error?: string }> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("jobs").select(JOB_FIELDS).eq("id", jobId).single();
  const job = data as any;
  if (error || !job) return { error: "This job couldn't be found." };
  if (job.status && job.status !== "open") return { error: "This job is marked as lost. Reopen it first." };

  const snapshot = buildSnapshot(job);
  const amount = Math.round((snapshot.quoted - snapshot.voucher) * 100) / 100;
  const deposit = Math.round(Number(input.deposit) * 100) / 100;
  const today = todayInBusinessTz();

  if (!(amount > 0)) return { error: "Add the quoted amount first." };
  if (!snapshot.breakdown.trim()) return { error: "Add the breakdown first." };
  if (!Number.isFinite(deposit) || deposit < 0 || deposit > amount) return { error: "The deposit must be between $0 and the total." };
  if (!isPayTo(input.payTo)) return { error: "Choose which company the deposit goes to." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn) || input.expiresOn < today || input.expiresOn > addDays(today, 366)) {
    return { error: "Choose a valid-until date from today onwards." };
  }

  const token = crypto.randomBytes(32).toString("base64url");
  const { data: row, error: createError } = await admin.rpc("create_quote_link", {
    p_job_id: jobId,
    p_token: token,
    p_snapshot: snapshot,
    p_amount: amount,
    p_deposit: deposit,
    p_pay_to: input.payTo,
    p_expires_on: input.expiresOn,
    p_created_by: createdBy,
  });
  if (createError || !row) {
    console.error("[quote] could not create a link:", createError?.message);
    return { error: "The online link couldn't be created." };
  }
  return { quote: summarise(normalise(Array.isArray(row) ? row[0] : row), job) };
}

/**
 * The job's live link, or null. Never throws: the job page must open even if
 * the online-quotes migration hasn't been run.
 */
export async function getJobQuote(jobId: string): Promise<QuoteSummary | null> {
  const admin = createAdminClient();
  const [{ data: row, error }, { data: job }] = await Promise.all([
    admin.from("quote_links").select("*").eq("job_id", jobId).is("superseded_at", null).maybeSingle(),
    admin.from("jobs").select(JOB_FIELDS).eq("id", jobId).maybeSingle(),
  ]);
  if (error || !row || !job) return null;
  return summarise(normalise(row), job);
}

export type AcceptedQuote = { jobId: string; name: string; acceptedAt: string; amount: number };

/** Accepted by the customer, still waiting for the office to set a date. */
export async function getAcceptedQuotes(): Promise<AcceptedQuote[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("quote_links")
    .select("job_id, accepted_name, accepted_at, amount, jobs!inner(stage, status)")
    .not("accepted_at", "is", null)
    .is("superseded_at", null)
    .eq("jobs.stage", "Quotation Sent")
    .eq("jobs.status", "open")
    .order("accepted_at", { ascending: false })
    .limit(200);
  if (error) return [];
  return (data ?? []).map((r: any) => ({ jobId: r.job_id, name: r.accepted_name, acceptedAt: r.accepted_at, amount: Number(r.amount) }));
}

// ── The customer's side: one token, nothing else ──────────────────────────────

export async function loadPublicQuote(token: string): Promise<{ quote: QuoteLink; status: QuoteStatus } | null> {
  if (!isQuoteToken(token)) return null;
  const admin = createAdminClient();
  const { data: row, error } = await admin.from("quote_links").select("*").eq("token", token).maybeSingle();
  if (error) throw new Error(`Unable to load the quote: ${error.message}`);
  if (!row) return null;
  const { data: job } = await admin.from("jobs").select(JOB_FIELDS).eq("id", row.job_id).maybeSingle();
  if (!job) return null;
  const quote = normalise(row);
  return { quote, status: quoteStatus(quote, job, todayInBusinessTz()) };
}

export async function markQuoteViewed(token: string): Promise<void> {
  if (!isQuoteToken(token)) return;
  await createAdminClient()
    .from("quote_links")
    .update({ first_viewed_at: new Date().toISOString() })
    .eq("token", token)
    .is("first_viewed_at", null);
}

export type AcceptOutcome = "accepted" | "already_accepted" | "changed" | "expired" | "closed" | "not_found";

export async function acceptQuote(token: string, name: string): Promise<AcceptOutcome> {
  if (!isQuoteToken(token)) return "not_found";
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("accept_quote", { p_token: token, p_name: name });
  if (error) throw new Error(`Unable to accept the quote: ${error.message}`);
  const result = data as { status: AcceptOutcome; job_id?: string };
  if (result.status === "accepted" && result.job_id) {
    recordJobActivity(result.job_id, "updated", [{ field: "quote_accepted", from: null, to: name }], admin as any, null, null);
  }
  return result.status;
}
