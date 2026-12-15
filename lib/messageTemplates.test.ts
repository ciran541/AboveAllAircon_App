/**
 * lib/messageTemplates.test.ts — messages read naturally and say the right thing.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { MESSAGE_TEMPLATES, balanceOf, greetingName, templatesFor } from "@/lib/messageTemplates";

const TODAY = "2026-12-14";
const byId = (id: string) => MESSAGE_TEMPLATES.find((t) => t.id === id)!;

test("lead-source prefixes never reach the customer", () => {
  assert.equal(greetingName("YME Shah Azmi"), "Shah Azmi");
  assert.equal(greetingName("WA Foh Swee Fung"), "Foh Swee Fung");
  assert.equal(greetingName("Id Thin"), "Thin");
  // Real names that merely start with the same letters are left alone.
  assert.equal(greetingName("Idris Elba"), "Idris Elba");
  assert.equal(greetingName("Wai Kit"), "Wai Kit");
  assert.equal(greetingName("Wa"), "Wa");
  assert.equal(greetingName("  "), "there");
});

test("a quote follow-up gives the real date, and never a passed one", () => {
  const job = { stage: "Quotation Sent", customer_name: "Nur Aisyah" };
  assert.match(byId("quote-follow-up").build({ ...job, expiry_date: "2026-12-20" }, TODAY), /valid until Sun 20 Dec\./);
  assert.doesNotMatch(byId("quote-follow-up").build({ ...job, expiry_date: "2026-12-01" }, TODAY), /valid until/);
});

test("a visit reminder uses the whole name and an exact date", () => {
  const text = byId("visit-reminder").build(
    { stage: "Site Visit Scheduled", customer_name: "Tan Wei Ming", visit_date: "2026-12-15", visit_time: "14:00", customer_address: "Blk 123 AMK Ave 6" },
    TODAY
  );
  assert.match(text, /^Hi Tan Wei Ming,/);
  assert.match(text, /site visit tomorrow \(Tue 15 Dec\) at 2pm at Blk 123 AMK Ave 6\./);
});

test("missing details are left out rather than printed as blanks", () => {
  const text = byId("visit-reminder").build({ stage: "Site Visit Scheduled" }, TODAY);
  assert.match(text, /^Hi there,/);
  assert.doesNotMatch(text, /undefined|null| at \./);
});

test("the payment reminder states what is actually owed", () => {
  const job = { stage: "Job Done (Payment Pending)", quoted_amount: 4380, deposit_collected: 1000, cv_redeemed: true, cv_amount: 300, final_payment_collected: 0 };
  assert.equal(balanceOf(job), 3080);
  assert.match(byId("payment-reminder").build(job), /\$3,080 is still outstanding/);
});

test("templates that fit the stage come first", () => {
  const order = templatesFor({ stage: "Quotation Sent" });
  assert.equal(order[0].template.id, "quote-follow-up");
  assert.equal(order[0].suggested, true);
  // "In Progress" is stored for what the app calls First Visit.
  assert.equal(templatesFor({ stage: "In Progress" })[0].template.id, "job-reminder");
});
