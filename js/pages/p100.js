/**
 * p100.js — Ghost Teletext Index Page
 *
 * Static 40×24 index listing all available pages with their page numbers and
 * titles. Never stale (maxAge: Infinity). No verdict line — this is a directory
 * page, not a data page.
 *
 * Requirements: 1, 3
 */

import { padRow } from '../renderer.js';

// ---------------------------------------------------------------------------
// Module exports (PageModule interface)
// ---------------------------------------------------------------------------

export const title = "GHOST TELETEXT INDEX";
export const fastext = [101, 201, 301, 401];
export const maxAge = Infinity;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a single Row (Cell[40]) from a plain text string and a colour.
 *
 * @param {string} text
 * @param {import('../renderer.js').Colour} [fg]
 * @param {import('../renderer.js').Colour} [bg]
 * @returns {import('../renderer.js').Cell[]}
 */
function makeRow(text, fg = "white", bg = "black") {
  const cells = [...text].map((char) => ({ char, fg, bg }));
  return padRow(cells);
}

/** Returns a blank padded row (white-on-black spaces). */
function blankRow() {
  return padRow([]);
}

// ---------------------------------------------------------------------------
// Static row content (22 content rows, indices 0–21 → rows 1–22 on screen)
// ---------------------------------------------------------------------------

/**
 * Build the 22 content rows for the index page.
 *
 * @returns {import('../renderer.js').Cell[][]}
 */
function buildIndexRows() {
  const rows = [];

  // Row 1 — blank
  rows.push(blankRow());

  // Row 2 — title in yellow
  rows.push(makeRow("  GHOST TELETEXT", "yellow"));

  // Row 3 — subtitle in white
  rows.push(makeRow("  Public information service", "white"));

  // Row 4 — blank
  rows.push(blankRow());

  // Row 5 — page 101 heading in cyan
  rows.push(makeRow("  101  WEATHER", "cyan"));

  // Row 6 — page 101 description in white
  rows.push(makeRow("       Today's forecast & verdict", "white"));

  // Row 7 — blank
  rows.push(blankRow());

  // Row 8 — page 201 heading in cyan
  rows.push(makeRow("  201  TRANSIT CROWDING", "cyan"));

  // Row 9 — page 201 description in white
  rows.push(makeRow("       Crowding by hour", "white"));

  // Row 10 — blank
  rows.push(blankRow());

  // Row 11 — page 301 heading in cyan
  rows.push(makeRow("  301  QUIET NOW", "cyan"));

  // Row 12 — page 301 description in white
  rows.push(makeRow("       Least crowded places", "white"));

  // Row 13 — blank
  rows.push(blankRow());

  // Row 14 — page 401 heading in cyan
  rows.push(makeRow("  401  ANNOUNCEMENTS", "cyan"));

  // Row 15 — page 401 description in white
  rows.push(makeRow("       Today's scheduled events", "white"));

  // Row 16 — blank
  rows.push(blankRow());

  // Row 17 — page 666 heading in red (the ghost page)
  rows.push(makeRow("  666  GHOST PAGE", "red"));

  // Row 18 — page 666 description in yellow
  rows.push(makeRow("       Unreliable data today", "yellow"));

  // Rows 19–21 — blank
  rows.push(blankRow());
  rows.push(blankRow());
  rows.push(blankRow());

  // Row 22 — source info (static; no fetch time)
  rows.push(makeRow("  GHOST TELETEXT  static", "white"));

  // Sanity: should be exactly 22 rows
  return rows;
}

// Pre-build rows at module load time — static content, never stale.
const INDEX_ROWS = buildIndexRows();

// ---------------------------------------------------------------------------
// load()
// ---------------------------------------------------------------------------

/**
 * Returns the pre-built index page.
 *
 * @returns {Promise<{
 *   subpages: import('../renderer.js').Cell[][][],
 *   verdict:  { missing: boolean, stale: boolean, values: [] },
 *   sourceInfo: { name: string, fetchedAt: number }
 * }>}
 */
export async function load() {
  return {
    subpages: [INDEX_ROWS],
    verdict: { missing: true, stale: false, values: [] },
    sourceInfo: { name: "Static", fetchedAt: Date.now() },
  };
}
