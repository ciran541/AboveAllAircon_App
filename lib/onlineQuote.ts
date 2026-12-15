/**
 * lib/onlineQuote.ts — what an online quote contains and what state it's in.
 * Pure, so the office screens, the customer page and the tests agree.
 */

import type { PayTo } from "@/lib/paynow";
import { greetingName } from "@/lib/messageTemplates";
import { DEPOSIT_TERMS, INSTALLATION_TERMS } from "@/lib/quoteTerms";

/** A frozen copy of the quote as the customer saw it. */
export type QuoteSnapshot = {
  customer_name: string;
  address: string | null;
  service_type: string | null;
  engineer_name: string | null;
  breakdown: string;
  materials: string;
  warranty: string;
  quoted: number;
  voucher: number;
  deposit_terms: string;
  installation_terms: string;
};

export type QuoteLink = {
  id: string;
  job_id: string;
  token: string;
  snapshot: QuoteSnapshot;
  amount: number;
  deposit: number;
  pay_to: PayTo;
  expires_on: string;
  created_at: string;
  first_viewed_at: string | null;
  accepted_at: string | null;
  accepted_name: string | null;
  superseded_at: string | null;
};

export type QuoteStatus = "open" | "accepted" | "changed" | "expired" | "closed";

const cents = (v: unknown) => Math.round((Number(v) || 0) * 100);
const voucherOf = (job: any) => (job?.cv_redeemed ? cents(job.cv_amount) / 100 : 0);

export function buildSnapshot(job: any): QuoteSnapshot {
  return {
    customer_name: greetingName(job.customer_name),
    address: job.customer_address ?? null,
    service_type: job.service_type ?? null,
    engineer_name: job.engineer_name ?? null,
    breakdown: job.quotation_breakdown ?? "",
    materials: job.quotation_materials ?? "",
    warranty: job.quotation_warranty ?? "",
    quoted: cents(job.quoted_amount) / 100,
    voucher: voucherOf(job),
    deposit_terms: DEPOSIT_TERMS,
    installation_terms: INSTALLATION_TERMS,
  };
}

/** Whether the job still says what the customer was shown. Mirrored in SQL by accept_quote(). */
export function quoteMatchesJob(snapshot: QuoteSnapshot, job: any): boolean {
  return (
    cents(job.quoted_amount) === cents(snapshot.quoted) &&
    cents(voucherOf(job)) === cents(snapshot.voucher) &&
    (job.quotation_breakdown ?? "") === snapshot.breakdown &&
    (job.quotation_materials ?? "") === snapshot.materials &&
    (job.quotation_warranty ?? "") === snapshot.warranty
  );
}

/** `today` is the business date, YYYY-MM-DD. An acceptance outlives everything after it. */
export function quoteStatus(quote: QuoteLink, job: any, today: string): QuoteStatus {
  if (quote.accepted_at) return "accepted";
  if (job?.status && job.status !== "open") return "closed";
  if (quote.superseded_at || !quoteMatchesJob(quote.snapshot, job)) return "changed";
  if (quote.expires_on < today) return "expired";
  return "open";
}

/** Adds the link to the WhatsApp quotation, just before the closing line. */
export function withQuoteLink(message: string, url: string): string {
  const line = `View and accept your quotation here:\n${url}`;
  const closing = "Hope to hear from you the soonest!";
  return message.includes(closing) ? message.replace(closing, `${line}\n\n${closing}`) : `${message}\n\n${line}`;
}

/** The address to send. NEXT_PUBLIC_APP_URL wins, so a link made on a preview or localhost still works. */
export const quoteUrl = (token: string, origin: string) => `${(process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/+$/, "")}/q/${token}`;

/** What the quotation panel hands over to make the link. */
export type QuoteLinkInput = { deposit: number; payTo: PayTo; expiresOn: string };
/** Progress of the link while the WhatsApp message is already on screen. */
export type QuoteLinkState = { state: "loading" } | { state: "ready"; url: string } | { state: "failed"; error: string };

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const isQuoteToken = (value: unknown): value is string => typeof value === "string" && TOKEN.test(value);
