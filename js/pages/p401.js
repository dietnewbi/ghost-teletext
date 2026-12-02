/**
 * p401.js — Announcements page
 *
 * Displays today's scheduled announcements from sample-p401.json.
 * Verdict is based on the count of announcements:
 *   - 0 announcements → UNKNOWN (missing: true)
 *   - 1–10 → GO
 *   - >10 → CAREFUL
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

export const title   = "ANNOUNCEMENTS";
export const fastext = [100, 101, 201, 301];
export const maxAge  = 3600;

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

export async function load() {
  const result = await fetchData("p401", null, maxAge);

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

  /** @type {{ announcements: Array<{ time: string, title: string, venue: string }> }} */
  const data = /** @type {any} */ (result.data);
  const announcements = Array.isArray(data?.announcements) ? data.announcements : [];

  // Sort by time string (lexicographic — works for HH:MM format)
  const sorted = announcements.slice().sort((a, b) => {
    const ta = String(a.time ?? "");
    const tb = String(b.time ?? "");
    return ta < tb ? -1 : ta > tb ? 1 : 0;
  });

  // ── Build content rows ────────────────────────────────────────────────────

  const rows = [];

  rows.push(makeRow(""));
  rows.push(makeRow(" TIME  TITLE                VENUE", "cyan"));
  rows.push(makeRow(" -----  -------------------  --------", "cyan"));

  for (const ann of sorted) {
    const timeStr  = String(ann.time  ?? "").slice(0, 5).padEnd(5, " ");
    const titleStr = String(ann.title ?? "").slice(0, 19).padEnd(19, " ");
    const venueStr = String(ann.venue ?? "").slice(0, 11);

    // " HH:MM  TITLE(19)  VENUE(11)" → 1+5+2+19+2+11 = 40
    const lineText = ` ${timeStr}  ${titleStr}  ${venueStr}`;
    rows.push(makeRow(lineText.slice(0, COLS), "white"));
  }

  if (sorted.length === 0) {
    rows.push(makeRow("  NO ANNOUNCEMENTS TODAY", "white"));
  }

  rows.push(makeRow(""));
  rows.push(makeRow(` ${sorted.length} EVENT${sorted.length !== 1 ? "S" : ""} TODAY`, "cyan"));
  rows.push(makeRow(""));

  // ── Build verdict ─────────────────────────────────────────────────────────
  // Use count DataPoint: min=0, max=10. UNKNOWN when count === 0.

  const noEvents = sorted.length === 0;

  const dataPoints = [{
    label: "announcements today",
    value: sorted.length,
    min:   0,
    max:   10,
  }];

  const verdict = computeVerdict({
    values:  dataPoints,
    missing: noEvents,      // UNKNOWN when no events
    stale:   result.stale,
  });
  cache.setLastVerdictInput("p401", { values: dataPoints, missing: noEvents, stale: result.stale });

  const verdictColour = /** @type {Colour} */ (verdict.colour);
  rows.push(makeRow(` ${verdict.level}  ${verdict.reason}`, verdictColour));

  return {
    subpages:   [rows],
    verdict:    { values: dataPoints, missing: noEvents, stale: result.stale },
    sourceInfo: {
      name:      result.source ?? "UNKNOWN",
      fetchedAt: result.fetchedAt ?? "static",
    },
  };
}
