/**
 * The date phrase on job cards: short, and lateness in words, not only colour.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { formatMoney, stageDateText } from "@/app/dashboard/jobs/jobDates";

const TODAY = "2026-12-15"; // a Tuesday
const text = (stage: string, over: Record<string, unknown>) =>
  stageDateText({ status: "open", ...over } as any, stage, TODAY)?.text ?? null;

test("upcoming dates read as a phrase", () => {
  assert.equal(text("Site Visit Scheduled", { visit_date: "2026-12-16" }), "Visit tomorrow");
  assert.equal(text("Job Scheduled", { job_date: "2026-12-29" }), "Job Tue 29 Dec");
  assert.equal(text("Quotation Sent", { expiry_date: "2026-12-18" }), "Expires Fri");
  assert.equal(stageDateText({ status: "open", visit_date: TODAY } as any, "Site Visit Scheduled", TODAY)?.tone, "brand");
});

test("late ones say so in words", () => {
  assert.equal(text("First Visit", { job_date: "2026-12-03" }), "Job was 3 Dec");
  assert.equal(text("Site Visit Scheduled", { visit_date: "2026-12-14" }), "Visit was yesterday");
  assert.equal(text("Quotation Sent", { expiry_date: "2026-12-01" }), "Expired 1 Dec");
  assert.equal(text("Job Done (Payment Pending)", { job_date: "2026-11-20" }), "Unpaid since 20 Nov");
});

test("nothing to say without a date, and lost jobs are never late", () => {
  assert.equal(text("Job Scheduled", { job_date: null }), null);
  assert.equal(stageDateText({ status: "closed", job_date: "2026-12-01" } as any, "Job Scheduled", TODAY)?.tone, "neutral");
});

test("money shows two decimals only when there are cents", () => {
  assert.equal(formatMoney(4380), "$4,380");
  assert.equal(formatMoney(3215.5), "$3,215.50");
});
