/**
 * Property 10: Hook validator rejects any file text containing disallowed colour values
 *
 * Validates: Requirements 6
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';

// [Claude Code 12-02] test the real hook script instead of a copy of its logic
import { validatePageText, widthErrors } from '../../tools/validate-page.js';

// [Claude Code 12-02] fc.hexaString() was removed in fast-check v4
const hexLiteralArb = fc.string({ unit: fc.constantFrom(...'0123456789abcdefABCDEF'), minLength: 6, maxLength: 6 }).map(h => `#${h}`);
const rgbCallArb = fc.tuple(
  fc.integer({min:0,max:255}), fc.integer({min:0,max:255}), fc.integer({min:0,max:255})
).map(([r,g,b]) => `rgb(${r},${g},${b})`);
const hslCallArb = fc.tuple(
  fc.integer({min:0,max:360}), fc.integer({min:0,max:100}), fc.integer({min:0,max:100})
).map(([h,s,l]) => `hsl(${h},${s}%,${l}%)`);

test('Property 10: validator rejects disallowed colour literals', () => {
  fc.assert(fc.property(
    fc.string({ maxLength: 50 }),
    fc.oneof(hexLiteralArb, rgbCallArb, hslCallArb),
    fc.string({ maxLength: 50 }),
    (prefix, colourLiteral, suffix) => {
      const text = prefix + colourLiteral + suffix;
      const result = validatePageText(text);
      assert.strictEqual(result.exitCode, 1);
      assert.ok(result.message.length > 0);
    }
  ), { numRuns: 100 });
});
