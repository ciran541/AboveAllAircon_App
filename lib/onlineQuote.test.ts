/**
 * Online quotes and the PayNow QR: money, so the rules are pinned down.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { buildSnapshot, isQuoteToken, quoteStatus, withQuoteLink, type QuoteLink } from "@/lib/onlineQuote";
import { crc16, isPayTo, payNowPayload, paymentReference } from "@/lib/paynow";
import { suggestedDeposit } from "@/lib/quoteTerms";

const TODAY = "2026-12-15";
const job = {
  status: "open", customer_name: "YME Tan Wei Ming", quoted_amount: "4380.00", cv_redeemed: true, cv_amount: 300,
  quotation_breakdown: "System 4", quotation_materials: "22g copper", quotation_warranty: "5 years",
};
const quote = (over: Partial<QuoteLink> = {}): QuoteLink => ({
  id: "q", job_id: "j", token: "t", snapshot: buildSnapshot(job), amount: 4080, deposit: 1632, pay_to: "above_all",
  expires_on: "2027-01-14", created_at: "", first_viewed_at: null, accepted_at: null, accepted_name: null, superseded_at: null, ...over,
});

/** Reads id/length/value fields back out, the way a bank app does. */
function parse(payload: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < payload.length; ) {
    const len = Number(payload.slice(i + 2, i + 4));
    out[payload.slice(i, i + 2)] = payload.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

test("the checksum matches the published CRC-16/CCITT-FALSE value", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("the QR carries the right company, amount and reference", () => {
  for (const [payTo, uen] of [["above_all", "202538280D"], ["letswork", "202213844N"]] as const) {
    const payload = payNowPayload({ payTo, amount: 1632, reference: "AA1A2B3C4D" });
    const top = parse(payload);
    const account = parse(top["26"]);
    assert.equal(account["00"], "SG.PAYNOW");
    assert.equal(account["01"], "2");
    assert.equal(account["02"], uen);
    assert.equal(account["03"], "0", "the amount must not be editable");
    assert.equal(top["53"], "702");
    assert.equal(top["54"], "1632.00");
    assert.equal(parse(top["62"])["01"], "AA1A2B3C4D");
    assert.equal(top["63"], crc16(payload.slice(0, -4)));
  }
});

test("no QR without a real amount, and only known companies", () => {
  for (const amount of [0, -5, NaN]) assert.throws(() => payNowPayload({ payTo: "above_all", amount, reference: "x" }));
  assert.equal(isPayTo("above_all"), true);
  assert.equal(isPayTo("toString"), false);
});

test("the reference finds the job on a bank statement", () => {
  assert.equal(paymentReference("1a2b3c4d-0000-4000-8000-000000000000"), "AA1A2B3C4D");
});

test("a quote is open until something about it changes", () => {
  assert.equal(quoteStatus(quote(), job, TODAY), "open");
  assert.equal(quoteStatus(quote(), { ...job, quoted_amount: 4500 }, TODAY), "changed");
  assert.equal(quoteStatus(quote(), { ...job, quotation_breakdown: "System 3" }, TODAY), "changed");
  assert.equal(quoteStatus(quote(), { ...job, cv_redeemed: false }, TODAY), "changed");
  assert.equal(quoteStatus(quote({ superseded_at: "x" }), job, TODAY), "changed");
  assert.equal(quoteStatus(quote(), { ...job, status: "closed" }, TODAY), "closed");
});

test("it can be accepted on its last day but not after", () => {
  assert.equal(quoteStatus(quote({ expires_on: TODAY }), job, TODAY), "open");
  assert.equal(quoteStatus(quote({ expires_on: "2026-12-14" }), job, TODAY), "expired");
});

test("an acceptance stands whatever happens to the job later", () => {
  const accepted = quote({ accepted_at: "2026-12-15T07:42:00Z" });
  assert.equal(quoteStatus(accepted, { ...job, quoted_amount: 1 }, "2028-01-01"), "accepted");
});

test("the customer never sees the lead-source prefix", () => {
  assert.equal(buildSnapshot(job).customer_name, "Tan Wei Ming");
});

test("the link goes before the closing line of the message", () => {
  assert.equal(
    withQuoteLink("Hello\n\nHope to hear from you the soonest!", "https://x/q/t"),
    "Hello\n\nView and accept your quotation here:\nhttps://x/q/t\n\nHope to hear from you the soonest!"
  );
});

test("only full-length tokens are looked up; deposits suggest 40%", () => {
  assert.equal(isQuoteToken("a".repeat(43)), true);
  assert.equal(isQuoteToken("a".repeat(42)), false);
  assert.equal(isQuoteToken("a".repeat(42) + "'"), false);
  assert.equal(suggestedDeposit(4080), 1632);
});
