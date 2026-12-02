# Ghost Teletext

A Halloween-themed teletext information service rendered in a 40×24 character grid in the browser.

## How to run

No build step. ES modules need a web server (opening `index.html` from disk shows a blank screen):

```
python -m http.server 8765
```

then open http://localhost:8765 and type a page number on the keypad (try `101`, then `666`).

## How it was built

Built in **Kiro** — spec (`.kiro/specs/ghost-teletext/`), steering (`.kiro/steering/teletext.md`) and an agent hook
(`.kiro/hooks/validate-page.json`). Our Kiro credits ran out two days before the deadline, so the last fixes and
tests were finished with **Claude Code**; [BUILD_LOG.md](BUILD_LOG.md) lists exactly which tool did what.

## Pages

| Page | Title              | Description                        |
|------|--------------------|------------------------------------|
| 100  | Index              | Directory of all pages             |
| 101  | Weather Today      | Live weather forecast & verdict    |
| 201  | Transit Crowding   | Crowding by hour on transit lines  |
| 301  | Quiet Now          | Least crowded public facilities    |
| 401  | Announcements      | Today's scheduled events           |
| 666  | Ghost Page         | Pages with stale or out-of-range data |

## Navigation

- **Keypad:** Type a three-digit page number (e.g. `101`) to navigate.
- **Fastext buttons:** F1–F4 jump to the linked pages shown at the bottom of the screen.

## Running tests

Unit tests for the verdict engine:

```
node --test js/verdict.test.js
```

Property-based tests (requires `npm install`):

```
npm install
node --test tests/pbt/*.test.js
```

Run all tests together (33: 19 verdict, 3 staleness, 11 property tests):

```
npm install
npm test
```

Check a page file against the steering rules (what the Kiro hook runs on save):

```
node tools/validate-page.js js/pages/p201.js
```

## Project structure

```
index.html          Browser entry point
css/teletext.css    40×24 grid styles
js/
  main.js           Application entry, registers all pages
  router.js         Page registry and navigation
  renderer.js       DOM grid renderer (padRow exported)
  verdict.js        GO / CAREFUL / AVOID / UNKNOWN engine
  subpage.js        Sub-page rotation (splitSubpages exported)
  clock.js          Real-time HH:MM:SS in row 0
  keypad.js         Digit-input navigation
  fastext.js        F1–F4 button links
  pages/            Page modules (p100–p666)
  data/             Cache, fetcher, ghost scanner, staleness
data/               Sample JSON data files
tests/pbt/          Property-based tests (fast-check)
tools/              Developer tools
  validate-page.js  Kiro PostFileSave hook validator
.kiro/              Kiro spec and hook configuration (committed per Requirement 6)
```

## Notes

- The `.kiro/` directory is committed to the repository as required by Requirement 6. It contains the project spec, design documents, and automation hooks.
- The `tools/validate-page.js` hook runs automatically on save of any `js/pages/p*.js` or `data/sample-p*.json` file and enforces teletext colour and row-width constraints.
