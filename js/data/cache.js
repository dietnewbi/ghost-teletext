/**
 * cache.js — in-memory Map backed by sessionStorage
 *
 * CacheEntry shape:
 * {
 *   pageId:    string,   // e.g. "p101"
 *   data:      unknown,  // raw API/JSON payload
 *   fetchedAt: number,   // Date.now() ms
 *   source:    string    // human-readable source name shown in row 22
 * }
 *
 * sessionStorage key prefix: "ghost-teletext:"
 */

const STORAGE_PREFIX = 'ghost-teletext:';

/** @type {Map<string, import('./cache.js').CacheEntry>} */
const memoryCache = new Map();

/**
 * Retrieve a CacheEntry by pageId.
 * Memory cache is checked first; falls back to sessionStorage.
 *
 * @param {string} pageId
 * @returns {{ pageId: string, data: unknown, fetchedAt: number, source: string } | null}
 */
function get(pageId) {
  if (memoryCache.has(pageId)) {
    return memoryCache.get(pageId);
  }

  // Try sessionStorage fallback (survives page refresh within the same tab)
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + pageId);
    if (raw !== null) {
      const entry = JSON.parse(raw);
      // Warm the memory cache so subsequent reads skip sessionStorage
      memoryCache.set(pageId, entry);
      return entry;
    }
  } catch (_err) {
    // sessionStorage unavailable (e.g. private browsing quota) — silent fallback
  }

  return null;
}

/**
 * Store a CacheEntry for pageId.
 * Sets fetchedAt to Date.now() and writes to both memory and sessionStorage.
 *
 * @param {string} pageId
 * @param {unknown} data     - raw API/JSON payload
 * @param {string} source    - human-readable source name
 * @returns {{ pageId: string, data: unknown, fetchedAt: number, source: string }}
 */
function set(pageId, data, source) {
  const entry = {
    pageId,
    data,
    fetchedAt: Date.now(),
    source,
  };

  memoryCache.set(pageId, entry);

  try {
    sessionStorage.setItem(STORAGE_PREFIX + pageId, JSON.stringify(entry));
  } catch (_err) {
    // Quota exceeded or storage unavailable — memory cache is still populated
  }

  return entry;
}

/**
 * Clear all cached entries from both memory and sessionStorage.
 */
function clear() {
  memoryCache.clear();

  try {
    const keysToRemove = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => sessionStorage.removeItem(key));
  } catch (_err) {
    // sessionStorage unavailable — nothing to clear there
  }
}

// ---------------------------------------------------------------------------
// Last VerdictInput store
// Keeps the most-recent VerdictInput (with DataPoints) for each pageId so
// that ghost.js can inspect value ranges without re-fetching.
// ---------------------------------------------------------------------------

/** @type {Map<string, { values: Array<{ label: string, value: number, min: number, max: number }>, missing: boolean, stale: boolean }>} */
const _verdictInputs = new Map();

/**
 * Store the last VerdictInput produced by a page's load() call.
 *
 * @param {string} pageId          e.g. "p101"
 * @param {{ values: Array<{ label: string, value: number, min: number, max: number }>, missing: boolean, stale: boolean }} verdictInput
 */
function setLastVerdictInput(pageId, verdictInput) {
  _verdictInputs.set(pageId, verdictInput);
}

/**
 * Retrieve the last VerdictInput stored for a page, or null if never set.
 *
 * @param {string} pageId
 * @returns {{ values: Array<{ label: string, value: number, min: number, max: number }>, missing: boolean, stale: boolean } | null}
 */
function getLastVerdictInput(pageId) {
  return _verdictInputs.get(pageId) ?? null;
}

export const cache = { get, set, clear, setLastVerdictInput, getLastVerdictInput };
