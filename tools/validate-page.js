#!/usr/bin/env node
/**
 * validate-page.js — run by the Kiro agent hook .kiro/hooks/validate-page.json on every save of
 * js/pages/p*.js or data/sample-p*.json.
 *
 * Fails (exit 1) when the saved file breaks the teletext steering rules (.kiro/steering/teletext.md):
 *   - a colour that is not one of the 8 teletext names (hex literal, rgb(), hsl())
 *   - a row string literal wider than 40 characters (in page modules)
 *
 * [Claude Code 12-02] Kiro wrote the hook definition; this script it calls was missing (tools/ was empty)
 * when Kiro ran out of credits, so Claude Code wrote it to the spec in tasks.md task 15.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const COLS = 40;

/** Colour checks — any hex literal, rgb()/rgba(), hsl()/hsla(). **Pure.** */
export function colourErrors(text) {
  const errors = [];
  let m;
  // not \b and no upper length: Property 10 found "#000000G" and "#000000000" slipping through
  const hex = /#[0-9a-fA-F]{3,}/g;
  while ((m = hex.exec(text)) !== null) errors.push(`Disallowed colour literal "${m[0]}" at char ${m.index}`);
  // no word boundary at all: Property 10 found "0rgb(0,0,0)" and "Argb(…)" slipping past \b — page files
  // never define functions with these names, so any "rgb(" / "hsl(" is treated as a CSS colour
  const fn = /(rgba?|hsla?)\s*\(/g;
  while ((m = fn.exec(text)) !== null) errors.push(`Disallowed colour function "${m[0]}" at char ${m.index}`);
  return errors;
}

/** Row-width checks — string literals passed to row builders that are wider than 40 chars. **Pure.** */
export function widthErrors(text) {
  const errors = [];
  const call = /\b(textRow|makeRow|rowFromText)\(\s*(["'`])((?:\\.|(?!\2).)*)\2/g;
  let m;
  while ((m = call.exec(text)) !== null) {
    const literal = m[3].replace(/\$\{[^}]*\}/g, '');   // template parts are runtime-padded by the page
    if (literal.length > COLS) errors.push(`Row literal is ${literal.length} chars (max ${COLS}) at char ${m.index}: "${literal.slice(0, 50)}"`);
  }
  return errors;
}

/** Whole-file check → { exitCode, message }. **Pure.** */
export function validatePageText(text, { isPage = true } = {}) {
  const errors = [...colourErrors(text), ...(isPage ? widthErrors(text) : [])];
  return errors.length ? { exitCode: 1, message: errors.join('; ') } : { exitCode: 0, message: '' };
}

if (process.argv[1] && fileURLToPath(import.meta.url).replace(/\\/g, '/').toLowerCase() === process.argv[1].replace(/\\/g, '/').toLowerCase()) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node tools/validate-page.js <file>'); process.exit(2); }
  const r = validatePageText(readFileSync(file, 'utf8'), { isPage: /\.js$/.test(file) });
  if (r.exitCode) { console.error(`validate-page: ${file}\n  ${r.message.split('; ').join('\n  ')}`); process.exit(1); }
  console.log(`validate-page: ${file} OK`);
}
