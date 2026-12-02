# Build log — what Kiro built, and where Claude Code took over

Ghost Teletext was built in **Kiro** with spec-driven development. On **2 December 2026 at about 11:48 KST**
our Kiro credits ran out (free tier; the hackathon credit request window had already closed on 1 December),
two days before the deadline. To finish on time, the last fixes and tests were done with **Claude Code**.
We mark every one of those changes so judges can see exactly what each tool did.

- Last file Kiro wrote: `.kiro/specs/ghost-teletext/tasks.md` at 11:23:59 KST.
- First file Claude Code wrote: `js/data/fetcher.js` at 11:51:46 KST.
- In the code, every Claude Code change carries a `[Claude Code 12-02]` comment; in `tasks.md`, tasks finished by
  Claude Code are tagged *(Claude Code, after Kiro credits ran out 12-02)*.

## Built with Kiro

| Area | What |
|---|---|
| Spec | `.kiro/specs/ghost-teletext/requirements.md` (6 EARS requirements), `design.md` (architecture, data model, 10 correctness properties), `tasks.md` (16 tasks) |
| Steering | `.kiro/steering/teletext.md` — 40×24 grid, 8 teletext colours, header/fastext rows, UNKNOWN-never-guess |
| Hook | `.kiro/hooks/validate-page.json` — runs the page validator on every save of a page module or sample JSON |
| App | `index.html`, `css/`, every module in `js/` (renderer, router, keypad, clock, sub-pages, verdict engine, fetcher/cache/staleness, ghost scan, pages 100–666) |
| Tests | `js/verdict.test.js` (19 unit tests); property tests 1, 2, 3, 4, 8, 9, 10 in `tests/pbt/` |
| Fixes in Kiro's last session | page titles no longer repeat the page number; 201 crowding verdict uses its own thresholds; ghost scan skips pages not yet visited; LICENSE, README, package.json |

## Finished with Claude Code (after 11:48 KST, 2 Dec)

| File | Change | Why |
|---|---|---|
| `tools/validate-page.js` | **new** — the script the Kiro hook calls (colour + 40-column row checks) | `tools/` was empty, so the hook had nothing to run |
| `tests/pbt/prop1-padRow.test.js`, `prop10-hook-validator.test.js` | replaced `fc.char()` / `fc.hexaString()`; prop 10 now imports the real validator | removed in fast-check v4 — 2 of 7 property tests failed |
| `tools/validate-page.js` | colour regexes without `\b` and without an upper hex length | **Property 10 found 4 real misses**: `0rgb(…)`, `Argb(…)`, `#000000G`, `#000000000` |
| `tests/pbt/prop5-6-ghost-scan.test.js`, `prop7-grid.test.js`, `tests/staleness.test.js` | **new** — properties 5, 6, 7 and the `isStale` unit tests | tasks 2.3, 5.2, 12.2, 12.3 were still open |
| `js/renderer.js` | `normaliseGrid()` exported — the pure 24×40 grid `render()` writes | so Property 7 can be tested without a DOM |
| `js/pages/p101.js`, `js/data/ghost.js` | `validMin/validMax` (physically possible) separate from `min/max` (comfort band); verdict reasons in words (`RAIN 20.2MM TODAY`) | 20 mm of rain showed up on the ghost page as "bad data" and the verdict read `rain today` |
| `js/pages/p666.js` | one space between every column; header built from the same widths | columns were glued (`WEATHER TOrain today`) |
| `js/router.js` | source row (row 22) restored for pages that don't draw their own; says `SAMPLE` once | 201/301/401 had lost their source line |
| `js/data/fetcher.js` | skip the network when a page has no live URL | pages 201/301/401 requested `/null` (404) on every load |
| `package.json` | `npm test` runs all 33 tests | it only ran the 19 verdict tests |

Result: `npm test` → **33 / 33 pass** (19 verdict, 3 staleness, 11 property tests at 100–200 runs each);
`node tools/validate-page.js` passes on every page module and sample file; pages 100, 101, 201, 666 checked in a browser.
