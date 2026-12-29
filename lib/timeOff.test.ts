import assert from "node:assert/strict";
import test from "node:test";

import { datesBetween, formatDay, formatDays, isSunday, monthDates, workingDates } from "@/lib/timeOff";

test("leave skips Sundays and can run into the next month", () => {
  assert.deepEqual(workingDates("2026-11-27", "2026-12-01"), ["2026-11-27", "2026-11-28", "2026-11-30", "2026-12-01"]);
  assert.deepEqual(workingDates("2026-12-13", "2026-12-13"), []); // a Sunday
  assert.equal(isSunday("2026-12-13"), true);
});

test("missing or backwards dates give nothing", () => {
  assert.deepEqual([datesBetween("", "2026-12-01"), datesBetween("2026-12-02", "2026-12-01"), datesBetween("2026-13-01", "2026-13-02")], [[], [], []]);
});

test("months have the right days", () => {
  assert.deepEqual([monthDates(12, 2026).length, monthDates(2, 2027).length, monthDates(2, 2028).length], [31, 28, 29]);
  assert.deepEqual([monthDates(12, 2026)[0], monthDates(12, 2026).at(-1)], ["2026-12-01", "2026-12-31"]);
});

test("days read naturally", () => {
  assert.deepEqual([0, 0.5, 1, 1.5, 2].map(formatDays), ["0 days", "0.5 day", "1 day", "1.5 days", "2 days"]);
  assert.equal(formatDay("2026-12-07"), "Mon, 7 Dec");
});
