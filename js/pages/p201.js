/**
 * p201.js — Transit Crowding page
 *
 * Displays transit crowding by hour from sample-p201.json.
 * Verdict is based on occupancy DataPoints with range min=0, max=80.
 *   - Any occupancy > 95 → AVOID
 *   - Any occupancy > 80 → CAREFUL
 *   - All ≤ 80 → GO
 *
 * Requirements: 3, 4
 */

import { padRow }        from '../renderer.js';
import { fetchData }      from '../data/fetcher.js';
import { cache }          from '../data/cache.js';

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */
/** @typedef {Cell[]} Row */

export const title  = "TRANSIT CROWDING";
export const fastext = [100, 101, 301, 401];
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
 * Map occupancy to a display colour.
 * @param {number} occ
 * @returns {Colour}
 */
function crowdColour(occ) {
  if (occ > 95) return "red";
  if (occ > 80) return "yellow";
  return "green";
}

/**
 * Format an hour number as a readable time string, e.g. 7 → "07:00".
 * @param {number} hour
 * @returns {string}
 */
function fmtHour(hour) {
  return `${String(hour).padStart(2, "0")}:00`;
}

/**
 * Build a bar representing occupancy as block characters (max 20 blocks).
 * @param {number} occ  0–100
 * @returns {string}
 */
function buildBar(occ) {
  const filled = Math.round(Math.min(occ, 100) / 5); // 0–20 blocks
  return "█".repeat(filled).padEnd(20, "░");
}

export async function load() {
  const result = await fetchData("p201", null, maxAge);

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

  /** @type {{ crowding: Array<{ hour: number, line: string, occupancy: number }> }} */
  const data = /** @type {any} */ (result.data);
  const crowding = Array.isArray(data?.crowding) ? data.crowding : [];

  // ── Build content rows ────────────────────────────────────────────────────

  const rows = [];

  // Header
  rows.push(makeRow(""));
  rows.push(makeRow(" HOUR  LINE       OCCUPANCY", "cyan"));
  rows.push(makeRow(" ----  ---------- --------------------", "cyan"));

  for (const entry of crowding) {
    const timeStr = fmtHour(entry.hour);
    const lineStr = String(entry.line ?? "").slice(0, 10).padEnd(10, " ");
    const occ     = Number(entry.occupancy) || 0;
    const bar     = buildBar(occ);
    const occStr  = `${String(occ).padStart(3)}%`;

    // Col layout: " HH:00  LINE       BAR       OCC%"
    // " " + "HH:00" (5) + "  " + line(10) + " " + bar(20) + " " + "NNN%" (4) = 43 → trim to 40
    const lineText = ` ${timeStr}  ${lineStr} ${bar} ${occStr}`;
    const colour   = crowdColour(occ);
    rows.push(makeRow(lineText.slice(0, COLS), colour));
  }

  if (crowding.length === 0) {
    rows.push(makeRow("  NO CROWDING DATA", "white"));
  }

  rows.push(makeRow(""));

  // Legend — each coloured square is individually coloured
  const legendRow = makeRow(" ■ QUIET  ■ BUSY  ■ AVOID", "white");
  legendRow[1]  = { char: "■", fg: "green",  bg: "black" };
  legendRow[11] = { char: "■", fg: "yellow", bg: "black" };
  legendRow[18] = { char: "■", fg: "red",    bg: "black" };
  rows.push(legendRow);
  rows.push(makeRow(""));

  // ── Build verdict ─────────────────────────────────────────────────────────
  // Custom logic: AVOID if any occupancy > 95, CAREFUL if any > 80, else GO.
  // This avoids false AVOID triggers from computeVerdict's 2-point-out-of-range rule.

  let verdict;
  if (crowding.some((e) => Number(e.occupancy) > 95)) {
    verdict = { level: "AVOID", colour: "red", reason: "SEVERE CROWDING ON SOME LINES" };
  } else if (crowding.some((e) => Number(e.occupancy) > 80)) {
    verdict = { level: "CAREFUL", colour: "yellow", reason: "BUSY PERIODS TODAY" };
  } else {
    verdict = { level: "GO", colour: "green", reason: "ALL CLEAR" };
  }

  const dataPoints = crowding.map((entry) => ({
    label: `${fmtHour(entry.hour)} ${entry.line ?? "line"} occupancy`,
    value: Number(entry.occupancy) || 0,
    min:   0,
    max:   95,
  }));
  cache.setLastVerdictInput("p201", { values: dataPoints, missing: result.missing, stale: result.stale });

  // Verdict row (always rendered as the last content row before source)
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
