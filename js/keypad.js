/**
 * keypad.js — Ghost Teletext keyboard and on-screen digit input
 *
 * Accumulates up to three digits from physical keyboard keydown events or
 * on-screen keypad button presses, shows the buffer in header cells 0–2,
 * and calls the provided navigate function when the third digit is entered.
 *
 * Usage (from main.js):
 *   import { initKeypad } from './keypad.js';
 *   initKeypad((n) => router.navigate(n));
 */

// ---------------------------------------------------------------------------
// Buffer state
// ---------------------------------------------------------------------------

/** @type {string[]} Up to 3 accumulated digit characters. */
let buffer = [];

/** @type {((n: number) => void) | null} Registered navigate callback. */
let navigateFn = null;

// ---------------------------------------------------------------------------
// Header display
// ---------------------------------------------------------------------------

/**
 * Writes the current buffer state into the first three cells of header row 0.
 * Shows the typed digit in the matching cell and an underscore placeholder for
 * unfilled positions (e.g. one digit typed → "1__", two typed → "10_").
 */
function updateHeaderDisplay() {
  // Row 0 is the first .row element; cells are .cell spans within it.
  const rows = document.querySelectorAll("#screen .row");
  const headerRow = rows[0];
  if (!headerRow) return;

  const cells = headerRow.querySelectorAll(".cell");
  for (let i = 0; i < 3; i++) {
    if (cells[i]) {
      cells[i].textContent = buffer[i] !== undefined ? buffer[i] : "_";
    }
  }
}

/**
 * Resets the first three header cells to their blank (space) state.
 */
function clearHeaderDisplay() {
  const rows = document.querySelectorAll("#screen .row");
  const headerRow = rows[0];
  if (!headerRow) return;

  const cells = headerRow.querySelectorAll(".cell");
  for (let i = 0; i < 3; i++) {
    if (cells[i]) {
      cells[i].textContent = " ";
    }
  }
}

// ---------------------------------------------------------------------------
// Digit handling
// ---------------------------------------------------------------------------

/**
 * Processes a single digit character. Appends it to the buffer, updates the
 * header display, and navigates when the buffer reaches 3 digits.
 *
 * @param {string} digit  A single character in the range "0"–"9".
 */
function handleDigit(digit) {
  if (buffer.length >= 3) return; // should not happen, but guard anyway

  buffer.push(digit);
  updateHeaderDisplay();

  if (buffer.length === 3) {
    const pageNum = parseInt(buffer.join(""), 10);
    buffer = [];
    clearHeaderDisplay();
    if (typeof navigateFn === "function") {
      navigateFn(pageNum);
    }
  }
}

/**
 * Resets the digit buffer and clears the header display.
 */
function clearBuffer() {
  buffer = [];
  clearHeaderDisplay();
}

// ---------------------------------------------------------------------------
// Physical keyboard listener
// ---------------------------------------------------------------------------

/**
 * Global keydown handler — forwards digit keys to handleDigit.
 *
 * @param {KeyboardEvent} event
 */
function onKeyDown(event) {
  // Ignore events originating from input/textarea elements (let them type normally)
  const tag = /** @type {HTMLElement} */ (event.target).tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  const key = event.key;
  if (key >= "0" && key <= "9") {
    event.preventDefault();
    handleDigit(key);
  }
}

// ---------------------------------------------------------------------------
// On-screen keypad
// ---------------------------------------------------------------------------

/**
 * Dispatches a synthetic keydown event identical to what the physical keyboard
 * would fire for the given digit key. This keeps both paths through the same
 * handleDigit() logic via the keyboard event handler.
 *
 * @param {string} key  "0"–"9"
 */
function dispatchDigitEvent(key) {
  document.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    }),
  );
}

/**
 * Builds and returns the on-screen keypad element. Layout:
 *
 *   7  8  9
 *   4  5  6
 *   1  2  3
 *      0
 *      CLR
 *
 * @returns {HTMLDivElement}
 */
function buildKeypadElement() {
  const wrap = document.createElement("div");
  wrap.id = "keypad";
  wrap.setAttribute("aria-label", "On-screen keypad");
  wrap.setAttribute("role", "group");

  // Digit layout rows (classic telephone / teletext keypad)
  const layout = [
    ["7", "8", "9"],
    ["4", "5", "6"],
    ["1", "2", "3"],
    ["0"],
  ];

  for (const row of layout) {
    const rowEl = document.createElement("div");
    rowEl.className = "keypad-row";
    for (const digit of row) {
      const btn = document.createElement("button");
      btn.className = "keypad-btn keypad-digit";
      btn.textContent = digit;
      btn.setAttribute("aria-label", `Digit ${digit}`);
      btn.setAttribute("type", "button");
      btn.addEventListener("click", () => dispatchDigitEvent(digit));
      // Touch-friendly: prevent double-fire on touch devices
      btn.addEventListener("touchend", (e) => {
        e.preventDefault();
        dispatchDigitEvent(digit);
      });
      rowEl.appendChild(btn);
    }
    wrap.appendChild(rowEl);
  }

  // Clear button row
  const clearRow = document.createElement("div");
  clearRow.className = "keypad-row";
  const clearBtn = document.createElement("button");
  clearBtn.className = "keypad-btn keypad-clear";
  clearBtn.textContent = "CLR";
  clearBtn.setAttribute("aria-label", "Clear digit buffer");
  clearBtn.setAttribute("type", "button");
  clearBtn.addEventListener("click", clearBuffer);
  clearBtn.addEventListener("touchend", (e) => {
    e.preventDefault();
    clearBuffer();
  });
  clearRow.appendChild(clearBtn);
  wrap.appendChild(clearRow);

  return wrap;
}

/**
 * Injects the on-screen keypad into the document body (after #screen).
 * If a keypad element already exists it is replaced, allowing re-initialisation.
 */
function mountKeypad() {
  const existing = document.getElementById("keypad");
  const keypadEl = buildKeypadElement();

  if (existing) {
    existing.replaceWith(keypadEl);
  } else {
    document.body.appendChild(keypadEl);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialises the keypad subsystem.
 *
 * - Registers a global `keydown` listener for physical keyboard input.
 * - Injects (or replaces) the on-screen keypad into the DOM.
 * - Accepts the navigate callback to avoid a direct import of `router.js`
 *   and the circular-dependency risk that would create.
 *
 * Safe to call multiple times; subsequent calls replace the previous listener
 * and on-screen keypad rather than stacking them.
 *
 * @param {(pageNum: number) => void} navigateCallback
 *   Called with a 0–999 integer when the user completes a 3-digit entry.
 */
export function initKeypad(navigateCallback) {
  navigateFn = navigateCallback;

  // Remove any previously registered listener before adding a new one,
  // so calling initKeypad twice does not double-fire events.
  document.removeEventListener("keydown", onKeyDown);
  document.addEventListener("keydown", onKeyDown);

  // Reset state
  buffer = [];

  // Inject on-screen keypad
  mountKeypad();
}

// ---------------------------------------------------------------------------
// Named exports for testability
// ---------------------------------------------------------------------------

export { clearBuffer, handleDigit, updateHeaderDisplay };
