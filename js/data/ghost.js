/**
 * ghost.js — Ghost page scanner
 *
 * Exports `scanGhosts(): GhostCell[]`.
 *
 * Iterates every registered page module (skipping page 666 itself), reads the
 * latest CacheEntry and the last stored VerdictInput, and classifies each page
 * as one of:
 *
 *   "empty"        — no cache entry has ever been written
 *   "stale"        — entry exists but is older than module.maxAge
 *   "out-of-range" — a DataPoint value is outside its [min, max] bounds
 *
 * Returns a flat array of GhostCell objects sorted by pageNum asc, then field asc.
 *
 * Requirements: 5
 */

import { getAll }  from '../router.js';
import { cache }   from './cache.js';
import { isStale } from './staleness.js';

/**
 * @typedef {{
 *   pageNum:   number,
 *   pageTitle: string,
 *   field:     string,
 *   issue:     "empty"|"stale"|"out-of-range",
 *   lastSeen:  number|null
 * }} GhostCell
 */

/**
 * Scan every registered page for unreliable data cells.
 *
 * @returns {GhostCell[]}
 */
export function scanGhosts() {
  /** @type {GhostCell[]} */
  const ghosts = [];

  const pages = getAll(); // [pageNum, PageModule][]

  for (const [pageNum, module] of pages) {
    // Skip the ghost page itself
    if (pageNum === 666) continue;

    const pageId = "p" + pageNum;
    const entry  = cache.get(pageId);

    // ── 1. Not visited — skip entirely ─────────────────────────────────────
    // A page with no cache entry simply hasn't been loaded yet.
    // Only visited pages (with a cache entry) can be "ghost" candidates.
    if (!entry) {
      continue;
    }

    // ── 2. Stale ────────────────────────────────────────────────────────────
    if (isStale(entry, module.maxAge)) {
      ghosts.push({
        pageNum,
        pageTitle: module.title,
        field:     "data",
        issue:     "stale",
        lastSeen:  typeof entry.fetchedAt === "number" ? entry.fetchedAt : null,
      });
      continue;
    }

    // ── 3. Out-of-range DataPoints ──────────────────────────────────────────
    const verdictInput = cache.getLastVerdictInput(pageId);

    if (verdictInput && Array.isArray(verdictInput.values)) {
      for (const dp of verdictInput.values) {
        // [Claude Code 12-02] a ghost is a physically impossible value: use validMin/validMax when the page
        // gives them (20 mm of rain is real weather, not bad data); fall back to min/max otherwise.
        const lo = typeof dp.validMin === "number" ? dp.validMin : dp.min;
        const hi = typeof dp.validMax === "number" ? dp.validMax : dp.max;
        if (typeof dp.value === "number" &&
            typeof lo === "number" &&
            typeof hi === "number" &&
            (dp.value < lo || dp.value > hi)) {
          ghosts.push({
            pageNum,
            pageTitle: module.title,
            field:     dp.label,
            issue:     "out-of-range",
            lastSeen:  typeof entry.fetchedAt === "number" ? entry.fetchedAt : null,
          });
        }
      }
    }
  }

  // Sort by pageNum asc, then field asc
  ghosts.sort((a, b) => {
    if (a.pageNum !== b.pageNum) return a.pageNum - b.pageNum;
    return a.field < b.field ? -1 : a.field > b.field ? 1 : 0;
  });

  return ghosts;
}
