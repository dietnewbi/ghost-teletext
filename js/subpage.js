/**
 * subpage.js — Ghost Teletext sub-page rotation timer
 *
 * When a page has more content than fits in 22 rows it is split into
 * sub-pages. This module cycles through them every 8 seconds and also
 * exposes `splitSubpages` so callers can build the sub-page array in the
 * first place.
 *
 * Public API
 * ----------
 * startRotation(subpages, renderFn)
 *   Begins cycling `subpages` by calling `renderFn(subpage)` every 8 s.
 *   Renders the first sub-page immediately. If a rotation is already
 *   running it is stopped first.
 *
 * stopRotation()
 *   Cancels any active rotation. Safe to call when nothing is running.
 *
 * splitSubpages(rows, maxRows = 22)
 *   Splits a flat Row[] into chunks of at most `maxRows` rows such that
 *   the concatenation of all chunks equals the original array.
 */

/** @typedef {"black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"} Colour */
/** @typedef {{ char: string, fg: Colour, bg: Colour, blink?: boolean }} Cell */
/** @typedef {Cell[]} Row */

/** How long each sub-page is displayed (milliseconds). */
const ROTATION_INTERVAL_MS = 8000;

/** Active interval handle, or null when no rotation is running. */
let _timerId = null;

// ---------------------------------------------------------------------------
// splitSubpages
// ---------------------------------------------------------------------------

/**
 * Splits a flat array of rows into sub-pages of at most `maxRows` rows.
 *
 * The concatenation of all returned chunks equals the original `rows`
 * array — no row is omitted and no row is duplicated (Property 8).
 *
 * @param {Row[]} rows      Content rows to partition.
 * @param {number} [maxRows=22]  Maximum rows per sub-page.
 * @returns {Row[][]}  Array of sub-page row arrays.
 */
export function splitSubpages(rows, maxRows = 22) {
  if (maxRows < 1) {
    throw new RangeError(`splitSubpages: maxRows must be ≥ 1, got ${maxRows}`);
  }

  const result = [];
  for (let i = 0; i < rows.length; i += maxRows) {
    result.push(rows.slice(i, i + maxRows));
  }

  // Always return at least one (possibly empty) sub-page so callers can
  // safely dereference result[0].
  if (result.length === 0) {
    result.push([]);
  }

  return result;
}

// ---------------------------------------------------------------------------
// startRotation / stopRotation
// ---------------------------------------------------------------------------

/**
 * Starts rotating through `subpages`, calling `renderFn` with each sub-page
 * on an 8-second interval. The first sub-page is rendered immediately.
 *
 * Starting a new rotation automatically stops any existing one.
 *
 * @param {Row[][]} subpages  One or more 22-row content blocks (rows 1–22).
 * @param {(rows: Row[]) => void} renderFn  Called with the active sub-page's rows.
 */
export function startRotation(subpages, renderFn) {
  // Cancel any running rotation first.
  stopRotation();

  if (!subpages || subpages.length === 0) return;

  // Single sub-page: render it once; no interval needed.
  if (subpages.length === 1) {
    renderFn(subpages[0]);
    return;
  }

  let index = 0;

  // Render the first sub-page immediately (no initial delay).
  renderFn(subpages[index]);

  _timerId = setInterval(() => {
    index = (index + 1) % subpages.length;
    renderFn(subpages[index]);
  }, ROTATION_INTERVAL_MS);
}

/**
 * Stops the active sub-page rotation. Safe to call even if nothing is running.
 */
export function stopRotation() {
  if (_timerId !== null) {
    clearInterval(_timerId);
    _timerId = null;
  }
}

export { ROTATION_INTERVAL_MS };
