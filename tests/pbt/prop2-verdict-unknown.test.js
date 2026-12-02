/**
 * Property 2: Verdict is UNKNOWN whenever data is missing or stale
 *
 * Validates: Requirements 4
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { computeVerdict } from '../../js/verdict.js';

const dataPointArb = fc.record({
  label: fc.string(),
  value: fc.float({ noNaN: true }),
  min: fc.float({ noNaN: true }),
  max: fc.float({ noNaN: true }),
});

test('Property 2: UNKNOWN when missing or stale', () => {
  fc.assert(fc.property(
    fc.record({
      values: fc.array(dataPointArb),
      missing: fc.boolean(),
      stale: fc.boolean(),
    }).filter(i => i.missing || i.stale),
    (input) => {
      const result = computeVerdict(input);
      assert.strictEqual(result.level, 'UNKNOWN');
      assert.strictEqual(result.colour, 'white');
    }
  ), { numRuns: 100 });
});
