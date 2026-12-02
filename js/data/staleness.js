/**
 * staleness.js — per-page max-age constants and stale check
 *
 * MAX_AGE values are in seconds.
 * isStale() is a pure function with no side effects.
 */

/**
 * Maximum age (seconds) for each page's cached data.
 * @type {Object.<string, number>}
 */
export const MAX_AGE = {
  p101: 1800,  // Weather: 30 minutes
  p201: 300,   // Transit crowding: 5 minutes
  p301: 300,   // Quiet now: 5 minutes
  p401: 3600,  // Announcements: 1 hour
};

/**
 * Returns true when the cache entry is older than maxAge seconds.
 *
 * @param {{ fetchedAt: number | "static" }} entry  - CacheEntry with fetchedAt timestamp (ms) or "static"
 * @param {number} maxAge  - Maximum age in seconds
 * @returns {boolean}
 */
export function isStale(entry, maxAge) {
  // "static" sample data is permanently fresh — never stale
  if (entry.fetchedAt === 'static') {
    return false;
  }
  return (Date.now() - entry.fetchedAt) > maxAge * 1000;
}
