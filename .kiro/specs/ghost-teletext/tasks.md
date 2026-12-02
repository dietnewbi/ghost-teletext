# Implementation Plan: Ghost Teletext

## Overview

Build a zero-dependency static web app that emulates 1980s–90s teletext. The implementation proceeds in layers: HTML/CSS shell → core JS modules (renderer, keypad, router) → data layer (cache, fetcher, staleness) → verdict engine → page modules → ghost scanner and page 666 → Kiro hook validator → property-based tests wired alongside each layer.

## Tasks

- [x] 1. Create project skeleton — `index.html` and `css/teletext.css`
  - Create `index.html` with a `<div id="screen">` placeholder, `<link>` to `css/teletext.css`, and `<script type="module" src="js/main.js">`
  - Create `css/teletext.css` with the 40×24 monospace grid layout: `display:grid`, fixed `ch`-based cell sizing, attribute selectors `[data-fg="red"]` etc. for all 8 teletext colours (`black red green yellow blue magenta cyan white`), `.blink` keyframe animation, and viewport scaling via `clamp` so the grid fits 375 px phones through 1920 px desktops without breaking the 40×24 layout
  - _Requirements: 2_

- [x] 2. Implement `js/renderer.js` — DOM grid and render API
  - [x] 2.1 Build the 40×24 DOM grid and `render(rows)` / `flash(pageNum)` methods
    - On first call, generate `<div id="screen">` containing exactly 24 `<div class="row">` elements, each containing exactly 40 `<span class="cell">` elements
    - `render(rows)` mutates only `textContent`, `data-fg`, and `data-bg` on existing spans; never re-creates DOM nodes
    - Pad input shorter than 24 rows with blank rows; truncate rows wider than 40 cells (log a console warning)
    - Substitute `"white"` / `"black"` for any `fg`/`bg` value not in the 8-colour set
    - Export `padRow(cells)` as a named export (needed by PBT)
    - `flash(pageNum)` briefly inverts header row 0 colours then restores them
    - _Requirements: 2_

  - [x]* 2.2 Write property test for `padRow` — Property 1 _(Kiro; updated for fast-check v4 by Claude Code)_
    - **Property 1: Row padding preserves content and always produces exactly 40 cells**
    - Input: `fc.array(cellArb, { maxLength: 40 })` (arbitrary 0–40 cells)
    - Assert: output length === 40, original cells unchanged at their indices, appended cells are `{ char:" ", fg:"white", bg:"black" }`
    - `// Feature: ghost-teletext, Property 1: Row padding preserves content and always produces exactly 40 cells`
    - **Validates: Requirements 2**

  - [x]* 2.3 Write property test for renderer grid dimensions and colour validity — Property 7 _(Claude Code, after Kiro credits ran out 12-02)_
    - **Property 7: Renderer output has exactly 24 rows of exactly 40 cells, all using valid colours**
    - Input: arbitrary row arrays (any length, any cell count, random colour values including invalid ones)
    - Assert: normalised grid is always 24×40; every cell `fg` and `bg` is a member of the 8-colour set
    - `// Feature: ghost-teletext, Property 7: Renderer output has exactly 24 rows of exactly 40 cells, all using valid colours`
    - **Validates: Requirements 2**

- [x] 3. Implement `js/keypad.js` — keyboard and on-screen digit input
  - Listen for `keydown` with `key` in `"0"`–`"9"`; accumulate up to 3 digits in a typed buffer; show buffer in header cells 0–2
  - On third digit call `router.navigate(n)` and clear the buffer
  - Render an on-screen keypad (digits 0–9 + clear) that dispatches identical synthetic `keydown` events
  - _Requirements: 1_

- [x] 4. Implement `js/clock.js` and `js/subpage.js`
  - `clock.js`: `setInterval(1000)` writing `HH:MM:SS` into the last 8 cells of row 0 on every tick
  - `subpage.js`: exported `startRotation(subpages, renderFn)` and `stopRotation()`; cycles sub-pages with an 8-second `setInterval`; calling `stopRotation()` or starting a new rotation cancels any active timer
  - _Requirements: 2_

- [x] 5. Implement `js/data/staleness.js` and `js/data/cache.js`
  - `staleness.js`: export `MAX_AGE` map `{ p101: 1800, p201: 300, p301: 300, p401: 3600 }` and `isStale(entry, maxAge)` pure function
  - `cache.js`: in-memory `Map` backed by `sessionStorage`; export `cache.get(pageId)`, `cache.set(pageId, data, source)`, `cache.clear()`; `fetchedAt` is set to `Date.now()` on write; round-trip must preserve `source` and `fetchedAt`
  - _Requirements: 3_

  - [x]* 5.1 Write property test for cache round-trip — Property 9
    - **Property 9: Cache round-trip preserves source and fetchedAt**
    - Input: `fc.string()` for `source`, `fc.integer({ min: 0 })` for `fetchedAt`
    - Assert: `cache.set` then `cache.get` returns an entry with identical `source` and `fetchedAt`
    - `// Feature: ghost-teletext, Property 9: Cache round-trip preserves source and fetchedAt`
    - **Validates: Requirements 3**

  - [x]* 5.2 Write unit tests for `isStale` _(Claude Code, after Kiro credits ran out 12-02)_
    - Verify that an entry where `Date.now() - fetchedAt > maxAge * 1000` returns `true`
    - Verify a fresh entry returns `false`
    - _Requirements: 3_

- [x] 6. Implement `js/data/fetcher.js`
  - `fetchData(pageId, url, maxAge)`: attempt `fetch(url)`; on success store in cache; on failure (network error or non-200) fall back to cached data if present and not stale; if cache is also empty/stale load `data/sample-p{num}.json`
  - For sample JSON, treat `fetchedAt: "static"` as permanently fresh but mark `source` as `"SAMPLE DATA — …"`
  - Return `{ data, source, fetchedAt, missing: boolean, stale: boolean }`
  - Catch JSON parse errors; on malformed sample JSON return `{ missing: true }`
  - _Requirements: 3_

- [x] 7. Implement `js/verdict.js` — pure verdict engine
  - [x] 7.1 Implement `computeVerdict(input: VerdictInput): VerdictResult`
    - Decision tree per design: `missing || stale` → UNKNOWN (white); any out-of-range → CAREFUL (1) or AVOID (2+); all in range → GO (green)
    - Treat `null`/`undefined` values as `missing: true`
    - Colour mapping: `GO → "green"`, `CAREFUL → "yellow"`, `AVOID → "red"`, `UNKNOWN → "white"`
    - Reason string: truncate to 40 characters maximum
    - _Requirements: 4_

  - [x]* 7.2 Write property test for UNKNOWN on missing/stale — Property 2
    - **Property 2: Verdict is UNKNOWN whenever data is missing or stale**
    - Input: any `VerdictInput` where `missing === true` or `stale === true`
    - Assert: result is `{ level: "UNKNOWN", colour: "white" }`
    - `// Feature: ghost-teletext, Property 2: Verdict is UNKNOWN whenever data is missing or stale`
    - **Validates: Requirements 4**

  - [x]* 7.3 Write property test for level-colour consistency on fresh data — Property 3
    - **Property 3: Verdict level and colour are consistent and non-UNKNOWN when data is present and fresh**
    - Input: `VerdictInput` with `missing: false`, `stale: false`, `values` non-empty
    - Assert: level ∈ `{"GO","CAREFUL","AVOID"}` and colour matches the mapping
    - `// Feature: ghost-teletext, Property 3: Verdict level and colour are consistent and non-UNKNOWN when data is present and fresh`
    - **Validates: Requirements 4**

  - [x]* 7.4 Write property test for reason length — Property 4
    - **Property 4: Verdict reason length never exceeds 40 characters**
    - Input: any `VerdictInput` (all combinations of missing/stale, any DataPoint values)
    - Assert: `result.reason.length <= 40`
    - `// Feature: ghost-teletext, Property 4: Verdict reason length never exceeds 40 characters`
    - **Validates: Requirements 4**

- [x] 8. Checkpoint — core layer complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Create sample JSON files and implement `js/router.js` + `PageRegistry`
  - Create `data/sample-p201.json`, `data/sample-p301.json`, `data/sample-p401.json` following the sample JSON schema (`source`, `fetchedAt: "static"`, `rows`)
  - Implement `PageRegistry` inside `router.js`: `registry.register(pageNum, module)` and `registry.resolve(pageNum)`
  - Implement `router.navigate(pageNum)`: resolve module → call `module.load()` → pass `PageResult` to renderer; on unknown page render a `PAGE NOT FOUND` screen and fastext link to 100
  - _Requirements: 1, 3_

- [x] 10. Implement page modules `js/pages/p100.js` through `js/pages/p401.js`
  - [x] 10.1 Implement `p100.js` — Index page
    - Static 40×24 layout listing page numbers and titles; fastext links to 101, 201, 301, 401
    - `maxAge: Infinity` (never stale); `load()` returns pre-built row array, no verdict line (index page)
    - _Requirements: 1, 3_

  - [x] 10.2 Implement `p101.js` — Weather page (live Open-Meteo)
    - `load()` calls `fetcher.fetchData` with `GET https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&hourly=precipitation,temperature_2m&forecast_days=1`
    - Build rows showing today's high/low temp and precipitation; construct `VerdictInput` with DataPoints for `rain_mm` and `temperature_2m` with sensible `min`/`max` bounds
    - `maxAge: 1800`
    - _Requirements: 3, 4_

  - [x] 10.3 Implement `p201.js`, `p301.js`, `p401.js` — Sample-data pages
    - `p201.js`: transit crowding by hour from `sample-p201.json`; verdict based on crowding DataPoints
    - `p301.js`: quiet-now facilities from `sample-p301.json`; verdict based on occupancy DataPoints
    - `p401.js`: scheduled announcements from `sample-p401.json`; verdict based on count DataPoints
    - Each exports `title`, `fastext`, `maxAge`, and `async load()`
    - Each shows source name and fetch time in row 22
    - _Requirements: 3, 4_

- [x] 11. Implement sub-page split and wire `js/subpage.js` into renderer flow
  - [x] 11.1 Implement `splitSubpages(rows, maxRows = 22)` in `subpage.js`
    - Splits a flat `Row[]` into chunks of at most `maxRows` rows; concatenation of all chunks must equal the original array
    - _Requirements: 2_

  - [x]* 11.2 Write property test for sub-page partitioning — Property 8
    - **Property 8: Sub-page partitioning is a lossless cover of the original content**
    - Input: `fc.array(rowArb)` of arbitrary length
    - Assert: `splitSubpages(rows).flat()` deep-equals `rows` (no rows omitted, no rows duplicated)
    - `// Feature: ghost-teletext, Property 8: Sub-page partitioning is a lossless cover of the original content`
    - **Validates: Requirements 2**

- [x] 12. Implement `js/data/ghost.js` and `js/pages/p666.js`
  - [x] 12.1 Implement `scanGhosts(): GhostCell[]` in `ghost.js`
    - Iterate every registered page; read latest `CacheEntry` from cache
    - Classify as `"empty"` (no entry), `"stale"` (`isStale`), or `"out-of-range"` (DataPoint `value < min || value > max`)
    - Return flat sorted array of `GhostCell` objects (sorted by `pageNum` then `field`)
    - _Requirements: 5_

  - [x]* 12.2 Write property test for ghost scan — stale entries — Property 5 _(Claude Code, after Kiro credits ran out 12-02)_
    - **Property 5: Ghost scan includes every stale cache entry**
    - Input: a set of cache entries where at least one has `Date.now() - fetchedAt > maxAge * 1000`
    - Assert: `scanGhosts()` includes a `GhostCell` with `issue: "stale"` for every such entry and omits none
    - `// Feature: ghost-teletext, Property 5: Ghost scan includes every stale cache entry`
    - **Validates: Requirements 5**

  - [x]* 12.3 Write property test for ghost scan — out-of-range DataPoints — Property 6 _(Claude Code, after Kiro credits ran out 12-02)_
    - **Property 6: Ghost scan includes every out-of-range DataPoint**
    - Input: cached payload containing at least one `DataPoint` with `value < min || value > max`
    - Assert: `scanGhosts()` includes a `GhostCell` with `issue: "out-of-range"` for each such point
    - `// Feature: ghost-teletext, Property 6: Ghost scan includes every out-of-range DataPoint`
    - **Validates: Requirements 5**

  - [x] 12.4 Implement `p666.js` — Ghost page renderer
    - Register page 666; `load()` calls `scanGhosts()` and builds content rows in the format `P101 WEATHER    rain_mm   STALE   14:23`
    - Colour per issue: stale = yellow, empty = white, out-of-range = red
    - If `scanGhosts()` returns empty array, render centred `"NO GHOSTS TODAY"` row
    - Row 0 `"666"` text uses `blink: true`; no verdict line; row 22 shows last scan timestamp
    - _Requirements: 5_

- [x] 13. Implement `js/main.js` — application entry point
  - Import and initialise renderer, keypad, clock, router; register all page modules; call `router.navigate(100)` on load
  - Wire fastext button clicks and F1–F4 keypresses to `router.navigate` with the current page's fastext link array
  - _Requirements: 1, 2, 3_

- [x] 14. Checkpoint — full app wired and manual smoke check _(checked by Claude Code: npm test 33/33, all pages render)_
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Create Kiro hook validator
  - [x] 15.1 Implement `tools/validate-page.js` _(Claude Code, after Kiro credits ran out 12-02)_
    - Accept a file path argument; read file text; run two checks:
      1. Colour check: scan JS string literals / `fg`/`bg` values for hex literals (`#[0-9a-fA-F]+`), `rgb(`, `hsl(` — exit 1 with descriptive error if found
      2. Width check: scan row-literal arrays for string elements whose total character count exceeds 40 — exit 1 with descriptive error if found
    - Exit 0 if no violations
    - _Requirements: 6_

  - [x]* 15.2 Write property test for hook validator — Property 10 _(Kiro; updated for fast-check v4 by Claude Code)_
    - **Property 10: Hook validator rejects any file text containing disallowed colour values**
    - Input: file text strings generated by concatenating valid page content with an injected `fc.oneof(hexLiteralArb, rgbCallArb, hslCallArb)` at a random position
    - Assert: `validatePageText(text)` returns `{ exitCode: 1, message: string }` where `message` is non-empty and identifies the offending value
    - `// Feature: ghost-teletext, Property 10: Hook validator rejects any file text containing disallowed colour values`
    - **Validates: Requirements 6**

  - [x] 15.3 Create `.kiro/hooks/validate-page.json` _(Kiro)_
    - Write the hook JSON with `trigger: "PostFileSave"`, matcher `"js/pages/p.*\\.js|data/sample-p.*\\.json"`, and `command: "node tools/validate-page.js \"${file}\""`
    - _Requirements: 6_

- [x] 16. Final checkpoint — all tests pass and hook fires correctly _(checked by Claude Code: npm test 33/33, all pages render)_
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- PBT tasks use [fast-check](https://github.com/dubzzz/fast-check) installed as a dev dependency; run with `node --test` (minimum 100 iterations per property)
- Each property test file includes a tag comment: `// Feature: ghost-teletext, Property N: <text>`
- All page content must stay within 40 columns × 24 rows and use only the 8 teletext colours
- Sample JSON pages (`p201`, `p301`, `p401`) serve static data; row 22 shows `"SAMPLE DATA"` as the source
- The index page (100) has no verdict line; all other data pages (101–401) have one
- `tools/validate-page.js` is a plain Node script with no dependencies; it must run before the hook fires for the first time

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3", "4"] },
    { "id": 3, "tasks": ["5.1", "5.2"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7.1"] },
    { "id": 5, "tasks": ["7.1"] },
    { "id": 6, "tasks": ["7.2", "7.3", "7.4"] },
    { "id": 7, "tasks": ["8"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["10.1", "10.2", "10.3", "11.1"] },
    { "id": 10, "tasks": ["11.2"] },
    { "id": 11, "tasks": ["12.1"] },
    { "id": 12, "tasks": ["12.2", "12.3", "12.4"] },
    { "id": 13, "tasks": ["13"] },
    { "id": 14, "tasks": ["14"] },
    { "id": 15, "tasks": ["15.1"] },
    { "id": 16, "tasks": ["15.2", "15.3"] },
    { "id": 17, "tasks": ["16"] }
  ]
}
```
