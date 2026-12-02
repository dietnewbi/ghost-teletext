/**
 * p666.js — Ghost Page (page 666)
 *
 * Displays every registered data cell that is empty, stale, or out of its
 * normal range. Calls scanGhosts() on each load — never cached (maxAge: 0).
 *
 * Row format for each GhostCell (40 chars total):
 *   P{pageNum} {pageTitle}  {field}  {issue}  {HH:MM}
 *   e.g. "P101 WEATHER        rain_mm   STALE    14:23"
 *
 * Colour by issue:
 *   stale       → yellow
 *   empty       → white
 *   out-of-range → red
 *
 * When no ghosts exist: centred "NO GHOSTS TODAY" in green.
 *
 * Row 0 header cells 0–2 ("666") are rendered with blink: true (enforced in
 * router.js via the page-number blink hook described below).
 *
 * Row 22 shows the scan timestamp: "  SCANNED HH:MM:SS"
 *
 * Requirements: 5
 */

import { padRow }     from '../renderer.js';
import { scanGhosts } from '../data/ghost.js';

// ---------------------------------------------------------------------------
// Module exports (PageModule interface)
// ---------------------------------------------------------------------------

export const title   = "GHOST PAGE";
export const fastext = /** @type {[number,number,number,number]} */ ([100, 101, 201, 301]);
export const maxAge  = 0; // always re-scan; never use a cached result

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */
/** @typedef {Cell[]} Row */

/**
 * Build a 40-cell Row from a plain string with a uniform colour.
 *
 * @param {string} text
 * @param {Colour} [fg="white"]
 * @param {Colour} [bg="black"]
 * @returns {Cell[]}
 */
function textRow(text, fg = "white", bg = "black") {
  const cells = [...text].map((char) => ({ char, fg, bg }));
  return padRow(cells);
}

/** Returns a blank padded 40-cell row. */
function blankRow() {
  return padRow([]);
}

/**
 * Map a GhostCell issue to a foreground colour.
 *
 * @param {"empty"|"stale"|"out-of-range"} issue
 * @returns {Colour}
 */
function issueColour(issue) {
  switch (issue) {
    case "stale":        return "yellow";
    case "out-of-range": return "red";
    case "empty":
    default:             return "white";
  }
}

/**
 * Format a ms timestamp as HH:MM, or "--:--" if null.
 *
 * @param {number|null} ms
 * @returns {string}
 */
function formatTime(ms) {
  if (ms === null || ms === undefined) return "--:--";
  const d  = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Format a ms timestamp as HH:MM:SS for the scan row.
 *
 * @param {number} ms
 * @returns {string}
 */
function formatTimestamp(ms) {
  const d  = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

// ---------------------------------------------------------------------------
// Row builder for one GhostCell
// ---------------------------------------------------------------------------
// Column layout (40 chars):
//   0      : "P"
//   1–3    : pageNum  (3 chars, e.g. "101")
//   4      : " "
//   5–16   : pageTitle (up to 12 chars, padded)
//   17–26  : field     (up to 10 chars, padded)
//   27–37  : issue     (up to 11 chars, padded)
//   38–39  : ... (wait — that's only 2 chars for time, not enough for HH:MM)
//
// Re-fit to exactly 40:
//   "P"(1) + pageNum(3) + " "(1) + pageTitle(12) + " "(1) + field(10) + " "(1) + issue(8) + " "(1) + time(5) = 43 — too wide.
//
// Use a compact layout: enforce 40 chars with tight truncation / padding:
//   col 0     : "P"
//   col 1–3   : pageNum  3 chars
//   col 4     : " "
//   col 5–14  : pageTitle 10 chars (truncated/padded)
//   col 15–24 : field    10 chars (truncated/padded)
//   col 25–32 : issue     8 chars (truncated/padded, right-padded)
//   col 33    : " "
//   col 34–38 : time      5 chars (HH:MM)
//   col 39    : " "
//
// Total: 1+3+1+10+10+8+1+5+1 = 40 ✓

// [Claude Code 12-02] columns were glued ("WEATHER TOrain today") — one space between every column:
//   page 3 · title 9 · field 11 · issue 5 · time 5 = 3+1+9+1+11+1+5+1+5 = 37, padded to 40
const ISSUE_SHORT = { "empty": "EMPTY", "stale": "STALE", "out-of-range": "RANGE" };
const col = (s, n) => String(s ?? "").toUpperCase().slice(0, n).padEnd(n, " ");
export const GHOST_HEADER = `${col("PG", 3)} ${col("TITLE", 9)} ${col("FIELD", 11)} ${col("ISSUE", 5)} TIME`.padEnd(40, " ");

/** One 40-char ghost line. **Pure.** */
export function ghostLine(ghost) {
  const time = formatTime(ghost.lastSeen);
  return `${String(ghost.pageNum).padStart(3, " ")} ${col(ghost.pageTitle, 9)} ${col(ghost.field, 11)} ${col(ISSUE_SHORT[ghost.issue] ?? ghost.issue, 5)} ${time.slice(0, 5)}`.padEnd(40, " ").slice(0, 40);
}

/**
 * Build one content row for a GhostCell.
 *
 * @param {{ pageNum: number, pageTitle: string, field: string, issue: "empty"|"stale"|"out-of-range", lastSeen: number|null }} ghost
 * @returns {Cell[]}
 */
function ghostRow(ghost) {
  const fg = issueColour(ghost.issue);

  return textRow(ghostLine(ghost), fg, "black");
}

// ---------------------------------------------------------------------------
// Content builder
// ---------------------------------------------------------------------------

/**
 * Build the 22 content rows for page 666 from the ghost scan results.
 *
 * @param {Array<{ pageNum: number, pageTitle: string, field: string, issue: "empty"|"stale"|"out-of-range", lastSeen: number|null }>} ghosts
 * @param {number} scannedAt  — ms timestamp of when the scan ran
 * @returns {Cell[][]}
 */
function buildRows(ghosts, scannedAt) {
  /** @type {Cell[][]} */
  const rows = [];

  // Row 1 — column header in cyan
  rows.push(textRow(GHOST_HEADER, "cyan"));

  // Row 2 — blank
  rows.push(blankRow());

  if (ghosts.length === 0) {
    // Rows 3–12 — blank
    for (let i = 0; i < 9; i++) rows.push(blankRow());

    // Row 12 — centred "NO GHOSTS TODAY" in green (position 12 on screen = index 11)
    const noGhosts = "         NO GHOSTS TODAY         ";
    rows.push(textRow(noGhosts.slice(0, 40).padEnd(40, " "), "green"));

    // Fill remaining rows up to row 21 (index 20) with blank
    while (rows.length < 21) rows.push(blankRow());
  } else {
    // Rows 3+ — one row per ghost entry (up to 19 entries fit in rows 3–21)
    const displayGhosts = ghosts.slice(0, 19);
    for (const ghost of displayGhosts) {
      rows.push(ghostRow(ghost));
    }

    // Fill remaining rows with blank up to index 20 (row 21)
    while (rows.length < 21) rows.push(blankRow());
  }

  // Row 22 (index 21) — scan timestamp in white
  const scanLabel = `  SCANNED ${formatTimestamp(scannedAt)}`;
  rows.push(textRow(scanLabel, "white"));

  // Ensure exactly 22 rows
  while (rows.length < 22) rows.push(blankRow());
  return rows.slice(0, 22);
}

// ---------------------------------------------------------------------------
// load()
// ---------------------------------------------------------------------------

/**
 * Scan all registered pages for ghost cells and build the page content.
 *
 * @returns {Promise<{
 *   subpages:   Cell[][][],
 *   verdict:    { missing: boolean, stale: boolean, values: [] },
 *   sourceInfo: { name: string, fetchedAt: number }
 * }>}
 */
export async function load() {
  const scannedAt  = Date.now();
  const ghosts     = scanGhosts();
  const rows       = buildRows(ghosts, scannedAt);

  const sourceInfo = {
    name:      "Ghost scanner",
    fetchedAt: scannedAt,
  };

  return {
    subpages: [rows],
    // Page 666 has no verdict line; return a neutral, non-missing input
    // so the router does not substitute an UNKNOWN line.
    verdict: { missing: false, stale: false, values: [] },
    sourceInfo,
  };
}
