/**
 * p301.js — Quiet Now page
 *
 * Displays facilities ordered by occupancy percentage (least crowded first)
 * from sample-p301.json.
 * Verdict is based on occupancy% DataPoints with range min=0, max=50.
 *   - Any facility > 50% full → CAREFUL
 *   - All ≤ 50% → GO
 *
 * Requirements: 3, 4
 */

import { padRow }         from '../renderer.js';
import { computeVerdict } from '../verdict.js';
import { fetchData }      from '../data/fetcher.js';
import { cache }          from '../data/cache.js';

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */
/** @typedef {Cell[]} Row */

export const title   = "QUIET NOW";
export const fastext = [100, 101, 201, 401];
export const maxAge  = 300;

const COLS = 40;

/**
 * Build a 40-cell Row from a string with uniform colour.
 *
 * @param {string} text
 * @param {Colour} [fg="white"]
 * @param {Colour} [bg="black"]
 * @returns {Row}
 */
function makeRow(text, fg = "white", bg = "black") {
  const padded = text.padEnd(COLS, " ").slice(0, COLS);
  return padRow([...padded].map((ch) => ({ char: ch, fg, bg })));
}

/**
 * Map occupancy percentage to a display colour.
 * @param {number} pct  0–100
 * @returns {Colour}
 */
function occupancyColour(pct) {
  if (pct > 75) return "red";
  if (pct > 50) return "yellow";
  if (pct > 25) return "white";
  return "green";
}

/**
 * Build a visual bar for occupancy (max 20 blocks).
 * @param {number} pct  0–100
 * @returns {string}
 */
function buildBar(pct) {
  const filled = Math.round(Math.min(pct, 100) / 5); // 0–20
  return "█".repeat(filled).padEnd(20, "░");
}

export async function load() {
  const result = await fetchData("p301", null, maxAge);

  if (result.missing) {
    return {
      subpages: [[
        makeRow(""),
        makeRow("  NO DATA AVAILABLE", "white"),
        makeRow(""),
      ]],
      verdict: { values: [], missing: true, stale: false },
      sourceInfo: { name: "UNKNOWN", fetchedAt: Date.now() },
    };
  }

  /** @type {{ facilities: Array<{ name: string, occupancy: number, capacity: number }> }} */
  const data = /** @type {any} */ (result.data);
  const rawFacilities = Array.isArray(data?.facilities) ? data.facilities : [];

  // Compute occupancy % and sort least crowded first
  const facilities = rawFacilities
    .map((f) => {
      const occ = Number(f.occupancy) || 0;
      const cap = Number(f.capacity)  || 1; // avoid divide-by-zero
      const pct = Math.round((occ / cap) * 100);
      return { name: String(f.name ?? ""), occupancy: occ, capacity: cap, pct };
    })
    .sort((a, b) => a.pct - b.pct);

  // ── Build content rows ────────────────────────────────────────────────────

  const rows = [];

  rows.push(makeRow(""));
  rows.push(makeRow(" FACILITY          OCCUPANCY", "cyan"));
  rows.push(makeRow(" -----------------  --------------------", "cyan"));

  for (const f of facilities) {
    const nameStr = f.name.slice(0, 17).padEnd(17, " ");
    const bar     = buildBar(f.pct);
    const pctStr  = `${String(f.pct).padStart(3)}%`;

    // " NAME(17)  BAR(20) PCT%(4)" → 1+17+2+20+1+4 = 45 → trim to 40
    const lineText = ` ${nameStr}  ${bar} ${pctStr}`;
    const colour   = occupancyColour(f.pct);
    rows.push(makeRow(lineText.slice(0, COLS), colour));
  }

  if (facilities.length === 0) {
    rows.push(makeRow("  NO FACILITY DATA", "white"));
  }

  rows.push(makeRow(""));

  // Legend
  const legendRow = makeRow(" ■ QUIET  ■ MEDIUM  ■ BUSY  ■ FULL", "white");
  legendRow[1]  = { char: "■", fg: "green",  bg: "black" };
  legendRow[11] = { char: "■", fg: "white",  bg: "black" };
  legendRow[20] = { char: "■", fg: "yellow", bg: "black" };
  legendRow[27] = { char: "■", fg: "red",    bg: "black" };
  rows.push(legendRow);
  rows.push(makeRow(""));

  // ── Build verdict ─────────────────────────────────────────────────────────

  const dataPoints = facilities.map((f) => ({
    label: `${f.name.slice(0, 20)} occupancy`,
    value: f.pct,
    min:   0,
    max:   50,
  }));

  const verdict = computeVerdict({
    values:  dataPoints,
    missing: result.missing,
    stale:   result.stale,
  });
  cache.setLastVerdictInput("p301", { values: dataPoints, missing: result.missing, stale: result.stale });

  const verdictColour = /** @type {Colour} */ (verdict.colour);
  rows.push(makeRow(` ${verdict.level}  ${verdict.reason}`, verdictColour));

  return {
    subpages:   [rows],
    verdict:    { values: dataPoints, missing: result.missing, stale: result.stale },
    sourceInfo: {
      name:      result.source ?? "UNKNOWN",
      fetchedAt: result.fetchedAt ?? "static",
    },
  };
}
