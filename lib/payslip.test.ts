import assert from "node:assert/strict";
import test from "node:test";

import { calculatePay, formatHours, fullBasicOf, type PayInput } from "@/lib/payslip";

const pay = (over: Partial<PayInput>) =>
  calculatePay({ fullBasic: 900, workingDays: 26, leaveDays: 0, mcDays: 0, weekdayOtHours: 0, sundayOtHours: 0, sundayMultiplier: 2, bonus: 0, ...over });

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
