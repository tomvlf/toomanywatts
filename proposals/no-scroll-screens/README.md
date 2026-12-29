# No-scroll screens: Home and Calendar fit a phone without scrolling

Status: implemented on branch `vibe/home-no-scroll` (worktree `tmw-no-scroll`), not yet landed.
Investigated 2027-02-04 after a report that the Home screen still needed scrolling on a phone.

The question: on a phone, the first screen of a page should answer its question and show its
button without scrolling (docs/DESIGN.md, "Layout": without scrolling at 390×844, the button
still visible at 360×640). Home and Calendar broke that rule; this record says why, what
changed, and which screens still scroll by design. Raw numbers: [measurements.md](measurements.md).
Probe: [audit.spec.ts](audit.spec.ts). Screenshots: [shots/](shots/).

## What was wrong

### Home: a floor that grows with the font size

`HomeFrame.svelte` gave the room under the picture `min-height: max(100%, 34rem)`. The floor
scales with the root font size — 544 px at the default 16 px, 680 px at 125% (Android
font/display scaling) — so on any phone whose available height fell below the floor the page
scrolled and the week card slid under the tab bar, Start half hidden. On a tall phone with
font scaling on, that is most phones. The comment on the floor said "a low window scrolls a
little instead of losing the picture"; the picture can in fact give way — the drawing kit
already scales the rider down to 0.4 — so the floor bought nothing but scrolling.

### Calendar: three causes stacking up

1. `CalendarPage.svelte` let `.page` grow past the window (`flex: 1 0 auto`), so `main`
   scrolled whenever the month plus the day card exceeded it.
2. `DayCard.svelte` had no internal scroll and no minimum: squeezed, it clipped its own
   content, and its buttons became unreachable inside a scroll slot too small to reveal them
   (Playwright's click log showed the card, the page and even the tab bar intercepting the
   pointer where the Move button should have been).
3. `MonthBars.svelte` drew the goal flag inside the day's slot. An in-flow 26 px flag
   inflates the min-content of its week row to 57 px — and because `fr` rows equalize, of
   *every* week row — so the month's automatic minimum height was 409 px instead of the
   352 px its 46 px rows actually need. The greedy month squeezed the card off the first
   screen even when the window had room.

## What changed

- `HomeFrame.svelte`: the room is exactly the height the page has (no floor); the page never
  scrolls (`overflow: hidden`); the card compacts in steps at short heights (container
  queries at 43/36/30 rem) and never grows past the room (its own scroll is the last
  resort). The picture gives way first, per DESIGN.md rule 4's principle.
- `CalendarPage.svelte`: `.page` is exactly the height `main` has (`flex: 1 1 auto`).
- `DayCard.svelte`: the card is a flex column; its middle (`.scroll`) scrolls by itself when
  the window is short while the day's actions stay pinned below it, so Start never falls
  below the first screen. A 10 rem (border-box) floor keeps the card usable; below that the
  page scrolls rather than squeezing the card into an unusable sliver.
- `MonthBars.svelte`: the goal flag stands over the slot (absolute, centered) instead of in
  its flow, so it no longer inflates the week rows' min-content; on wide screens it keeps
  its place in the row.

## Tests

- `e2e/home.spec.ts` → "fits one phone screen without scrolling": at 360×640 and 390×844 the
  page has no vertical scroll and Start and the week stand fully inside `main`.
- `e2e/calendar.spec.ts` → "the chosen day keeps its actions on the first screen of a small
  phone": at 360×640 with a five-row month the page does not scroll, the grid stays whole
  and the day's actions stand inside `main`. (The dev server's service-worker banner is
  hidden for the measurement; no installed app shows it.)

## Time machine follow-up

The Time machine was the other intentional exception when this audit was written. Its later
follow-up keeps the tabs, year and quick-date controls on the first screen at phone and landscape
sizes; the picture is the internal scroll fallback when enlarged content cannot fit. See
[the first Time machine record](../time-machine-no-scroll/README.md), its screenshots, and the
[full-width follow-up](../time-machine-full-width/README.md).

## Still scrolling, by design

Lists (Library, Workouts, Settings, the Activities list) scroll; the Athlete's zones table stands
below its first screen per its DESIGN.md section. Coach, Chat, the player's start shelf, Climbs,
Heatmap and Routes fit at every measured size. At 125% text on a 360×640 phone the Calendar page
scrolls as the last resort — month plus a usable card physically no longer fit.

## Observed while verifying (not fixed here)

`e2e/home.spec.ts` "another day trades places with today" intermittently times out waiting
for the asynchronous "Swap with today" offer under machine load (another agent holding the
tests lock). The failing step is plan logic, not layout; it passes on the base commit and
most runs on this branch. Worth a separate look if it recurs in CI.
