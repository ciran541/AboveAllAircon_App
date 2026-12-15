/**
 * lib/brands.test.ts — one spelling per brand, without inventing brands.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { normalizeBrand } from "@/lib/brands";

test("case and stray spaces are tidied", () => {
  assert.equal(normalizeBrand("starmex "), "Starmex");
  assert.equal(normalizeBrand("  DAIKIN"), "Daikin");
  assert.equal(normalizeBrand("lg"), "LG");
});

test("near-miss spellings snap to the brand", () => {
  assert.equal(normalizeBrand("Mitusbishi"), "Mitsubishi");
  assert.equal(normalizeBrand("mitsubushi"), "Mitsubishi");
  assert.equal(normalizeBrand("Diakin"), "Daikin");
  assert.equal(normalizeBrand("Panasonnic"), "Panasonic");
});

test("a model or series after the brand is kept", () => {
  assert.equal(normalizeBrand("daikin iSmile"), "Daikin iSmile");
  assert.equal(normalizeBrand("Mitsubishi Electric"), "Mitsubishi");
  assert.equal(normalizeBrand("mitusbishi starmex"), "Mitsubishi starmex");
});

test("short or unknown names are never 'corrected'", () => {
  assert.equal(normalizeBrand("GE"), "GE");
  assert.equal(normalizeBrand("Tecno"), "Tecno");
  assert.equal(normalizeBrand("Kelvinator"), "Kelvinator");
});

test("blank is null", () => {
  assert.equal(normalizeBrand(""), null);
  assert.equal(normalizeBrand("   "), null);
  assert.equal(normalizeBrand(null), null);
});
