# Requirements — Ghost Teletext

## Introduction
Ghost Teletext brings back teletext (Resurrection category): type a three-digit number, get one 40×24 page of live public information with a GO / CAREFUL / AVOID verdict. No sign-in, no app install. A blinking page 666 lists the data you should not trust today.

## Requirement 1 — Page numbers
**User story:** As a visitor, I want to type three digits and see that page, so that I get one answer without menus.
- WHEN the user enters three digits THE SYSTEM SHALL load that page within 1 second (cached data) and show the number in the header.
- WHEN the number has no page THE SYSTEM SHALL show "PAGE NOT FOUND" and the index link (100).
- THE SYSTEM SHALL provide an on-screen keypad on touch devices and accept keyboard digits on desktop.

## Requirement 2 — 40×24 renderer
**User story:** As a viewer, I want the authentic teletext grid, so that the page reads like the original.
- THE SYSTEM SHALL render every page as 40 columns × 24 rows using only the 8 teletext colours and 2×3 block mosaics.
- IF page content exceeds 22 rows THEN THE SYSTEM SHALL split it into sub-pages rotating every 8 seconds.
- THE SYSTEM SHALL scale the grid to the viewport without breaking the 40×24 layout (375 px phones to 1920 px desktops).

## Requirement 3 — Public data pages
**User story:** As a resident, I want weather, transit crowding and quiet places on fixed pages, so that I can decide quickly.
- THE SYSTEM SHALL provide at least: 100 index, 101 weather (short-range forecast), 201 transit crowding by hour, 301 quiet now (least crowded facilities), 401 today's scheduled announcements.
- WHEN a source responds THE SYSTEM SHALL cache it with its fetch time and source name shown in row 22.

## Requirement 4 — Verdict line
**User story:** As a visitor, I want a single verdict with a reason, so that I don't have to interpret numbers.
- THE SYSTEM SHALL end every data page with GO (green), CAREFUL (yellow) or AVOID (red) and one reason of at most 40 characters.
- IF any input to the verdict is missing or older than its allowed age THEN THE SYSTEM SHALL show UNKNOWN (white) instead of guessing.

## Requirement 5 — Ghost page 666 (the kick)
**User story:** As a careful reader, I want to see which numbers are unreliable today, so that I know what not to trust.
- THE SYSTEM SHALL blink "666" in the header corner of every page.
- WHEN the user opens 666 THE SYSTEM SHALL list every data cell that is empty, stale or outside its normal range, with page number, source and last-seen time.
- IF no cell is unreliable THEN THE SYSTEM SHALL show "NO GHOSTS TODAY".

## Requirement 6 — Kiro evidence
- THE repository SHALL keep the `.kiro` directory (specs, hooks, steering) committed and not ignored.
- A Kiro hook SHALL check, on save of any page file, that it fits 40×24 and uses only the 8 colours.
