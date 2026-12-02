/**
 * router.js — Ghost Teletext page router and PageRegistry
 *
 * PageRegistry maps three-digit page numbers to PageModule objects.
 * router.navigate() resolves the module, calls module.load(), and passes
 * the result to the renderer.
 *
 * Public API
 * ----------
 * register(pageNum, module)   — called at startup by main.js
 * resolve(pageNum)            — returns the registered module or null
 * navigate(pageNum)           — loads and renders a page
 * getCurrentFastext()         — returns the active page's fastext array (read by fastext.js)
 *
 * Re-exported as:
 *   export { register, resolve, navigate, getCurrentFastext }
 *   export const registry = { register, resolve }
 */

import { render }          from './renderer.js';
import { startRotation, stopRotation } from './subpage.js';

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */
/** @typedef {Cell[]} Row */

/**
 * @typedef {{
 *   title:   string,
 *   fastext: [number, number, number, number],
 *   maxAge:  number,
 *   load():  Promise<PageResult>
 * }} PageModule
 */

/**
 * @typedef {{
 *   subpages:   Row[][],
 *   verdict:    import('./verdict.js').VerdictInput,
 *   sourceInfo: { name: string, fetchedAt: number|"static", url?: string }
 * }} PageResult
 */

// ---------------------------------------------------------------------------
// Helpers — cell / row builders
// ---------------------------------------------------------------------------

const COLS = 40;

/**
 * Build a single Cell.
 *
 * @param {string} char
 * @param {Colour} [fg="white"]
 * @param {Colour} [bg="black"]
 * @param {boolean} [blink=false]
 * @returns {Cell}
 */
function cell(char, fg = "white", bg = "black", blink = false) {
  return { char, fg, bg, ...(blink ? { blink: true } : {}) };
}

/**
 * Build a 40-cell Row from a string, padding / truncating as needed.
 * Optional `fg`, `bg` colour defaults apply to every character.
 *
 * @param {string}  text
 * @param {Colour}  [fg="white"]
 * @param {Colour}  [bg="black"]
 * @returns {Row}
 */
function rowFromText(text, fg = "white", bg = "black") {
  const padded = text.padEnd(COLS, " ").slice(0, COLS);
  return [...padded].map((ch) => cell(ch, fg, bg));
}

/**
 * Build a blank Row (40 spaces).
 * @returns {Row}
 */
function blankRow() {
  return rowFromText("");
}

// ---------------------------------------------------------------------------
// Row-0 header builder
// ---------------------------------------------------------------------------

/**
 * Builds row 0: `[pageNum left-padded 3][   title centred   ][HH:MM:SS right]`
 *
 * clock.js owns cells 32–39 and writes to them on its own interval, so we
 * leave those as spaces here — the clock will fill them in within 1 second.
 *
 * Layout (40 cols):
 *   0–2   : page number (3 chars, left-aligned, cyan on blue)
 *   3–31  : title centred in 29 chars (white on blue)
 *   32–39 : clock placeholder (cyan on blue) — owned by clock.js
 *
 * @param {number} pageNum
 * @param {string} title
 * @returns {Row}
 */
function buildHeaderRow(pageNum, title) {
  const numStr  = String(pageNum).padStart(3, " ");
  const clockPlaceholder = "        "; // 8 spaces — clock.js writes here

  // Centre the title in 29 characters (cols 3–31)
  const titleWidth = 29;
  const truncated  = title.slice(0, titleWidth);
  const totalPad   = titleWidth - truncated.length;
  const leftPad    = Math.floor(totalPad / 2);
  const rightPad   = totalPad - leftPad;
  const centredTitle =
    " ".repeat(leftPad) + truncated + " ".repeat(rightPad);

  const full = numStr + centredTitle + clockPlaceholder;

  const row = [...full].map((ch) => cell(ch, "cyan", "blue"));

  // Page 666 — blink the three page-number cells (cols 0–2) per Requirement 5.
  if (pageNum === 666) {
    for (let c = 0; c < 3; c++) {
      row[c] = cell(full[c], "cyan", "blue", true);
    }
  }

  return row;
}

// ---------------------------------------------------------------------------
// PageRegistry
// ---------------------------------------------------------------------------

/** @type {Map<number, PageModule>} */
const _registry = new Map();

/**
 * Register a PageModule for a three-digit page number.
 *
 * @param {number}     pageNum
 * @param {PageModule} module
 */
export function register(pageNum, module) {
  _registry.set(pageNum, module);
}

/**
 * Look up a registered PageModule by page number.
 *
 * @param {number} pageNum
 * @returns {PageModule | null}
 */
export function resolve(pageNum) {
  return _registry.get(pageNum) ?? null;
}

/**
 * Return all registered entries as an array of [pageNum, module] pairs.
 *
 * @returns {[number, PageModule][]}
 */
export function getAll() {
  return [..._registry.entries()];
}

/** Convenience object so callers can write `registry.register(…)`. */
export const registry = { register, resolve, getAll };

// ---------------------------------------------------------------------------
// Active-page state  (read by fastext.js via getCurrentFastext)
// ---------------------------------------------------------------------------

/** @type {[number,number,number,number]} */
let _currentFastext = [100, 100, 100, 100];

/**
 * Returns the fastext link array of the page that is currently on screen.
 * fastext.js calls this to know which page numbers to colour-highlight.
 *
 * @returns {[number, number, number, number]}
 */
export function getCurrentFastext() {
  return _currentFastext;
}

// ---------------------------------------------------------------------------
// PAGE NOT FOUND screen
// ---------------------------------------------------------------------------

/**
 * Builds a full 24-row PAGE NOT FOUND screen.
 *
 * Row 0  : header ("??? PAGE NOT FOUND")
 * Row 8  : centred "PAGE NOT FOUND" message
 * Row 10 : "Press 100 for index"
 * Row 23 : fastext placeholder (cyan → 100)
 *
 * @param {number} attemptedPage
 * @returns {Row[]}
 */
function buildNotFoundScreen(attemptedPage) {
  const rows = Array.from({ length: 24 }, blankRow);

  // Row 0 — header
  rows[0] = buildHeaderRow(attemptedPage, "PAGE NOT FOUND");

  // Row 8 — big message, centred
  rows[8]  = rowFromText("          PAGE NOT FOUND          ", "white", "black");

  // Row 10 — instruction
  rows[10] = rowFromText(" Page 100 for index               ", "yellow", "black");

  // Row 23 — fastext row: only the red button is used (→ 100)
  const fastextLine = " 100 INDEX                                ".slice(0, 40);
  rows[23] = rowFromText(fastextLine, "cyan", "black");
  // Colour "100 INDEX" label red
  for (let c = 1; c <= 9; c++) {
    rows[23][c] = cell(fastextLine[c], "red", "black");
  }

  return rows;
}

// ---------------------------------------------------------------------------
// navigate
// ---------------------------------------------------------------------------

/**
 * Navigate to `pageNum`:
 *   1. Resolve the module from the registry.
 *   2. If not found, render the PAGE NOT FOUND screen.
 *   3. Otherwise, call `module.load()` to get a `PageResult`.
 *   4. Build the full 24-row frame (row 0 header + content rows + fastext row).
 *   5. Call `renderer.render()`.  For multiple sub-pages, start rotation.
 *
 * @param {number} pageNum
 */
export async function navigate(pageNum) {
  stopRotation();

  const module = resolve(pageNum);

  if (!module) {
    _currentFastext = [100, 100, 100, 100];
    render(buildNotFoundScreen(pageNum));
    return;
  }

  // Store fastext for external callers (fastext.js)
  _currentFastext = module.fastext;

  // ── Load page data ────────────────────────────────────────────────────────
  let result;
  try {
    result = await module.load();
  } catch (err) {
    console.error(`router: module.load() failed for page ${pageNum}:`, err);
    // Render an error variant of the not-found screen
    _currentFastext = [100, 100, 100, 100];
    render(buildNotFoundScreen(pageNum));
    return;
  }

  const header    = buildHeaderRow(pageNum, module.title);
  const fastexRow = buildFastextRow(module.fastext);

  /**
   * Wraps one content sub-page (22 rows) into a full 24-row frame.
   *
   * @param {Row[]} contentRows  At most 22 rows (rows 1–22).
   * @returns {Row[]}
   */
  function wrapFrame(contentRows) {
    const frame = Array.from({ length: 24 }, blankRow);

    frame[0] = header;

    // Rows 1–22: content
    for (let i = 0; i < 22 && i < contentRows.length; i++) {
      frame[i + 1] = contentRows[i];
    }

    // Row 22: source info, unless the page already filled all 22 content rows itself
    // [Claude Code 12-02] restored — 201/301/401 still return sourceInfo and had lost their source row
    if (result.sourceInfo && contentRows.length < 22) frame[22] = buildSourceRow(result.sourceInfo);

    // Row 23: fastext
    frame[23] = fastexRow;

    return frame;
  }

  const subpages = result.subpages ?? [[]];

  if (subpages.length <= 1) {
    render(wrapFrame(subpages[0] ?? []));
  } else {
    // Multiple sub-pages: start rotation
    const frames = subpages.map(wrapFrame);
    startRotation(frames, render);
  }
}

// ---------------------------------------------------------------------------
// Fastext row builder
// ---------------------------------------------------------------------------

/** Fastext colour order: red, green, yellow, cyan */
const FASTEXT_COLOURS = /** @type {Colour[]} */ (["red", "green", "yellow", "cyan"]);

/**
 * Builds the fastext row (row 23) with four coloured labels showing
 * each linked page number.
 *
 * Layout (40 cols, 10 chars per slot):
 *   0–9   : red   link  (←)
 *   10–19 : green link
 *   20–29 : yellow link
 *   30–39 : cyan  link  (→)
 *
 * @param {[number, number, number, number]} fastext
 * @returns {Row}
 */
function buildFastextRow(fastext) {
  const row = [];
  for (let i = 0; i < 4; i++) {
    const label = String(fastext[i]).padStart(3, " ").padEnd(10, " ");
    for (const ch of label) {
      row.push(cell(ch, FASTEXT_COLOURS[i], "black"));
    }
  }
  return row;
}

// ---------------------------------------------------------------------------
// Source row builder (row 22) — used when a page did not fill row 22 itself.
// [Claude Code 12-02] says "SAMPLE" once and cuts the name on a word boundary.
// ---------------------------------------------------------------------------

/** "SAMPLE DATA — Sample data — transit crowding" → "transit crowding". **Pure.** */
export function sourceName(name) {
  return String(name ?? "").replace(/^(\s*sample data\s*[—-]\s*)+/i, "").trim();
}

/** Cut on a word boundary to at most n chars. **Pure.** */
export function cutWords(s, n) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n + 1);
  const k = cut.lastIndexOf(" ");
  return (k > 0 ? cut.slice(0, k) : s.slice(0, n)).trim();
}

/**
 * Builds row 22: static → "SAMPLE  transit crowding", live → "api.open-meteo.com  11:06".
 * @param {{ name: string, fetchedAt: number|"static" }} sourceInfo
 * @returns {Row}
 */
export function buildSourceRow(sourceInfo) {
  let label;
  if (sourceInfo.fetchedAt === "static" || /^sample data/i.test(String(sourceInfo.name ?? ""))) {
    label = `SAMPLE  ${cutWords(sourceName(sourceInfo.name), COLS - 8)}`;
  } else {
    const d = new Date(sourceInfo.fetchedAt);
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    let host = String(sourceInfo.name ?? "");
    try { host = new URL(host).host; } catch { /* not a URL */ }
    label = `${cutWords(host, COLS - 8)}  ${time}`;
  }
  return rowFromText(label.padEnd(COLS, " ").slice(0, COLS), "cyan", "black");
}

