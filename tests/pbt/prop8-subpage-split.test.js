/**
 * Property 8: Sub-page partitioning is a lossless cover of the original content
 *
 * Validates: Requirements 3
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { splitSubpages } from '../../js/subpage.js';

test('Property 8: splitSubpages is lossless', () => {
  fc.assert(fc.property(
    fc.array(fc.string(), { maxLength: 100 }),
    fc.integer({ min: 1, max: 50 }),
    (rows, maxRows) => {
      const chunks = splitSubpages(rows, maxRows);
      const rejoined = chunks.flat();
      assert.deepStrictEqual(rejoined, rows);
    }
  ), { numRuns: 100 });
});
