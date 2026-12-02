# Design — Ghost Teletext

## Overview

Ghost Teletext is a zero-dependency static web app that emulates 1980s–90s teletext: type a three-digit page number, receive a 40-column × 24-row page of live public information with an authoritative GO / CAREFUL / AVOID verdict.

The entire application runs from a single `index.html` with vanilla JavaScript ES modules and a single CSS file. No build step, no bundler, no framework. Live data comes from keyless public HTTP APIs (Open-Meteo for weather); pages whose data sources require an API key serve clearly marked static sample JSON instead.

**Design goals:**
- Authenticity — the visual and interaction model is strict 1980s teletext.
- Offline-resilience — cached data degrades gracefully to UNKNOWN rather than crashing.
- Hackability — every page is a plain JS module; adding a new page means writing one file.

**Key sources:**
- Weather API: [Open-Meteo](https://open-meteo.com/) — free, keyless, `GET https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&…`

---

## Architecture

```
index.html
├── <link> css/teletext.css
└── <script type="module"> js/main.js
        │
        ├── router.js          — maps 3-digit input → page module
        ├── renderer.js        — builds / updates the 40×24 DOM grid
        ├── keypad.js          — keyboard + on-screen digit input
        ├── fastext.js         — fastext row (row 23) link highlights
        ├── clock.js           — header clock (row 0 HH:MM:SS)
        ├── subpage.js         — sub-page rotation timer
        │
        ├── data/
        │   ├── cache.js       — in-memory + sessionStorage cache with timestamps
        │   ├── fetcher.js     — fetch wrapper (network → cache → sample fallback)
        │   ├── staleness.js   — per-page max-age constants and stale check
        │   └── ghost.js       — scans all cached cells for empty/stale/range issues
        │
        ├── verdict.js         — computes GO / CAREFUL / AVOID / UNKNOWN
        │
        └── pages/
            ├── p100.js        — Index
            ├── p101.js        — Weather (Open-Meteo live)
            ├── p201.js        — Transit crowding (sample JSON)
            ├── p301.js        — Quiet now (sample JSON)
            ├── p401.js        — Announcements (sample JSON)
            └── p666.js        — Ghost page
```

The application has no server-side logic. The browser loads `index.html`, which boots `main.js`. `main.js` registers all pages in a `PageRegistry`, initialises the renderer and keypad, and shows page 100 on first load.

```mermaid
sequenceDiagram
    participant User
    participant Keypad
    participant Router
    participant Registry
    participant Fetcher
    participant Cache
    participant Renderer

    User->>Keypad: types 3 digits (e.g. 1 0 1)
    Keypad->>Router: navigate(101)
    Router->>Registry: resolve(101) → p101 module
    Registry->>Fetcher: loadData(101)
    Fetcher->>Cache: get("p101")
    Cache-->>Fetcher: miss / stale
    Fetcher->>Open-Meteo: GET /v1/forecast?…
    Open-Meteo-->>Fetcher: JSON response
    Fetcher->>Cache: set("p101", data, now)
    Fetcher-->>Registry: DataResult
    Registry->>Renderer: render(pageRows, subpages)
    Renderer-->>User: 40×24 grid updated
```

---

## Components and Interfaces

### Renderer (`renderer.js`)

Owns a single `<div id="screen">` containing exactly 24 `<div class="row">` elements, each containing exactly 40 `<span class="cell">` elements. The DOM is built once at startup; subsequent renders mutate cell `textContent`, `data-fg`, and `data-bg` attributes only. CSS maps `data-fg`/`data-bg` values to the 8 teletext colours via attribute selectors.

```js
// Public API
renderer.render(rows)
// rows: Row[24]  — each Row is Cell[40]
// Cell: { char: string, fg: Colour, bg: Colour, blink?: boolean }

renderer.flash(pageNum)
// Briefly inverts the header to simulate page-loading flicker
```

**Colour type:**
```
type Colour = "black"|"red"|"green"|"yellow"|"blue"|"magenta"|"cyan"|"white"
```

Row 0 is the header (page number left, title centre, clock right).  
Row 23 is the fastext row (four coloured link labels).

### Router (`router.js`)

```js
router.navigate(pageNum: number): void
// Resolves pageNum via the registry, triggers data load, calls renderer.render()
// If page not found: renders a PAGE NOT FOUND screen and suggests 100.
```

### PageRegistry (`router.js` internal)

```js
// Registration (called in main.js at startup)
registry.register(pageNum: number, module: PageModule): void

// PageModule interface
interface PageModule {
  title: string                       // ≤ 32 chars — shown in row 0
  fastext: [number,number,number,number]  // red/green/yellow/cyan links
  maxAge: number                      // seconds before data is stale
  async load(): Promise<PageResult>
}

interface PageResult {
  subpages: Row[][]    // one or more 22-row content blocks (rows 1–22)
  verdict: VerdictInput
  sourceInfo: SourceInfo  // shown in row 22
}
```

### Keypad (`keypad.js`)

Listens for `keydown` with `key` in `"0"–"9"`. Accumulates up to three digits in a typed buffer, shows them in the header, then calls `router.navigate(n)` when the third digit is entered. The on-screen keypad dispatches identical synthetic events.

### Fastext (`fastext.js`)

Reads the current page's `fastext` link array and writes four coloured labels into row 23. Maps red→left, green→centre-left, yellow→centre-right, cyan→right. Keypresses of function keys `F1`–`F4` or on-screen colour buttons trigger `router.navigate` with the corresponding page number.

### Clock (`clock.js`)

Runs `setInterval(1000)`, writes `HH:MM:SS` into the last 8 cells of row 0.

### Sub-page timer (`subpage.js`)

When a page renders more than one sub-page, starts a 8-second `setInterval` that cycles through sub-pages by calling `renderer.render(subpages[i])`. Cancelled when a new page is loaded.

---

## Data Models

### Cell

```js
{
  char: string,        // exactly 1 character (or space)
  fg:   Colour,        // foreground colour
  bg:   Colour,        // background colour  (default "black")
  blink?: boolean      // CSS animation class "blink" when true
}
```

### Row

`Cell[40]` — always exactly 40 elements. Shorter content is padded with `{ char:" ", fg:"white", bg:"black" }`.

### CacheEntry

```js
{
  pageId:    string,   // e.g. "p101"
  data:      unknown,  // raw API/JSON payload
  fetchedAt: number,   // Date.now() ms
  source:    string    // human-readable source name shown in row 22
}
```

### SourceInfo

```js
{
  name:      string,   // e.g. "Open-Meteo"
  fetchedAt: number,   // ms timestamp
  url?:      string    // optional for display
}
```

### VerdictInput

```js
{
  values:   DataPoint[],   // numeric readings that drive the verdict
  missing:  boolean,       // any required value absent?
  stale:    boolean        // any value older than maxAge?
}
```

### DataPoint

```js
{
  label:   string,   // e.g. "rain_mm"
  value:   number,
  min:     number,   // normal-range lower bound
  max:     number    // normal-range upper bound
}
```

### VerdictResult

```js
{
  level:  "GO"|"CAREFUL"|"AVOID"|"UNKNOWN",
  colour: Colour,          // green/yellow/red/white
  reason: string           // ≤ 40 chars
}
```

### GhostCell

```js
{
  pageNum:   number,
  pageTitle: string,
  field:     string,   // human label for the unreliable cell
  issue:     "empty"|"stale"|"out-of-range",
  lastSeen:  number|null   // ms timestamp or null if never seen
}
```

### Staleness constants (`staleness.js`)

| Page | `maxAge` (seconds) |
|------|--------------------|
| 101 — Weather | 1800 (30 min) |
| 201 — Transit | 300 (5 min) |
| 301 — Quiet now | 300 (5 min) |
| 401 — Announcements | 3600 (1 h) |

### Sample JSON file format

Pages backed by sample JSON ship a file at `data/sample-p{num}.json`:

```json
{
  "source": "Sample data — transit crowding",
  "fetchedAt": "static",
  "rows": [ … ]
}
```

The fetcher treats `fetchedAt: "static"` as permanently fresh (never stale) but flags it in row 22 as `SAMPLE DATA`.

---

## Verdict Engine (`verdict.js`)

```js
function computeVerdict(input: VerdictInput): VerdictResult
```

**Decision tree:**

1. If `input.missing || input.stale` → `UNKNOWN` (white), reason `"DATA MISSING OR STALE"`.
2. If any `DataPoint.value > DataPoint.max` or `< DataPoint.min` → collect all out-of-range points.
   - 1 point out of range → `CAREFUL` (yellow), reason = first out-of-range label truncated to 40 chars.
   - 2+ points out of range → `AVOID` (red), reason = count + `" INDICATORS OUTSIDE RANGE"`.
3. All points in range → `GO` (green), reason `"ALL CLEAR"`.

Each page module is responsible for constructing the `VerdictInput` from its raw data. `verdict.js` is a pure function with no side effects or external dependencies — it is straightforwardly testable.

---

## Ghost Page 666 (`ghost.js` + `p666.js`)

### Detection (`ghost.js`)

`ghost.js` exports `scanGhosts(): GhostCell[]`. It iterates every registered page module, reads the latest `CacheEntry` from the cache, and applies three checks:

1. **Empty** — cache entry does not exist (`lastSeen = null`).
2. **Stale** — `Date.now() - fetchedAt > maxAge * 1000`.
3. **Out-of-range** — for numeric `DataPoint` values in the cached payload, `value < min || value > max`.

The result is a flat array of `GhostCell` objects sorted by page number then field name.

### Rendering (`p666.js`)

Page 666 builds its rows from `scanGhosts()`. Each `GhostCell` renders as one content row:

```
P101 WEATHER    rain_mm   STALE   14:23
```

Left-padded to 40 characters. `issue` text is coloured: stale = yellow, empty = white, out-of-range = red.

If `scanGhosts()` returns an empty array, a single centred row reads:

```
         NO GHOSTS TODAY
```

The word `"666"` in row 0 uses the `blink` class (CSS `animation: blink 1s step-end infinite`). Page 666 has no verdict line; it ends at row 22 with a source timestamp.

---

## Kiro Hook Design

A `PostFileSave` hook fires whenever a file is saved inside the workspace. It validates that any saved page file (`js/pages/p*.js` and `data/sample-p*.json`) conforms to the 40×24 and 8-colour constraints.

**Hook file:** `.kiro/hooks/validate-page.json`

```json
{
  "version": "v1",
  "hooks": [{
    "name": "Validate teletext page constraints",
    "trigger": "PostFileSave",
    "matcher": "js/pages/p.*\\.js|data/sample-p.*\\.json",
    "action": {
      "type": "command",
      "command": "node .kiro/hooks/validate-page.js \"${file}\""
    }
  }]
}
```

**Validator script:** `.kiro/hooks/validate-page.js`

The script reads the saved file as text and applies two static checks:

1. **Colour check** — scan for any CSS colour literals or hex values (`#[0-9a-f]+`, `rgb(`, `hsl(`) in JS string literals or inline `bg`/`fg` values not in the set `{black, red, green, yellow, blue, magenta, cyan, white}`. Exit 1 with a descriptive error if found.
2. **Width check** — if the file contains a row-literal array (`[…]`) with more than 40 string characters in any element, exit 1.

These are static-text heuristics sufficient to catch the most common mistakes without running the page. Full runtime conformance is enforced by the renderer, which silently truncates rows to 40 and rejects unknown colour values.

---

## Error Handling

| Scenario | Behaviour |
|----------|-----------|
| Network fetch fails | Use cached data if available; show UNKNOWN if cache is empty or stale |
| Page number has no registered module | Render `PAGE NOT FOUND` with fastext link to 100 |
| Row array shorter than 24 | Renderer pads with blank rows |
| Row array longer than 40 cells | Renderer truncates to 40 (logs warning to console) |
| Unknown colour value | Renderer substitutes `"white"` foreground on `"black"` background |
| `computeVerdict` receives null/undefined values | Treats as `missing: true` → UNKNOWN |
| Sample JSON malformed | Fetcher catches parse error, returns `missing: true` |

---

## Testing Strategy

### Unit tests (example-based)

Target the pure logic layers with concrete inputs and outputs:

- `computeVerdict`: verify GO/CAREFUL/AVOID/UNKNOWN for specific `VerdictInput` values.
- Row padding: verify that a 30-cell array padded by `renderer.padRow()` returns exactly 40 cells.
- Staleness: verify that a cache entry older than `maxAge` returns `true` from `isStale()`.
- Ghost scan: verify that an empty cache entry produces an `"empty"` `GhostCell`.

Framework: plain `assert` with Node's built-in `node:test` runner (no dependency install required).

### Property-based tests (PBT)

PBT is appropriate here because the core logic consists of pure functions over structured data with well-defined universal properties. The input space (arbitrary row arrays, arbitrary colour strings, arbitrary numeric DataPoints) is large and varied enough that randomised generation finds edge cases example tests miss.

**Library:** [fast-check](https://github.com/dubzzz/fast-check) (npm dev dependency; tests run with `node --test`).

**Minimum 100 iterations per property.**

Each property test file references its design property with a tag comment:
```js
// Feature: ghost-teletext, Property N: <property text>
```

### Integration / smoke tests

- Load `index.html` in a headless browser (Playwright); type `1`, `0`, `1`; assert row 0 contains `"101"`.
- Confirm Open-Meteo fetch completes and row 22 contains `"Open-Meteo"`.
- Confirm page 666 loads and renders without JS errors.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Row padding preserves content and always produces exactly 40 cells

*For any* array of 0–40 cells, `padRow(cells)` SHALL return an array of exactly 40 cells where every original cell appears at the same index and every appended cell is a blank white-on-black space.

**Validates: Requirements 2**

### Property 2: Verdict is UNKNOWN whenever data is missing or stale

*For any* `VerdictInput` where `missing` is `true` or `stale` is `true`, `computeVerdict` SHALL return `{ level: "UNKNOWN", colour: "white" }` regardless of the `values` array content.

**Validates: Requirements 4**

### Property 3: Verdict level and colour are consistent and non-UNKNOWN when data is present and fresh

*For any* `VerdictInput` where `missing` is `false`, `stale` is `false`, and the `values` array is non-empty, `computeVerdict` SHALL return a level in `{"GO", "CAREFUL", "AVOID"}` and the `colour` field SHALL match: `GO → "green"`, `CAREFUL → "yellow"`, `AVOID → "red"`.

**Validates: Requirements 4**

### Property 4: Verdict reason length never exceeds 40 characters

*For any* `VerdictInput`, the `reason` string in the returned `VerdictResult` has `reason.length ≤ 40`.

**Validates: Requirements 4**

### Property 5: Ghost scan includes every stale cache entry

*For any* set of cache entries where at least one entry has `Date.now() - fetchedAt > maxAge * 1000`, `scanGhosts()` SHALL include a `GhostCell` with `issue: "stale"` for every such entry and SHALL NOT omit any of them.

**Validates: Requirements 5**

### Property 6: Ghost scan includes every out-of-range DataPoint

*For any* cached payload containing at least one `DataPoint` where `value < min || value > max`, `scanGhosts()` SHALL include a `GhostCell` with `issue: "out-of-range"` for each such point and SHALL NOT omit any.

**Validates: Requirements 5**

### Property 7: Renderer output has exactly 24 rows of exactly 40 cells, all using valid colours

*For any* input passed to the renderer (any number of rows, any number of cells per row), the resulting normalised cell grid SHALL contain exactly 24 rows of exactly 40 cells each, and every cell's `fg` and `bg` values SHALL be members of `{"black","red","green","yellow","blue","magenta","cyan","white"}`.

**Validates: Requirements 2**

### Property 8: Sub-page partitioning is a lossless cover of the original content

*For any* content array of rows, splitting it into sub-pages of at most 22 rows SHALL produce sub-pages whose concatenation equals the original array in full — no rows omitted, no rows duplicated.

**Validates: Requirements 2**

### Property 9: Cache round-trip preserves source and fetchedAt

*For any* source name and `fetchedAt` timestamp, storing a `CacheEntry` and immediately reading it back with `cache.get(pageId)` SHALL return an entry with identical `source` and `fetchedAt` values.

**Validates: Requirements 3**

### Property 10: Hook validator rejects any file text containing disallowed colour values

*For any* file text string that contains a CSS colour literal outside the 8 permitted teletext colours (e.g., a hex code `#rrggbb` or `rgb(…)` call), the hook validator function SHALL return a non-zero exit code and a non-empty error message identifying the offending value.

**Validates: Requirements 6**
