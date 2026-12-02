/**
 * renderer.js — Ghost Teletext 40×24 DOM grid
 *
 * Owns a single <div id="screen"> containing exactly 24 <div class="row">
 * elements, each containing exactly 40 <span class="cell"> elements.
 *
 * The DOM is built once at startup; subsequent renders mutate cell
 * textContent, data-fg, and data-bg only — no DOM nodes are ever re-created.
 */

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */
/** @typedef {Cell[]} Row */

const VALID_COLOURS = new Set([
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
]);

const BLANK_CELL = Object.freeze({ char: " ", fg: "white", bg: "black" });

/** Number of rows in a teletext page. */
const ROWS = 24;
/** Number of columns in a teletext row. */
const COLS = 40;

// ---------------------------------------------------------------------------
// padRow — exported for property-based tests (Property 1)
// ---------------------------------------------------------------------------

/**
 * Pads or trims a Cell array to exactly 40 elements.
 *
 * - Input shorter than 40: append blank cells ({ char:" ", fg:"white", bg:"black" }).
 * - Input longer than 40:  truncate (caller should warn before calling).
 *
 * @param {Cell[]} cells
 * @returns {Cell[]}  always exactly 40 elements
 */
export function padRow(cells) {
  const len = cells.length;
  if (len === COLS) return cells.slice(); // defensive copy

  if (len > COLS) {
    return cells.slice(0, COLS);
  }

  // Pad with blank cells
  const result = cells.slice();
  while (result.length < COLS) {
    result.push({ ...BLANK_CELL });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Colour normalisation
// ---------------------------------------------------------------------------

/**
 * Returns the colour if valid, otherwise substitutes the given fallback.
 *
 * @param {unknown} colour
 * @param {"white"|"black"} fallback
 * @returns {Colour}
 */
function normaliseColour(colour, fallback) {
  return VALID_COLOURS.has(colour) ? /** @type {Colour} */ (colour) : fallback;
}

/**
 * [Claude Code 12-02] The grid render() writes, as pure data — exactly 24 rows × 40 cells, colours
 * forced into the 8 teletext names. Exported so Property 7 can test it without a DOM.
 *
 * @param {Row[]} rows
 * @returns {Cell[][]}
 */
export function normaliseGrid(rows) {
  const out = [];
  for (let r = 0; r < ROWS; r++) {
    out.push(padRow((Array.isArray(rows) && Array.isArray(rows[r]) ? rows[r] : [])).map((cell) => ({
      char: typeof cell?.char === "string" && cell.char.length > 0 ? cell.char[0] : " ",
      fg: normaliseColour(cell?.fg, "white"),
      bg: normaliseColour(cell?.bg, "black"),
      blink: Boolean(cell?.blink),
    })));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Renderer state
// ---------------------------------------------------------------------------

/** @type {HTMLDivElement|null} */
let screenEl = null;

/** @type {HTMLSpanElement[][]} — [row][col] flat reference cache */
let cellSpans = [];

// ---------------------------------------------------------------------------
// DOM construction
// ---------------------------------------------------------------------------

/**
 * Builds the 40×24 DOM grid inside <div id="screen">.
 * Called once at first render; subsequent calls are no-ops.
 */
function buildGrid() {
  if (screenEl !== null) return; // already built

  screenEl = /** @type {HTMLDivElement} */ (document.getElementById("screen"));
  if (!screenEl) {
    throw new Error("renderer: <div id='screen'> not found in document");
  }

  // Clear any pre-existing content (defensive)
  screenEl.innerHTML = "";
  cellSpans = [];

  for (let r = 0; r < ROWS; r++) {
    const rowEl = document.createElement("div");
    rowEl.className = "row";

    const rowCells = [];
    for (let c = 0; c < COLS; c++) {
      const span = document.createElement("span");
      span.className = "cell";
      span.textContent = " ";
      span.dataset.fg = "white";
      span.dataset.bg = "black";
      rowEl.appendChild(span);
      rowCells.push(span);
    }

    screenEl.appendChild(rowEl);
    cellSpans.push(rowCells);
  }
}

// ---------------------------------------------------------------------------
// render
// ---------------------------------------------------------------------------

/**
 * Mutates the existing DOM spans to reflect `rows`.
 *
 * - Fewer than 24 rows: remaining rows are filled with blank cells.
 * - Rows wider than 40 cells: truncated to 40 (console warning logged).
 * - Unknown colour values: substituted with "white" fg / "black" bg.
 *
 * @param {Row[]} rows  up to 24 rows, each up to 40 cells
 */
export function render(rows) {
  buildGrid();

  // Pad row-count to 24
  const normalised = rows.slice(0, ROWS);
  while (normalised.length < ROWS) {
    normalised.push([]);
  }

  for (let r = 0; r < ROWS; r++) {
    const rowCells = normalised[r];

    if (rowCells.length > COLS) {
      console.warn(
        `renderer.render: row ${r} has ${rowCells.length} cells (max ${COLS}); truncating.`,
      );
    }

    const paddedRow = padRow(rowCells);

    for (let c = 0; c < COLS; c++) {
      const cell = paddedRow[c];
      const span = cellSpans[r][c];

      span.textContent = typeof cell.char === "string" && cell.char.length > 0
        ? cell.char[0]
        : " ";

      span.dataset.fg = normaliseColour(cell.fg, "white");
      span.dataset.bg = normaliseColour(cell.bg, "black");

      if (cell.blink) {
        span.classList.add("blink");
      } else {
        span.classList.remove("blink");
      }
    }
  }
}

// ---------------------------------------------------------------------------
// flash
// ---------------------------------------------------------------------------

/** Duration of the flash inversion in milliseconds. */
const FLASH_MS = 200;

/**
 * Briefly inverts the colours of every cell in header row 0, then restores
 * them. Used to simulate the page-loading flicker when navigating.
 *
 * @param {number} _pageNum  (reserved — available for future header updates)
 */
export function flash(_pageNum) {
  buildGrid();

  const headerRow = cellSpans[0];
  if (!headerRow) return;

  // Snapshot current fg/bg values before inverting
  const snapshots = headerRow.map((span) => ({
    fg: span.dataset.fg,
    bg: span.dataset.bg,
  }));

  // Invert: swap fg ↔ bg on each header cell
  for (const span of headerRow) {
    const origFg = span.dataset.fg;
    const origBg = span.dataset.bg;
    span.dataset.fg = origBg;
    span.dataset.bg = origFg;
  }

  // Restore after FLASH_MS
  setTimeout(() => {
    for (let c = 0; c < headerRow.length; c++) {
      headerRow[c].dataset.fg = snapshots[c].fg;
      headerRow[c].dataset.bg = snapshots[c].bg;
    }
  }, FLASH_MS);
}

// ---------------------------------------------------------------------------
// Default export object (convenience access from non-module contexts)
// ---------------------------------------------------------------------------

const renderer = { render, flash };
export default renderer;
