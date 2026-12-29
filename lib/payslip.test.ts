import assert from "node:assert/strict";
import test from "node:test";

import { calculatePay, formatHours, fullBasicOf, payLines, payRateFor, progressOf, type PayInput, type Payslip } from "@/lib/payslip";

const pay = (over: Partial<PayInput>) =>
  calculatePay({ fullBasic: 900, workingDays: 26, leaveDays: 0, mcDays: 0, weekdayOtHours: 0, sundayOtHours: 0, sundayMultiplier: 2, bonus: 0, deductions: 0, ...over });

test("a full month is unchanged: real payslips from November 2026", () => {
  const a = pay({ sundayOtHours: 9, bonus: 50 });
  assert.deepEqual([a.finalBasic, a.otPerHour, a.builtInOtHours, a.totalOtHours, a.otAmount, a.total], [900, 6.49, 78, 87, 584.13, 1534.13]);
  const b = pay({ fullBasic: 700, workingDays: 23, sundayOtHours: 8 });
  assert.deepEqual([b.finalBasic, b.builtInOtHours, b.otAmount, b.total], [619.23, 69, 402.16, 1021.39]);
});

test("leave lowers basic pay and takes 3 hours a day off the 3-hr OT", () => {
  const p = pay({ leaveDays: 2 });
  assert.deepEqual([p.finalBasic, p.builtInOtHours, p.otPerHour], [830.77, 72, 6.49]);
  // Same money as the old way of lowering the working days by hand.
  assert.deepEqual(pay({ fullBasic: 700, leaveDays: 3, sundayOtHours: 8 }), pay({ fullBasic: 700, workingDays: 23, sundayOtHours: 8 }));
});

test("MC only takes the 3 hours a day; basic pay stays whole", () => {
  const p = pay({ mcDays: 2 });
  assert.deepEqual([p.finalBasic, p.builtInOtHours], [900, 72]);
});

test("leave, MC and half days add up, and never go below zero", () => {
  const p = pay({ leaveDays: 1.5, mcDays: 1 });
  assert.deepEqual([p.finalBasic, p.builtInOtHours], [848.08, 70.5]);
  const gone = pay({ leaveDays: 26, mcDays: 1 });
  assert.deepEqual([gone.finalBasic, gone.builtInOtHours, gone.total], [0, 0, 0]);
});

test("older payslips still show the worker's normal basic", () => {
  assert.equal(fullBasicOf({ basic_salary: 619.23, working_days: 23 }), 700);
  assert.equal(fullBasicOf({ basic_salary: "900.00", working_days: 26, full_basic_salary: null }), 900);
  assert.equal(fullBasicOf({ basic_salary: 830.77, working_days: 26, full_basic_salary: 900 }), 900);
  assert.deepEqual([formatHours(78), formatHours(76.5)], ["78h", "76.5h"]);
});

test("an advance comes off the total and nothing else", () => {
  const p = pay({ deductions: 200 });
  assert.deepEqual([p.finalBasic, p.otAmount, p.total], [900, 506.25, 1206.25]);
});

test("a raise counts from its month, not before", () => {
  const worker = { id: "a", basic_salary: 900, sunday_ot_multiplier: 2 };
  const rates = [
    { worker_id: "a", from_month: "2027-01-01", basic_salary: 1000, sunday_ot_multiplier: 2 },
    { worker_id: "a", from_month: "2000-01-01", basic_salary: 850, sunday_ot_multiplier: 1.5 },
    { worker_id: "b", from_month: "2026-01-01", basic_salary: 1, sunday_ot_multiplier: 1 },
  ];
  assert.deepEqual(payRateFor(worker, rates, 12, 2026), { basic: 850, sundayMultiplier: 1.5 });
  assert.deepEqual(payRateFor(worker, rates, 1, 2027), { basic: 1000, sundayMultiplier: 2 });
  assert.deepEqual(payRateFor(worker, [], 1, 2027), { basic: 900, sundayMultiplier: 2 });
});

test("a payslip moves from approve to pay to sign", () => {
  const at = (approved_at: string | null, paid_on: string | null, signed_at: string | null) => progressOf({ approved_at, paid_on, signed_at }).next;
  assert.deepEqual([at(null, null, null), at("x", null, null), at("x", "x", null), at("x", null, "x"), at("x", "x", "x")], ["approve", "pay", "sign", "pay", "done"]);
  assert.equal(at(null, null, "x"), "done"); // signed under the old way of working
});

test("the explanation always adds up to the payslip", () => {
  const slip = (over: Partial<Payslip>) => ({ basic_salary: 830.77, full_basic_salary: 900, working_days: 26, leave_days: 2, mc_days: 1, ot_per_hour: 6.49, additional_3hr_ot: 69, additional_ot: 9, total_ot: 78, total_ot_amount: 525.72, weekday_ot_hours: 0, weekday_ot_amount: 0, sunday_ot_hours: 9, sunday_ot_multiplier: 2, sunday_ot_amount: 77.88, ...over }) as Payslip;
  const sum = (p: Payslip) => Math.round(payLines(p).reduce((s, l) => s + l.amount, 0) * 100) / 100;
  assert.equal(sum(slip({})), 1356.49);
  assert.deepEqual(payLines(slip({})).map(l => l.label), ["Basic salary", "Less 2 days leave", "Daily overtime", "Sunday overtime"]);
  assert.match(payLines(slip({}))[2].hint!, /69h at \$6\.49 \(3h a day, not for 2 days leave and 1 day MC\)/);
  // From before Sundays and leave were tracked.
  const old = slip({ basic_salary: 619.23, full_basic_salary: null, working_days: 23, leave_days: 0, mc_days: 0, sunday_ot_hours: 0, sunday_ot_amount: 0, total_ot_amount: 400 });
  assert.deepEqual(payLines(old).map(l => l.label), ["Basic salary", "Less 3 days not employed", "Overtime"]);
  assert.equal(sum(old), 1019.23);
});
