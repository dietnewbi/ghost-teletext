/**
 * fastext.js — Ghost Teletext fastext row and function-key navigation
 *
 * Renders four coloured labels in row 23 that reflect the current page's
 * fastext link array [red, green, yellow, cyan].  Also listens for F1–F4
 * keydown events and calls navigateFn with the matching page number.
 *
 * Usage (from main.js):
 *   import { initFastext, updateFastext } from './fastext.js';
 *   initFastext(getCurrentFastext, navigate);
 *
 * After each navigate call the router calls updateFastext(links) so the
 * row-23 labels stay in sync with the new page.
 */

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

/** @type {(() => [number,number,number,number]) | null} */
let _getCurrentFastext = null;

/** @type {((pageNum: number) => void) | null} */
let _navigateFn = null;

/** Fastext colour order: red, green, yellow, cyan. */
const FASTEXT_COLOURS = /** @type {Colour[]} */ (["red", "green", "yellow", "cyan"]);

/** F-key → fastext index (0-based). */
const FKEY_MAP = {
  F1: 0,
  F2: 1,
  F3: 2,
  F4: 3,
};

// ---------------------------------------------------------------------------
// Row-23 DOM updater
// ---------------------------------------------------------------------------

/**
 * Writes four coloured page-number labels into row 23 of the screen.
 *
 * Layout — 10 characters per slot:
 *   cols  0– 9 : red    link (F1)
 *   cols 10–19 : green  link (F2)
 *   cols 20–29 : yellow link (F3)
 *   cols 30–39 : cyan   link (F4)
 *
 * Each slot is formatted as "  NNN      " (page number right-padded in
 * the 10-char slot, with a leading space).
 *
 * @param {[number, number, number, number]} links
 */
function renderRow23(links) {
  const rows = document.querySelectorAll("#screen .row");
  const row23 = rows[23];
  if (!row23) return;

  const cells = row23.querySelectorAll(".cell");
  if (cells.length < 40) return;

  for (let i = 0; i < 4; i++) {
    const colour = FASTEXT_COLOURS[i];
    // "  NNN  " padded to 10 chars
    const label = String(links[i]).padStart(3, " ").padEnd(10, " ");
    const offset = i * 10;
    for (let c = 0; c < 10; c++) {
      const span = cells[offset + c];
      span.textContent = label[c];
      span.dataset.fg = colour;
      span.dataset.bg = "black";
    }
  }
}

// ---------------------------------------------------------------------------
// F-key listener
// ---------------------------------------------------------------------------

/**
 * Global keydown handler for F1–F4 fastext navigation.
 *
 * @param {KeyboardEvent} event
 */
function onFKeyDown(event) {
  const idx = FKEY_MAP[event.key];
  if (idx === undefined) return;

  event.preventDefault();

  if (typeof _getCurrentFastext !== "function") return;
  const links = _getCurrentFastext();
  if (typeof _navigateFn === "function") {
    _navigateFn(links[idx]);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialises the fastext subsystem.
 *
 * - Registers the F1–F4 keydown listener (replacing any previous one).
 * - Stores the two callbacks for use on each key press and update.
 * - Renders row 23 immediately with the current page's fastext links.
 *
 * @param {() => [number, number, number, number]} getCurrentFastextFn
 *   Returns the active page's fastext link array.
 * @param {(pageNum: number) => void} navigateFn
 *   Called with a page number when an F-key is pressed.
 */
export function initFastext(getCurrentFastextFn, navigateFn) {
  _getCurrentFastext = getCurrentFastextFn;
  _navigateFn = navigateFn;

  // Replace any previously registered listener to avoid stacking.
  document.removeEventListener("keydown", onFKeyDown);
  document.addEventListener("keydown", onFKeyDown);
}

/**
 * Updates row 23 to reflect a new set of fastext links.
 * Called by main.js after each navigate() completes.
 *
 * @param {[number, number, number, number]} links
 */
export function updateFastext(links) {
  renderRow23(links);
}
