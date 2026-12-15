/**
 * The guide shows itself to everyone, so a bad entry is everyone's problem.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { RELEASES, latestRelease, type Release } from "@/lib/releases";

const release = (over: Partial<Release>): Release => ({ id: "x", title: "t", intro: "i", roles: ["admin"], steps: [{ title: "a", body: "b" }], ...over });

test("each role gets the newest guide meant for it", () => {
  const list = [release({ id: "new" }), release({ id: "old", roles: ["admin", "staff"] })];
  assert.equal(latestRelease("admin", list)?.id, "new");
  assert.equal(latestRelease("staff", list)?.id, "old");
  assert.equal(latestRelease("staff", [release({})]), null);
  assert.equal(latestRelease("admin", [release({ steps: [] })]), null);
});

test("every guide is short, complete, and has its own id", () => {
  assert.equal(new Set(RELEASES.map((r) => r.id)).size, RELEASES.length);
  for (const r of RELEASES) {
    assert.ok(r.steps.length <= 8, `${r.id} is too long to sit through`);
    for (const s of r.steps) {
      assert.ok(s.title && s.body, `${r.id} has an empty step`);
      assert.ok(s.body.length <= 240, `"${s.title}" is too long`);
      if (s.page) assert.match(s.page, /^\/dashboard\//);
    }
  }
});
