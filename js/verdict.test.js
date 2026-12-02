/**
 * Unit tests for verdict.js — computeVerdict
 * Run with: node --test js/verdict.test.js
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeVerdict } from "./verdict.js";

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Build a DataPoint that is in range */
const inRange  = (label = "x") => ({ label, value: 5, min: 0, max: 10 });
/** Build a DataPoint that is below min */
const tooLow   = (label = "x") => ({ label, value: -1, min: 0, max: 10 });
/** Build a DataPoint that is above max */
const tooHigh  = (label = "x") => ({ label, value: 11, min: 0, max: 10 });

// ─── UNKNOWN ─────────────────────────────────────────────────────────────────

describe("UNKNOWN cases", () => {
  it("returns UNKNOWN when input is null", () => {
    const r = computeVerdict(null);
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
  });

  it("returns UNKNOWN when input is undefined", () => {
    const r = computeVerdict(undefined);
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
  });

  it("returns UNKNOWN when missing is true", () => {
    const r = computeVerdict({ values: [inRange()], missing: true, stale: false });
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
    assert.equal(r.reason, "DATA MISSING OR STALE");
  });

  it("returns UNKNOWN when stale is true", () => {
    const r = computeVerdict({ values: [inRange()], missing: false, stale: true });
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
    assert.equal(r.reason, "DATA MISSING OR STALE");
  });

  it("returns UNKNOWN when both missing and stale are true", () => {
    const r = computeVerdict({ values: [], missing: true, stale: true });
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
  });

  it("returns UNKNOWN when a DataPoint value is null", () => {
    const pt = { label: "rain_mm", value: null, min: 0, max: 10 };
    const r = computeVerdict({ values: [pt], missing: false, stale: false });
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
  });

  it("returns UNKNOWN when a DataPoint value is undefined", () => {
    const pt = { label: "rain_mm", value: undefined, min: 0, max: 10 };
    const r = computeVerdict({ values: [pt], missing: false, stale: false });
    assert.equal(r.level,  "UNKNOWN");
    assert.equal(r.colour, "white");
  });
});

// ─── GO ──────────────────────────────────────────────────────────────────────

describe("GO cases", () => {
  it("returns GO when all values are in range", () => {
    const r = computeVerdict({ values: [inRange("a"), inRange("b")], missing: false, stale: false });
    assert.equal(r.level,  "GO");
    assert.equal(r.colour, "green");
    assert.equal(r.reason, "ALL CLEAR");
  });

  it("returns GO when values array is empty and data is fresh", () => {
    const r = computeVerdict({ values: [], missing: false, stale: false });
    assert.equal(r.level,  "GO");
    assert.equal(r.colour, "green");
  });

  it("returns GO when value equals min exactly (boundary)", () => {
    const pt = { label: "temp", value: 0, min: 0, max: 10 };
    const r = computeVerdict({ values: [pt], missing: false, stale: false });
    assert.equal(r.level, "GO");
  });

  it("returns GO when value equals max exactly (boundary)", () => {
    const pt = { label: "temp", value: 10, min: 0, max: 10 };
    const r = computeVerdict({ values: [pt], missing: false, stale: false });
    assert.equal(r.level, "GO");
  });
});

// ─── CAREFUL ─────────────────────────────────────────────────────────────────

describe("CAREFUL cases", () => {
  it("returns CAREFUL when exactly 1 DataPoint is out of range (too high)", () => {
    const r = computeVerdict({ values: [inRange("a"), tooHigh("rain_mm")], missing: false, stale: false });
    assert.equal(r.level,  "CAREFUL");
    assert.equal(r.colour, "yellow");
    assert.equal(r.reason, "rain_mm");
  });

  it("returns CAREFUL when exactly 1 DataPoint is out of range (too low)", () => {
    const r = computeVerdict({ values: [tooLow("wind_kph")], missing: false, stale: false });
    assert.equal(r.level,  "CAREFUL");
    assert.equal(r.colour, "yellow");
    assert.equal(r.reason, "wind_kph");
  });

  it("CAREFUL reason is the first out-of-range label", () => {
    // first OOR is "first_bad", second in-range is "ok"
    const r = computeVerdict({
      values: [tooHigh("first_bad"), inRange("ok")],
      missing: false,
      stale: false,
    });
    assert.equal(r.reason, "first_bad");
  });
});

// ─── AVOID ───────────────────────────────────────────────────────────────────

describe("AVOID cases", () => {
  it("returns AVOID when 2 DataPoints are out of range", () => {
    const r = computeVerdict({
      values: [tooHigh("a"), tooLow("b")],
      missing: false,
      stale: false,
    });
    assert.equal(r.level,  "AVOID");
    assert.equal(r.colour, "red");
    assert.equal(r.reason, "2 INDICATORS OUTSIDE RANGE");
  });

  it("returns AVOID when 3+ DataPoints are out of range", () => {
    const r = computeVerdict({
      values: [tooHigh("a"), tooLow("b"), tooHigh("c")],
      missing: false,
      stale: false,
    });
    assert.equal(r.level,  "AVOID");
    assert.equal(r.colour, "red");
    assert.equal(r.reason, "3 INDICATORS OUTSIDE RANGE");
  });
});

// ─── Reason truncation ───────────────────────────────────────────────────────

describe("reason length", () => {
  it("truncates a label longer than 40 characters in CAREFUL", () => {
    const longLabel = "a".repeat(50);
    const pt = { label: longLabel, value: 11, min: 0, max: 10 };
    const r = computeVerdict({ values: [pt], missing: false, stale: false });
    assert.equal(r.reason.length, 40);
  });

  it("AVOID reason with large count is truncated to ≤40 chars", () => {
    // 100 out-of-range points → "100 INDICATORS OUTSIDE RANGE" = 29 chars → fine
    const many = Array.from({ length: 100 }, (_, i) => tooHigh(`x${i}`));
    const r = computeVerdict({ values: many, missing: false, stale: false });
    assert.ok(r.reason.length <= 40, `reason too long: "${r.reason}"`);
  });

  it("reason is never longer than 40 chars for any verdict", () => {
    const cases = [
      computeVerdict(null),
      computeVerdict({ values: [], missing: true, stale: false }),
      computeVerdict({ values: [], missing: false, stale: false }),
      computeVerdict({ values: [tooHigh("x")], missing: false, stale: false }),
      computeVerdict({ values: [tooHigh("a"), tooLow("b")], missing: false, stale: false }),
    ];
    for (const r of cases) {
      assert.ok(r.reason.length <= 40, `reason "${r.reason}" exceeds 40 chars`);
    }
  });
});
