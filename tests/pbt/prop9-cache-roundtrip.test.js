/**
 * Property 9: Cache round-trip preserves source and fetchedAt
 *
 * Validates: Requirements 3, 4
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { cache } from '../../js/data/cache.js';

// Stub sessionStorage for Node environment
if (typeof globalThis.sessionStorage === 'undefined') {
  globalThis.sessionStorage = {
    _store: {},
    getItem(k) { return this._store[k] ?? null; },
    setItem(k, v) { this._store[k] = v; },
    removeItem(k) { delete this._store[k]; },
    get length() { return Object.keys(this._store).length; },
    key(i) { return Object.keys(this._store)[i] ?? null; },
  };
}

test('Property 9: cache round-trip preserves source and fetchedAt', () => {
  fc.assert(fc.property(
    fc.string({ minLength: 1 }),
    fc.string({ minLength: 1 }),
    (pageId, source) => {
      cache.set(pageId, { dummy: true }, source);
      const entry = cache.get(pageId);
      assert.strictEqual(entry.source, source);
      assert.ok(typeof entry.fetchedAt === 'number');
    }
  ), { numRuns: 100 });
});
