/**
 * The guide shows itself to everyone, so a bad entry is everyone's problem.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { MAX_STEPS, RELEASES, guideSince, releasesFor, type Release } from "@/lib/releases";

const release = (over: Partial<Release>): Release => ({ id: "x", title: "t", intro: "i", roles: ["admin"], steps: [{ title: "a", body: "b" }], ...over });

test("each role gets the newest guide meant for it", () => {
  const list = [release({ id: "new" }), release({ id: "old", roles: ["admin", "staff"] })];
  assert.equal(releasesFor("admin", list)[0].id, "new");
  assert.equal(releasesFor("staff", list)[0].id, "old");
  assert.deepEqual(releasesFor("staff", [release({})]), []);
  assert.deepEqual(releasesFor("admin", [release({ steps: [] })]), []);
});

test("missed guides come together, and only what's new to you", () => {
  const steps = (n: number, name: string) => Array.from({ length: n }, (_, i) => ({ title: `${name}${i}`, body: "b" }));
  const list = [release({ id: "c", title: "C", steps: steps(1, "c") }), release({ id: "b", title: "B", steps: steps(7, "b") }), release({ id: "a", title: "A", steps: steps(3, "a") })];
  const never = guideSince("", list)!;
  assert.deepEqual([never.id, never.title, never.steps.length], ["c", "B", 8]); // "a" would make it too long
  const missedOne = guideSince("b", list)!;
  assert.deepEqual([missedOne.id, missedOne.title, missedOne.steps.length], ["c", "C", 1]);
  assert.equal(guideSince("c", list)!.steps.length, 8); // reopened from the menu
  assert.equal(guideSince("", []), null);
});

test("every guide is short, complete, and has its own id", () => {
  assert.equal(new Set(RELEASES.map((r) => r.id)).size, RELEASES.length);
  for (const r of RELEASES) {
    assert.ok(r.steps.length <= MAX_STEPS, `${r.id} is too long to sit through`);
    for (const s of r.steps) {
      assert.ok(s.title && s.body, `${r.id} has an empty step`);
      assert.ok(s.body.length <= 240, `"${s.title}" is too long`);
      if (s.page) assert.match(s.page, /^\/dashboard\//);
    }
  }
});
