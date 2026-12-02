# Teletext rules (always apply)

Ghost Teletext resurrects 1980s–90s teletext: public information read by typing a three-digit page number.

## Screen
- Exactly 40 columns × 24 rows of monospace cells. Row 0 is the header (page number · title · clock). Row 23 is the fastext row (four coloured links).
- Only the 8 teletext colours: black, red, green, yellow, blue, magenta, cyan, white. No gradients, no shadows, no other colours.
- Text and 2×3 block-mosaic graphics only. No images, no icons, no web fonts beyond one monospace face.
- Pages longer than 22 content rows rotate as sub-pages (1/3, 2/3 …) every 8 seconds.

## Navigation
- Digits 0–9 type a page number; the page loads when three digits are entered. 100 is the index.
- Fastext row: red / green / yellow / cyan buttons map to four page numbers listed on the current page.
- Keyboard and on-screen keypad both work (mobile first).

## Verdicts
- Every data page ends with one verdict line: GO (green) · CAREFUL (yellow) · AVOID (red), plus one reason line of at most 40 characters.
- If a source is missing or stale, the verdict is UNKNOWN (white) — never guess.

## Page 666 (ghost page)
- Always blinking in the header corner. Shows only today's empty, stale or out-of-range data cells across all pages, with the source and the time it was last seen.
