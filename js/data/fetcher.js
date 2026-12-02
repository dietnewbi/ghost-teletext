/**
 * fetcher.js — fetch wrapper (network → cache → sample fallback)
 *
 * fetchData(pageId, url, maxAge) resolution order:
 *   1. Live network fetch via fetch(url)
 *      → on success: store in cache, return result
 *   2. Cache fallback (if network fails and cache is present and not stale)
 *      → return cached result marked stale=false
 *   3. Static sample JSON at data/sample-p{num}.json
 *      → fetchedAt:"static" is permanently fresh; source is prefixed "SAMPLE DATA — "
 *
 * Returns:
 * {
 *   data:      unknown,          // parsed payload
 *   source:    string,           // human-readable source name
 *   fetchedAt: number | "static",
 *   missing:   boolean,          // true when no usable data found
 *   stale:     boolean           // true when data is older than maxAge
 * }
 *
 * On malformed sample JSON: returns { missing: true }
 */

import { cache } from './cache.js';
import { isStale } from './staleness.js';

/**
 * Extract the numeric page number from a pageId string (e.g. "p101" → "101").
 * @param {string} pageId
 * @returns {string}
 */
function pageNum(pageId) {
  return pageId.replace(/^p/, '');
}

/**
 * Attempt to load the static sample JSON for a given pageId.
 * @param {string} pageId  e.g. "p101"
 * @returns {Promise<{ data: unknown, source: string, fetchedAt: "static", missing: false } | { missing: true }>}
 */
async function loadSample(pageId) {
  const path = `data/sample-p${pageNum(pageId)}.json`;
  try {
    const response = await fetch(path);
    if (!response.ok) {
      return { missing: true };
    }
    let json;
    try {
      json = await response.json();
    } catch (_parseErr) {
      return { missing: true };
    }

    const originalSource = (json.source && typeof json.source === 'string')
      ? json.source
      : 'unknown source';

    return {
      data: json,
      source: `SAMPLE DATA — ${originalSource}`,
      fetchedAt: 'static',
      missing: false,
    };
  } catch (_networkErr) {
    return { missing: true };
  }
}

/**
 * Fetch data for a page with network → cache → sample fallback.
 *
 * @param {string} pageId   e.g. "p101"
 * @param {string} url      live API URL to attempt first
 * @param {number} maxAge   maximum cache age in seconds
 * @returns {Promise<{
 *   data?:      unknown,
 *   source?:    string,
 *   fetchedAt?: number | "static",
 *   missing:    boolean,
 *   stale:      boolean
 * }>}
 */
export async function fetchData(pageId, url, maxAge) {
  // ── 1. Try live network fetch ──────────────────────────────────────────────
  try {
    // [Claude Code 12-02] pages without a live feed pass url=null — skip the network instead of requesting "/null" (404)
    if (!url) throw new Error('no live url');
    const response = await fetch(url);
    if (response.ok) {
      let data;
      try {
        data = await response.json();
      } catch (_parseErr) {
        // JSON parse failed — fall through to cache/sample
      }

      if (data !== undefined) {
        // Determine source from response header or a field in the payload
        const sourceHeader = response.headers.get('X-Data-Source');
        const source = sourceHeader || (data?.source && typeof data.source === 'string'
          ? data.source
          : url);

        const entry = cache.set(pageId, data, source);
        return {
          data: entry.data,
          source: entry.source,
          fetchedAt: entry.fetchedAt,
          missing: false,
          stale: false,
        };
      }
    }
    // Non-200 or JSON parse failure — fall through
  } catch (_networkErr) {
    // Network error — fall through to cache
  }

  // ── 2. Cache fallback ──────────────────────────────────────────────────────
  const cached = cache.get(pageId);
  if (cached !== null) {
    const stale = isStale(cached, maxAge);
    if (!stale) {
      return {
        data: cached.data,
        source: cached.source,
        fetchedAt: cached.fetchedAt,
        missing: false,
        stale: false,
      };
    }
    // Cache is stale — record it and fall through to sample
    // (we'll return stale cache only if sample also fails)
  }

  // ── 3. Static sample JSON fallback ────────────────────────────────────────
  const sample = await loadSample(pageId);
  if (!sample.missing) {
    return {
      data: sample.data,
      source: sample.source,
      fetchedAt: sample.fetchedAt,
      missing: false,
      stale: false,
    };
  }

  // ── 4. Stale cache as last resort (before total failure) ──────────────────
  if (cached !== null) {
    return {
      data: cached.data,
      source: cached.source,
      fetchedAt: cached.fetchedAt,
      missing: false,
      stale: true,
    };
  }

  // ── 5. Nothing available ──────────────────────────────────────────────────
  return { missing: true, stale: false };
}
