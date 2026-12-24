import assert from "node:assert/strict";
import test from "node:test";

import { formatDays, timeOffProblem } from "@/lib/timeOff";

const at = (entry_date: string, days: number) => ({ entry_date, days });

test("ordinary leave and half days are fine", () => {
  assert.equal(timeOffProblem(at("2026-11-02", 3), []), null);
  assert.equal(timeOffProblem(at("2026-11-02", 0.5), [at("2026-11-02", 0.5)]), null);
  assert.equal(timeOffProblem(at("2026-11-05", 1), [at("2026-11-02", 3)]), null);
});

test("the same day can't be taken twice, and Sundays aren't counted", () => {
  assert.match(timeOffProblem(at("2026-11-04", 1), [at("2026-11-02", 3)])!, /4 Nov/);
  assert.match(timeOffProblem(at("2026-11-02", 1), [at("2026-11-02", 0.5)])!, /already/);
  // Sat 7 Nov for 2 days is Sat and Mon.
  assert.match(timeOffProblem(at("2026-11-09", 1), [at("2026-11-07", 2)])!, /9 Nov/);
});

test("leave that runs into the next month has to be split", () => {
  assert.equal(timeOffProblem(at("2026-11-27", 3), []), null); // Fri, Sat, Mon 30
  assert.match(timeOffProblem(at("2026-11-27", 4), [])!, /Only 3 working days are left/);
  assert.match(timeOffProblem(at("2027-01-31", 1), [])!, /Only 0/); // a Sunday, last of the month
});

test("odd input is refused", () => {
  for (const days of [0, -1, 0.3, 40, NaN]) assert.ok(timeOffProblem(at("2026-11-02", days), []), String(days));
  assert.ok(timeOffProblem(at("", 1), []));
  assert.ok(timeOffProblem(at("2026-13-01", 1), []));
});

test("days read naturally", () => {
  assert.deepEqual([0, 0.5, 1, 1.5, 2].map(formatDays), ["0 days", "0.5 day", "1 day", "1.5 days", "2 days"]);
});
