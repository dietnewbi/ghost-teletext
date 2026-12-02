/**
 * main.js — Ghost Teletext application entry point
 *
 * Initialisation order:
 *   1. Build the renderer DOM grid (implicit on first render call).
 *   2. Register all page modules with the router.
 *   3. Wrap navigate() so fastext row 23 is refreshed after each navigation.
 *   4. Initialise keypad (digit input → navigate).
 *   5. Initialise fastext (F1–F4 → navigate, renders row 23 labels).
 *   6. Initialise clock (writes HH:MM:SS into row 0 cells 32–39 every second).
 *   7. Navigate to page 100 (home).
 *
 * Requirements: 1, 2, 3
 */

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

import { render, flash } from './renderer.js';

// ---------------------------------------------------------------------------
// Router — register all page modules
// ---------------------------------------------------------------------------

import { registry, navigate as _navigate, getCurrentFastext } from './router.js';

import * as p100 from './pages/p100.js';
import * as p101 from './pages/p101.js';
import * as p201 from './pages/p201.js';
import * as p301 from './pages/p301.js';
import * as p401 from './pages/p401.js';
import * as p666 from './pages/p666.js';

registry.register(100, p100);
registry.register(101, p101);
registry.register(201, p201);
registry.register(301, p301);
registry.register(401, p401);
registry.register(666, p666);

// ---------------------------------------------------------------------------
// Row-0 coordination buffer
//
// renderer.js has no read-back API, so we maintain a local copy of row 0's
// 40 cells.  clock.js reads and writes through these two callbacks; the
// router writes row 0 via render(), which we intercept to keep our buffer
// in sync via the DOM (see updateRow0Cells below).
// ---------------------------------------------------------------------------

/**
 * Returns the current content of row-0 DOM cells as a Cell array.
 * clock.js calls this on every tick to get a base to overlay HH:MM:SS onto.
 *
 * @returns {import('./renderer.js').Cell[]}
 */
function getRow0Cells() {
  const cells = [];
  const rows = document.querySelectorAll('#screen .row');
  const headerRow = rows[0];
  if (!headerRow) {
    // Grid not built yet — return 40 blank cells
    for (let i = 0; i < 40; i++) {
      cells.push({ char: ' ', fg: 'white', bg: 'black' });
    }
    return cells;
  }
  const spans = headerRow.querySelectorAll('.cell');
  for (let i = 0; i < 40; i++) {
    const span = spans[i];
    if (span) {
      cells.push({
        char: span.textContent || ' ',
        fg:   /** @type {any} */ (span.dataset.fg  || 'white'),
        bg:   /** @type {any} */ (span.dataset.bg  || 'black'),
      });
    } else {
      cells.push({ char: ' ', fg: 'white', bg: 'black' });
    }
  }
  return cells;
}

/**
 * Writes a 40-cell row-0 array directly into the DOM spans for row 0.
 * clock.js calls this after overlaying the time string onto getRow0Cells().
 * Writing only the 8 changed spans is sufficient; we update all 40 for
 * safety since the clock already takes a defensive copy before mutating.
 *
 * @param {import('./renderer.js').Cell[]} cells
 */
function updateRow0Cells(cells) {
  const rows = document.querySelectorAll('#screen .row');
  const headerRow = rows[0];
  if (!headerRow) return;

  const spans = headerRow.querySelectorAll('.cell');
  for (let i = 0; i < 40 && i < cells.length; i++) {
    const span = spans[i];
    if (!span) continue;
    const c = cells[i];
    span.textContent = (typeof c.char === 'string' && c.char.length > 0)
      ? c.char[0]
      : ' ';
    span.dataset.fg = c.fg || 'white';
    span.dataset.bg = c.bg || 'black';
    if (c.blink) {
      span.classList.add('blink');
    } else {
      span.classList.remove('blink');
    }
  }
}

// ---------------------------------------------------------------------------
// Wrapped navigate — flashes header and updates fastext row 23 after load
// ---------------------------------------------------------------------------

import { initFastext, updateFastext } from './fastext.js';

/**
 * Navigates to `pageNum`, flashes the header, then updates the fastext row.
 *
 * @param {number} pageNum
 */
async function navigate(pageNum) {
  flash(pageNum);
  await _navigate(pageNum);
  // After navigation the router has updated _currentFastext; read it back
  // and push it into row 23 via fastext.js.
  updateFastext(getCurrentFastext());
}

// ---------------------------------------------------------------------------
// Keypad
// ---------------------------------------------------------------------------

import { initKeypad } from './keypad.js';

initKeypad(navigate);

// ---------------------------------------------------------------------------
// Fastext  (F1–F4 key handler + row-23 label rendering)
// ---------------------------------------------------------------------------

initFastext(getCurrentFastext, navigate);

// ---------------------------------------------------------------------------
// Clock  (HH:MM:SS into row 0 cells 32–39)
// ---------------------------------------------------------------------------

import { startClock } from './clock.js';

startClock(getRow0Cells, updateRow0Cells);

// ---------------------------------------------------------------------------
// Initial page load
// ---------------------------------------------------------------------------

navigate(100);
