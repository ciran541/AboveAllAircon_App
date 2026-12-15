/**
 * lib/friendlyDate.test.ts — dates as people say them.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { friendlyDateTime, friendlyDay, friendlyTime, greetingFor } from "@/lib/friendlyDate";

// A Monday.
const TODAY = "2026-12-14";

test("near days read as words", () => {
  assert.equal(friendlyDay("2026-12-14", TODAY), "Today");
  assert.equal(friendlyDay("2026-12-15", TODAY), "Tomorrow");
  assert.equal(friendlyDay("2026-12-13", TODAY), "Yesterday");
});

test("the coming week reads as a weekday", () => {
  assert.equal(friendlyDay("2026-12-17", TODAY), "Thu");
  assert.equal(friendlyDay("2026-12-20", TODAY), "Sun");
});

test("further out reads as weekday, day and month", () => {
  assert.equal(friendlyDay("2026-12-21", TODAY), "Mon 21 Dec");
  assert.equal(friendlyDay("2026-12-01", TODAY), "Tue 1 Dec");
});

test("another year says which year", () => {
  assert.equal(friendlyDay("2027-01-05", TODAY), "Tue 5 Jan 2027");
});

test("timestamps and junk are handled", () => {
  assert.equal(friendlyDay("2026-12-15T09:00:00+08:00", TODAY), "Tomorrow");
  assert.equal(friendlyDay("", TODAY), null);
  assert.equal(friendlyDay(null, TODAY), null);
  assert.equal(friendlyDay("next week", TODAY), null);
});

test("times drop the minutes on the hour", () => {
  assert.equal(friendlyTime("14:00"), "2pm");
  assert.equal(friendlyTime("14:30:00"), "2:30pm");
  assert.equal(friendlyTime("09:05"), "9:05am");
  assert.equal(friendlyTime("00:00"), "12am");
  assert.equal(friendlyTime("12:00"), "12pm");
  assert.equal(friendlyTime("2:30 PM"), "2:30pm");
  assert.equal(friendlyTime("25:00"), null);
  assert.equal(friendlyTime(""), null);
});

test("day and time combine", () => {
  assert.equal(friendlyDateTime("2026-12-15", "14:00", TODAY), "Tomorrow, 2pm");
  assert.equal(friendlyDateTime("2026-12-15", null, TODAY), "Tomorrow");
  assert.equal(friendlyDateTime(null, "14:00", TODAY), null);
});

test("greetings follow the hour", () => {
  assert.equal(greetingFor(8), "Good morning");
  assert.equal(greetingFor(13), "Good afternoon");
  assert.equal(greetingFor(19), "Good evening");
});
