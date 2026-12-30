/**
 * Sheets backup: remaining_balance must be what the customer still owes.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { buildPayload } from "@/lib/sheetsBackup";

const job = { id: "job-1", stage: "Job Done (Payment Pending)", quoted_amount: 4000, deposit_amount: 1600, deposit_collected: 1600, cv_redeemed: false, cv_amount: 0, final_payment_collected: 0 };
const remaining = (changes: object) => buildPayload({ ...job, ...changes }).remaining_balance;

test("a part-paid balance leaves the rest owing", () => {
  assert.equal(remaining({}), "2400");
  assert.equal(remaining({ final_payment_collected: 1000 }), "1400");
  assert.equal(remaining({ final_payment_collected: 2400 }), "0");
});

test("only the deposit received comes off, not the deposit agreed", () => {
  assert.equal(remaining({ deposit_collected: 500 }), "3500");
  assert.equal(remaining({ deposit_collected: null }), "4000");
});

test("a voucher comes off only once it is redeemed", () => {
  assert.equal(remaining({ cv_amount: 300 }), "2400");
  assert.equal(remaining({ cv_amount: 300, cv_redeemed: true }), "2100");
});

test("cents stay clean, and paying too much never shows a minus", () => {
  assert.equal(remaining({ quoted_amount: 4180.1, deposit_collected: 1672.04 }), "2508.06");
  assert.equal(remaining({ final_payment_collected: 3000 }), "0");
});

test("the columns the sheet's script reads keep their names and Yes/No values", () => {
  const row = buildPayload({ ...job, final_payment_collected: 1000, cv_amount: 300 });
  assert.deepEqual(Object.keys(row), [
    "job_id", "customer_name", "contact", "address", "unit_type", "service_type", "stage", "ac_brand", "unit_count",
    "visit_date", "visit_time", "job_date", "job_time", "second_visit_date", "second_visit_time",
    "quoted_amount", "deposit_amount", "deposit_collected", "cv_redeemed", "cv_amount", "final_payment_collected",
    "remaining_balance", "payment_status", "engineer_name", "notes", "created_at", "last_synced",
  ]);
  assert.equal(row.deposit_amount, "1600");
  assert.equal(row.deposit_collected, "Yes");
  assert.equal(row.cv_redeemed, "No");
  assert.equal(row.cv_amount, "300");
  assert.equal(row.final_payment_collected, "Yes");
});
