// Task 5.2 — unit tests for isStale. [Claude Code 12-02] written after Kiro ran out of credits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStale } from '../js/data/staleness.js';

test('isStale — older than maxAge is stale', () => {
  assert.strictEqual(isStale({ fetchedAt: Date.now() - 301_000 }, 300), true);
});
test('isStale — fresh entry is not stale', () => {
  assert.strictEqual(isStale({ fetchedAt: Date.now() - 10_000 }, 300), false);
});
test('isStale — "static" sample data is never stale', () => {
  assert.strictEqual(isStale({ fetchedAt: 'static' }, 1), false);
});
