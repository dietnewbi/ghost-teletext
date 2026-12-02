/**
 * Property 7: Renderer output has exactly 24 rows of exactly 40 cells, all using valid colours
 *
 * Validates: Requirements 2
 * [Claude Code 12-02] written after Kiro ran out of credits (task 2.3) — tests renderer.normaliseGrid,
 * the pure grid that render() writes into the DOM.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { normaliseGrid } from '../../js/renderer.js';

const VALID = new Set(['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']);
const anyColour = fc.oneof(fc.constantFrom(...VALID), fc.string(), fc.constant(undefined), fc.constant('#ff0000'), fc.constant('rgb(1,2,3)'));
const cell = fc.record({ char: fc.oneof(fc.string(), fc.constant(undefined)), fg: anyColour, bg: anyColour, blink: fc.boolean() }, { requiredKeys: [] });

test('Property 7: any input → 24 × 40 grid with only the 8 teletext colours', () => {
  fc.assert(fc.property(
    fc.array(fc.array(cell, { maxLength: 60 }), { maxLength: 40 }),
    (rows) => {
      const g = normaliseGrid(rows);
      assert.strictEqual(g.length, 24);
      for (const row of g) {
        assert.strictEqual(row.length, 40);
        for (const c of row) {
          assert.ok(VALID.has(c.fg), `fg ${c.fg}`);
          assert.ok(VALID.has(c.bg), `bg ${c.bg}`);
          assert.strictEqual(c.char.length, 1);
        }
      }
    },
  ), { numRuns: 200 });
});
