/**
 * verdict.js — pure verdict engine
 * No side effects, no external dependencies.
 *
 * Feature: ghost-teletext
 */

/**
 * @typedef {{ label: string, value: number, min: number, max: number }} DataPoint
 * @typedef {{ values: DataPoint[], missing: boolean, stale: boolean }} VerdictInput
 * @typedef {{ level: "GO"|"CAREFUL"|"AVOID"|"UNKNOWN", colour: "green"|"yellow"|"red"|"white", reason: string }} VerdictResult
 */

const COLOUR_MAP = {
  GO:      "green",
  CAREFUL: "yellow",
  AVOID:   "red",
  UNKNOWN: "white",
};

/**
 * Truncate a string to at most 40 characters.
 * @param {string} s
 * @returns {string}
 */
function trunc40(s) {
  return s.length <= 40 ? s : s.slice(0, 40);
}

/**
 * Compute a GO / CAREFUL / AVOID / UNKNOWN verdict from structured input.
 *
 * Decision tree:
 *   1. null/undefined input, or input.missing, or input.stale → UNKNOWN
 *   2. any DataPoint outside [min, max] → CAREFUL (1 point) or AVOID (2+)
 *   3. all points in range → GO
 *
 * @param {VerdictInput | null | undefined} input
 * @returns {VerdictResult}
 */
export function computeVerdict(input) {
  // Rule: treat null/undefined as missing
  if (input == null) {
    return { level: "UNKNOWN", colour: COLOUR_MAP.UNKNOWN, reason: trunc40("DATA MISSING OR STALE") };
  }

  const { missing, stale, values } = input;

  // Step 1 — missing or stale data
  if (missing || stale) {
    return { level: "UNKNOWN", colour: COLOUR_MAP.UNKNOWN, reason: trunc40("DATA MISSING OR STALE") };
  }

  // Step 2 — collect out-of-range DataPoints
  // A DataPoint with a null/undefined value is treated as missing → UNKNOWN
  const safeValues = Array.isArray(values) ? values : [];

  for (const pt of safeValues) {
    if (pt.value == null) {
      return { level: "UNKNOWN", colour: COLOUR_MAP.UNKNOWN, reason: trunc40("DATA MISSING OR STALE") };
    }
  }

  const outOfRange = safeValues.filter(
    (pt) => pt.value < pt.min || pt.value > pt.max
  );

  if (outOfRange.length === 1) {
    return {
      level:  "CAREFUL",
      colour: COLOUR_MAP.CAREFUL,
      reason: trunc40(outOfRange[0].label),
    };
  }

  if (outOfRange.length >= 2) {
    return {
      level:  "AVOID",
      colour: COLOUR_MAP.AVOID,
      reason: trunc40(`${outOfRange.length} INDICATORS OUTSIDE RANGE`),
    };
  }

  // Step 3 — all in range
  return { level: "GO", colour: COLOUR_MAP.GO, reason: trunc40("ALL CLEAR") };
}
