/**
 * clock.js — Ghost Teletext header clock
 *
 * Writes the current time as HH:MM:SS into the last 8 cells of row 0
 * (columns 32–39) every second. Reads and mutates the DOM cells
 * directly by calling the renderer's internal cell spans through the
 * exported `startClock` / `stopClock` interface.
 *
 * Usage:
 *   import { startClock, stopClock } from './clock.js';
 *   startClock(getRow0CellsFn, updateRow0CellsFn);
 *
 * The two callbacks decouple this module from the renderer:
 *   getRow0Cells()          → Cell[40] (current row 0 state)
 *   updateRow0Cells(cells)  → void     (mutates the row via renderer)
 */

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */

/** Column index where the clock string begins (40 − 8 = 32). */
const CLOCK_START = 32;

/** Number of clock characters (HH:MM:SS = 8). */
const CLOCK_LEN = 8;

/** Interval handle returned by setInterval. */
let _timerId = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns a zero-padded two-digit string for a number 0–99.
 *
 * @param {number} n
 * @returns {string}
 */
function pad2(n) {
  return String(n).padStart(2, "0");
}

/**
 * Formats a Date as "HH:MM:SS".
 *
 * @param {Date} date
 * @returns {string}
 */
function formatTime(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Starts the clock, writing `HH:MM:SS` into cells 32–39 of row 0 every
 * second. Calling `startClock` again while already running replaces the
 * callbacks and continues with the same interval.
 *
 * @param {() => Cell[]} getRow0Cells
 *   Returns the current 40-cell array for row 0 (called on every tick).
 * @param {(cells: Cell[]) => void} updateRow0Cells
 *   Receives the mutated row-0 array and applies it to the renderer.
 */
export function startClock(getRow0Cells, updateRow0Cells) {
  // Store callbacks so the interval closure can reach the latest versions.
  let _get = getRow0Cells;
  let _update = updateRow0Cells;

  function tick() {
    const timeStr = formatTime(new Date());
    const cells = _get().slice(); // defensive copy

    for (let i = 0; i < CLOCK_LEN; i++) {
      cells[CLOCK_START + i] = {
        char: timeStr[i],
        fg: "cyan",
        bg: "black",
      };
    }

    _update(cells);
  }

  // Fire immediately so the clock appears without a 1-second delay.
  tick();

  // Clear any existing timer before starting a new one.
  stopClock();
  _timerId = setInterval(tick, 1000);
}

/**
 * Stops the clock. Safe to call even if the clock is not running.
 */
export function stopClock() {
  if (_timerId !== null) {
    clearInterval(_timerId);
    _timerId = null;
  }
}

// ---------------------------------------------------------------------------
// Module-level convenience: allow import without manual init when the
// caller passes renderer-compatible callbacks via startClock().
// ---------------------------------------------------------------------------

export { formatTime, CLOCK_START, CLOCK_LEN };
