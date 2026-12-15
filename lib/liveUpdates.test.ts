/**
 * Live updates: refresh what's on screen, announce only what matters.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { affectsPage, describeActivity, isLivePage, type ActivityRow } from "@/lib/liveUpdates";

const BOARD = "/dashboard/jobs";
const ctx = (over = {}) => ({ me: "me", pathname: BOARD, actorName: "Nur", jobName: "Tan Wei Ming", ...over });
const row = (over: Partial<ActivityRow> = {}): ActivityRow => ({ job_id: "j1", actor_id: "nur", action: "updated", changes: [], ...over });
const moved = [{ field: "stage", from: "Job Scheduled", to: "In Progress" }];

test("a job page refreshes for its own job only", () => {
  assert.equal(affectsPage("/dashboard/jobs/j1", "j1"), true);
  assert.equal(affectsPage("/dashboard/jobs/j2", "j1"), false);
  assert.equal(affectsPage(BOARD, "j1"), true);
});

test("pages without jobs, and the costly sync log, are left alone", () => {
  for (const p of ["/dashboard/logs", "/dashboard/salary", "/dashboard/inventory", "/q/abc"]) assert.equal(isLivePage(p), false, p);
});

test("stage moves use the label people see", () => {
  assert.equal(describeActivity(row({ changes: moved }), ctx()), "Nur moved Tan Wei Ming to First Visit.");
});

test("your own changes are not announced", () => {
  assert.equal(describeActivity(row({ actor_id: "me", changes: moved }), ctx()), null);
});

test("an accepted quote is news everywhere; a stage move isn't", () => {
  const accepted = row({ actor_id: null, changes: [{ field: "quote_accepted", from: null, to: "Tan Wei Ming" }] });
  assert.equal(describeActivity(accepted, ctx({ pathname: "/dashboard/salary", actorName: null })), "Tan Wei Ming accepted their quote.");
  assert.equal(describeActivity(row({ changes: moved }), ctx({ pathname: "/dashboard/salary" })), null);
});

test("small edits stay quiet on the board but explain themselves on the job", () => {
  const edit = row({ changes: [{ field: "notes", from: null, to: "x" }] });
  assert.equal(describeActivity(edit, ctx()), null);
  assert.equal(describeActivity(edit, ctx({ pathname: "/dashboard/jobs/j1" })), "Nur just updated this job.");
  assert.equal(describeActivity(edit, ctx({ pathname: "/dashboard/jobs/j2" })), null);
});

test("new, lost and deleted jobs, with gaps filled sensibly", () => {
  assert.equal(describeActivity(row({ action: "created" }), ctx({ actorName: "AI Assistant" })), "AI Assistant added a new job: Tan Wei Ming.");
  assert.equal(describeActivity(row({ changes: [{ field: "status", from: "open", to: "closed" }] }), ctx()), "Nur marked Tan Wei Ming as lost.");
  assert.equal(describeActivity(row({ action: "deleted", job_label: "Grace Ong (91234567)" }), ctx({ actorName: null, jobName: null })), "Someone deleted the job for Grace Ong (91234567).");
});
