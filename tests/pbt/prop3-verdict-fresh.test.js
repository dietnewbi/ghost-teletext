/**
 * Property 3: Verdict level and colour are consistent and non-UNKNOWN when data is present and fresh
 *
 * Validates: Requirements 4
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { computeVerdict } from '../../js/verdict.js';

const COLOUR_MAP = { GO: 'green', CAREFUL: 'yellow', AVOID: 'red' };

const dataPointArb = fc.record({
  label: fc.string({ minLength: 1 }),
  value: fc.float({ noNaN: true }),
  min: fc.constant(-1000),
  max: fc.constant(1000),
});

test('Property 3: level-colour consistent on fresh data', () => {
  fc.assert(fc.property(
    fc.array(dataPointArb, { minLength: 1 }),
    (values) => {
      const result = computeVerdict({ values, missing: false, stale: false });
      assert.ok(['GO','CAREFUL','AVOID'].includes(result.level));
      assert.strictEqual(result.colour, COLOUR_MAP[result.level]);
    }
  ), { numRuns: 100 });
});
