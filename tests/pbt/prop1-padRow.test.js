/**
 * Property 1: padRow always produces exactly 40 cells, preserves content
 *
 * Validates: Requirements 1, 3
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { padRow } from '../../js/renderer.js';

const COLOURS = ["black","red","green","yellow","blue","magenta","cyan","white"];
const cellArb = fc.record({
  char: fc.string({ minLength: 1, maxLength: 1 }),   // [Claude Code 12-02] fc.char() was removed in fast-check v4
  fg: fc.constantFrom(...COLOURS),
  bg: fc.constantFrom(...COLOURS),
});

test('Property 1: padRow produces exactly 40 cells', () => {
  fc.assert(fc.property(
    fc.array(cellArb, { maxLength: 40 }),
    (cells) => {
      const result = padRow(cells);
      assert.strictEqual(result.length, 40);
      for (let i = 0; i < cells.length; i++) {
        assert.deepStrictEqual(result[i], cells[i]);
      }
      for (let i = cells.length; i < 40; i++) {
        assert.strictEqual(result[i].char, ' ');
        assert.strictEqual(result[i].fg, 'white');
        assert.strictEqual(result[i].bg, 'black');
      }
    }
  ), { numRuns: 100 });
});
