/**
 * Property 5: Ghost scan includes every stale cache entry
 * Property 6: Ghost scan includes every out-of-range DataPoint
 *
 * Validates: Requirements 5
 * [Claude Code 12-02] written after Kiro ran out of credits (tasks 12.2 · 12.3).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';

if (typeof globalThis.sessionStorage === 'undefined') {
  globalThis.sessionStorage = {
    _store: {},
    getItem(k) { return this._store[k] ?? null; },
    setItem(k, v) { this._store[k] = String(v); },
    removeItem(k) { delete this._store[k]; },
    get length() { return Object.keys(this._store).length; },
    key(i) { return Object.keys(this._store)[i] ?? null; },
  };
}

const { registry } = await import('../../js/router.js');
const { cache } = await import('../../js/data/cache.js');
const { scanGhosts } = await import('../../js/data/ghost.js');

const PAGES = [701, 702, 703, 704, 705];
for (const n of PAGES) registry.register(n, { title: `TEST ${n}`, maxAge: 60, fastext: [100, 100, 100, 100], load: async () => ({ subpages: [[]] }) });

test('Property 5: every stale entry is reported, none omitted', () => {
  fc.assert(fc.property(
    fc.subarray(PAGES, { minLength: 1 }),
    (stalePages) => {
      cache.clear();
      for (const n of PAGES) {
        cache.set(`p${n}`, { v: 1 }, 'test');
        if (stalePages.includes(n)) cache.get(`p${n}`).fetchedAt = Date.now() - 61_000;   // older than maxAge 60 s
      }
      const staleNums = new Set(scanGhosts().filter((g) => g.issue === 'stale').map((g) => g.pageNum));
      for (const n of stalePages) assert.ok(staleNums.has(n), `stale page ${n} missing from ghost scan`);
      for (const n of PAGES) if (!stalePages.includes(n)) assert.ok(!staleNums.has(n), `fresh page ${n} reported stale`);
    },
  ), { numRuns: 100 });
});

test('Property 6: every DataPoint outside its range is reported, none omitted', () => {
  const point = fc.record({
    label: fc.string({ minLength: 1, maxLength: 8 }),
    value: fc.integer({ min: -1000, max: 1000 }),
    min: fc.constant(0),
    max: fc.constant(100),
  });
  fc.assert(fc.property(
    fc.array(point, { minLength: 1, maxLength: 6 }),
    (points) => {
      cache.clear();
      const labelled = points.map((p, i) => ({ ...p, label: `${p.label}#${i}` }));
      cache.set('p701', { v: 1 }, 'test');
      cache.setLastVerdictInput('p701', { values: labelled, missing: false, stale: false });
      const reported = new Set(scanGhosts().filter((g) => g.pageNum === 701 && g.issue === 'out-of-range').map((g) => g.field));
      for (const p of labelled) assert.strictEqual(reported.has(p.label), p.value < p.min || p.value > p.max, `${p.label}=${p.value}`);
    },
  ), { numRuns: 100 });
});

test('Property 6b: validMin/validMax override the comfort band (20 mm of rain is weather, not a ghost)', () => {
  cache.clear();
  cache.set('p702', { v: 1 }, 'test');
  cache.setLastVerdictInput('p702', { values: [{ label: 'RAIN', value: 20.4, min: 0, max: 5, validMin: 0, validMax: 300 }], missing: false, stale: false });
  assert.strictEqual(scanGhosts().filter((g) => g.pageNum === 702).length, 0);
  cache.setLastVerdictInput('p702', { values: [{ label: 'RAIN', value: 999, min: 0, max: 5, validMin: 0, validMax: 300 }], missing: false, stale: false });
  assert.strictEqual(scanGhosts().filter((g) => g.pageNum === 702 && g.issue === 'out-of-range').length, 1);
});
