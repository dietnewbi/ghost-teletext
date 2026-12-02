/**
 * p101.js — Weather Today (live Open-Meteo)
 *
 * Fetches hourly temperature and precipitation from Open-Meteo for London.
 * Derives high, low, current-hour temperature, and total rain; computes
 * a GO / CAREFUL / AVOID verdict; renders a 22-row teletext content block.
 *
 * Requirements: 3, 4
 */

import { padRow } from '../renderer.js';
import { computeVerdict } from '../verdict.js';
import { fetchData } from '../data/fetcher.js';
import { cache } from '../data/cache.js';

// ---------------------------------------------------------------------------
// Module exports (PageModule interface)
// ---------------------------------------------------------------------------

export const title = "WEATHER TODAY";
export const fastext = [100, 201, 301, 401];
export const maxAge = 1800; // 30 minutes

/** Open-Meteo endpoint (London, hourly temp + precipitation, today only) */
const OPEN_METEO_URL =
  "https://api.open-meteo.com/v1/forecast" +
  "?latitude=51.5&longitude=-0.1" +
  "&hourly=temperature_2m,precipitation" +
  "&forecast_days=1" +
  "&timezone=auto";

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
function textRow(text, fg = "white", bg = "black") {
  const cells = [...text].map((char) => ({ char, fg, bg }));
  return padRow(cells);
}

/** Returns a blank padded row. */
function blankRow() {
  return padRow([]);
}

/**
 * Format a number to one decimal place, right-padded to a given width.
 * @param {number} n
 * @param {number} [width]
 * @returns {string}
 */
function fmt1(n, width = 0) {
  const s = n.toFixed(1);
  return width > 0 ? s.padStart(width) : s;
}

/**
 * Format HH:MM:SS from a ms timestamp.
 * @param {number} ms
 * @returns {string}
 */
function hhmmss(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/**
 * Build a simple ASCII bar proportional to value.
 * Bar uses block character for filled cells, space for empty.
 *
 * @param {number} value  temperature in °C (expected range -5…35)
 * @param {number} barWidth  total bar width in characters
 * @returns {string}
 */
function tempBar(value, barWidth = 16) {
  // Map -5…35 → 0…barWidth
  const min = -5;
  const max = 35;
  const clamped = Math.max(min, Math.min(max, value));
  const filled = Math.round(((clamped - min) / (max - min)) * barWidth);
  return "\u2588".repeat(filled).padEnd(barWidth, " ");
}

/**
 * Choose bar colour based on temperature.
 * @param {number} temp
 * @returns {import('../renderer.js').Colour}
 */
function barColour(temp) {
  if (temp <= 5)  return "cyan";
  if (temp <= 15) return "green";
  if (temp <= 25) return "yellow";
  return "red";
}

// ---------------------------------------------------------------------------
// Data-unavailable rows
// ---------------------------------------------------------------------------

/**
 * Build 22 "DATA UNAVAILABLE" content rows used when no data can be loaded.
 * @returns {import('../renderer.js').Cell[][]}
 */
function unavailableRows() {
  const rows = [];
  rows.push(textRow("  DATA UNAVAILABLE", "red"));
  rows.push(blankRow());
  rows.push(textRow("  Could not reach Open-Meteo.", "white"));
  rows.push(textRow("  Check your connection.", "white"));
  while (rows.length < 22) rows.push(blankRow());
  return rows;
}

// ---------------------------------------------------------------------------
// Main content builder
// ---------------------------------------------------------------------------

/**
 * Build 22 content rows from an Open-Meteo hourly response payload.
 *
 * @param {{
 *   hourly: {
 *     temperature_2m: number[],
 *     precipitation: number[]
 *   }
 * }} data
 * @param {string} sourceLabel   e.g. "Open-Meteo"
 * @param {number} fetchedAt     ms timestamp
 * @returns {import('../renderer.js').Cell[][]}
 */
function buildRows(data, sourceLabel, fetchedAt) {
  const temps = data.hourly.temperature_2m;
  const precip = data.hourly.precipitation;

  // Derive statistics
  const tempMax   = Math.max(...temps);
  const tempMin   = Math.min(...temps);
  const nowHour   = new Date().getHours();
  const tempNow   = temps[nowHour] ?? temps[0];
  const rainTotal = precip.reduce((acc, v) => acc + v, 0);

  const rows = [];

  // Row 1 — location heading in cyan
  rows.push(textRow("  WEATHER  London", "cyan"));

  // Row 2 — blank
  rows.push(blankRow());

  // Row 3 — current conditions
  rows.push(textRow(
    `  NOW: ${fmt1(tempNow, 5)}C  / RAIN: ${fmt1(rainTotal, 5)}mm`,
    "white",
  ));

  // Row 4 — blank
  rows.push(blankRow());

  // Row 5 — today's high / low
  rows.push(textRow(
    `  HIGH: ${fmt1(tempMax, 5)}C   LOW: ${fmt1(tempMin, 5)}C`,
    "yellow",
  ));

  // Row 6 — blank
  rows.push(blankRow());

  // Row 7 — total rain today
  rows.push(textRow(
    `  TOTAL RAIN TODAY: ${fmt1(rainTotal, 5)}mm`,
    "cyan",
  ));

  // Row 8 — chart header
  rows.push(textRow("  HR  TEMP C  |0--------+-------1|", "white"));

  // Rows 9–18 — hourly temperature bars (10 rows, one per 2-hour slot)
  // Show hours 0, 2, 4, … 18 — 10 entries, fitting neatly into 10 rows.
  const displayHours = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]; // 10 entries exactly
  for (const h of displayHours) {
    const temp  = temps[h] ?? 0;
    const bar   = tempBar(temp);
    const label = `  ${String(h).padStart(2, "0")}  ${fmt1(temp, 5)}C  `;
    // Build the row cell by cell so the bar can have its own colour
    const labelCells = [...label].map((c) => ({ char: c, fg: "white", bg: "black" }));
    const barCells   = [...bar].map((c) => ({ char: c, fg: barColour(temp), bg: "black" }));
    const combined   = [...labelCells, ...barCells];
    rows.push(padRow(combined));
  }

  // Row 19 — blank  (rows 9..18 are 10 hourly rows, so we're at index 18 now = row 19)
  rows.push(blankRow());

  // Row 20 — verdict placeholder (filled by caller using the VerdictResult)
  // We push a blank here and overwrite it after computing the verdict.
  rows.push(blankRow()); // index 19 → row 20

  // Row 21 — blank
  rows.push(blankRow()); // index 20 → row 21

  // Row 22 — source info
  const timeStr = typeof fetchedAt === "number" ? hhmmss(fetchedAt) : "STATIC";
  rows.push(textRow(`  ${sourceLabel}  ${timeStr}`, "green")); // index 21 → row 22

  // rows has 22 entries (indices 0–21)
  return rows;
}

// ---------------------------------------------------------------------------
// load()
// ---------------------------------------------------------------------------

/**
 * Fetch weather data, build content rows, compute verdict.
 *
 * @returns {Promise<{
 *   subpages: import('../renderer.js').Cell[][][],
 *   verdict:  import('../verdict.js').VerdictResult,
 *   sourceInfo: { name: string, fetchedAt: number|string, url?: string }
 * }>}
 */
export async function load() {
  const result = await fetchData("p101", OPEN_METEO_URL, maxAge);

  // ── Handle missing / failed data ──────────────────────────────────────────
  if (result.missing) {
    const verdictInput = { values: [], missing: true, stale: false };
    const verdict = computeVerdict(verdictInput);
    cache.setLastVerdictInput("p101", verdictInput);

    const rows = unavailableRows();
    // Inject verdict text into row 20 (index 19)
    rows[19] = textRow(`  ${verdict.level}  ${verdict.reason}`, verdict.colour);

    return {
      subpages: [rows],
      verdict,
      sourceInfo: { name: "Open-Meteo", fetchedAt: Date.now() },
    };
  }

  // ── Validate payload shape ─────────────────────────────────────────────────
  const data = result.data;
  const hasShape =
    data &&
    typeof data === "object" &&
    data.hourly &&
    Array.isArray(data.hourly.temperature_2m) &&
    Array.isArray(data.hourly.precipitation) &&
    data.hourly.temperature_2m.length >= 24 &&
    data.hourly.precipitation.length >= 24;

  if (!hasShape) {
    const verdictInput = { values: [], missing: true, stale: false };
    const verdict = computeVerdict(verdictInput);
    cache.setLastVerdictInput("p101", verdictInput);

    const rows = unavailableRows();
    rows[19] = textRow(`  ${verdict.level}  ${verdict.reason}`, verdict.colour);

    return {
      subpages: [rows],
      verdict,
      sourceInfo: {
        name: result.source || "Open-Meteo",
        fetchedAt: typeof result.fetchedAt === "number" ? result.fetchedAt : Date.now(),
      },
    };
  }

  // ── Derive DataPoints for verdict ──────────────────────────────────────────
  const temps  = data.hourly.temperature_2m;
  const precip = data.hourly.precipitation;

  const nowHour   = new Date().getHours();
  const tempNow   = temps[nowHour] ?? temps[0];
  const rainTotal = precip.reduce((acc, v) => acc + v, 0);

  const verdictInput = {
    values: [
      // [Claude Code 12-02] min/max = comfort band (drives CAREFUL/AVOID); validMin/validMax = physically
      // possible values (drives the ghost page). Labels read as the verdict reason, so they are human words.
      { label: `RAIN ${rainTotal.toFixed(1)}MM TODAY`, value: rainTotal, min: 0,  max: 5,  validMin: 0,   validMax: 300 },
      { label: `TEMP ${Math.round(tempNow)}C NOW`,      value: tempNow,   min: -5, max: 35, validMin: -40, validMax: 50  },
    ],
    missing: false,
    stale:   result.stale,
  };

  const verdict = computeVerdict(verdictInput);
  cache.setLastVerdictInput("p101", verdictInput);

  // ── Build rows ─────────────────────────────────────────────────────────────
  const sourceLabel = result.source || "Open-Meteo";
  const fetchedAt   = typeof result.fetchedAt === "number"
    ? result.fetchedAt
    : Date.now();

  const rows = buildRows(data, sourceLabel, fetchedAt);

  // Inject verdict into row 20 (index 19)
  rows[19] = textRow(`  ${verdict.level}  ${verdict.reason}`, verdict.colour);

  return {
    subpages: [rows],
    verdict,
    sourceInfo: {
      name: sourceLabel,
      fetchedAt: result.fetchedAt,
      url: OPEN_METEO_URL,
    },
  };
}
