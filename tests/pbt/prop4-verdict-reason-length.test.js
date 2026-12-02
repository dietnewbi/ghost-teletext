/**
 * Property 4: Verdict reason length never exceeds 40 characters
 *
 * Validates: Requirements 4
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { computeVerdict } from '../../js/verdict.js';

const dataPointArb = fc.record({
  label: fc.string({ maxLength: 100 }),
  value: fc.float({ noNaN: true }),
  min: fc.float({ noNaN: true }),
  max: fc.float({ noNaN: true }),
});

test('Property 4: reason length never exceeds 40', () => {
  fc.assert(fc.property(
    fc.record({
      values: fc.array(dataPointArb),
      missing: fc.boolean(),
      stale: fc.boolean(),
    }),
    (input) => {
      const result = computeVerdict(input);
      assert.ok(result.reason.length <= 40, `reason too long: "${result.reason}" (${result.reason.length})`);
    }
  ), { numRuns: 200 });
});
