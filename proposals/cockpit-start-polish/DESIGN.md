# Cockpit & start page polish — design plan

Scope: the visual design of `src/routes/player/RideStartForm.svelte` (train start page) and the
ride cockpit (`RideCockpit.svelte`, `WorkoutCockpit.svelte`, `LivePower.svelte`,
`PowerProfile.svelte`, `TargetCard.svelte`, `GearCard.svelte`, `CourseCard.svelte`).
Function, state handling, accessible names and keyboard maps stay as they are; this is a
restyle, not a re-architecture. Default scheme is Sage Light; every scheme must keep AA.

## What makes the current screens look beginner-made

1. **Emoji as icons** (🏠 🗺️ ⚙️ 🚀) while the rest of the app draws stroke SVGs (`SportIcon`).
2. **Card soup**: every group in an identical 1 rem-radius bordered card, plus a `<details>`
   nested inside a `<details>` (DESIGN.md rule 2 forbids menus inside menus).
3. **ALL-CAPS tracked micro-labels** (0.6–0.8 rem, letter-spacing 0.05–0.2 em) — below the
   16 px ride-screen minimum of DESIGN.md rule 4 and a template tell.
4. **Middle-dot meta strings** ("Step 2 of 8 · Main set", "90 rpm · 4:32 · Z4") and eyebrow
   labels ("Session Shape" above "Power profile") — generated-page tells; rule 7 minimal text.
5. **No single hero**: ring + zone pill + status line + countdown box + target row + intensity
   + stats + step controls + dock — nine competing boxed elements.
6. **Motion on a ride screen** (ring `transition`, profile bar `transition`) — rule 4 keeps
   motion out of ride screens entirely.
7. **Every cockpit button is a filled action pill** (`.ride button { background: var(--action) }`),
   so nothing reads as primary.

## Direction: a ride computer, not a dashboard

One continuous instrument surface per screen; sections divided by hairline rules, not boxed
cards. Hierarchy comes from type size and weight, not containers. Numbers carry the design:
the existing condensed figure stack (`--cockpit-figures`, no font downloads), non-italic,
tabular. Labels sentence case, muted, ≥ 1 rem on ride screens. Zone hue appears as a small
swatch plus its name in words, never color alone. The action color is spent on exactly one
primary action per state. Icons come from the app's stroke-SVG language; no emoji.

### Start page

```
Cycling cockpit                      ← existing h1
┌──────────────────────────────────┐
│ planned-session banner (if any)  │  action-soft, 3 px action left edge
│ Sport                            │
│ [ Ride ][ Run ]                  │  segmented: sunken track, raised selected pill
│ Mode                             │
│ [ Indoor ][ Outdoor GPS ]        │  stroke SVG icon + word, icon aria-hidden
│ Sensor source                    │
│ [ Devices ][ Simulator ]         │
│ ──────────────────────────────── │  hairline
│ [Connect a device]  reason…      │  secondary button, not action-filled
│ ──────────────────────────────── │
│ ▸ More options                   │  ONE disclosure, no nesting
│   Thresholds  [FTP] [HR]         │  labeled groups inside
│   Course    [select]  [GPX import]│
│   [x] Virtual shifting …         │
│ ──────────────────────────────── │
│ [        Start ride            ] │  the one bold element, 64 px, no emoji
└──────────────────────────────────┘
```

Wide screens: the form caps at ~46 rem; Mode and Sensor source sit side by side.

### Workout cockpit

```
│ Recording   Simulated        [Focus] [Devices] │ status word + quiet chips, ghost buttons
│ Kemmel intervals            12:04 / 45:00     │ name left, clock right, tabular
│ ──────────────────────────────────────────── │
│ ▁▂▃▅▂▇▃  profile strip, position marker       │ no kicker/title/note, no time axis
│ ──────────────────────────────────────────── │
│ Power                     │ Step 3 of 8       │ two-field computer screen,
│ 287 W                     │ 04:32             │ hairline between the fields
│ Z4 Threshold              │ remaining         │
│ Target 250 W              │ Next: 320 W, 5 min│
│ ──────────────────────────────────────────── │
│ Cadence     Heart rate    Elapsed             │ stats row, hairline separated
│ 90 rpm      145 bpm       12:04               │
│ ──────────────────────────────────────────── │
│ Intensity  [−] 100% [+]                       │ 48 px round steppers
│ [Back] [Skip] [+1 min] [ERG on]               │ ghost buttons, one row
│ ──────────────────────────────────────────── │
│ [        Pause         ] [Finish and save]    │ dock: one primary per state
└───────────────────────────────────────────┘
```

- The power ring is dropped: it duplicated the zone bar, added motion and a third hero.
- The zone bar stays in free-ride mode (`LivePower`) where no profile exists; in workout mode
  the profile already carries the zones and the zone pill names the current one in words.
- The redundant "current status" line (elapsed · power · zone · avg) is dropped; the step
  average moves under the target as its own line.
- When the workout is done, "Finish and save" becomes the primary action (rule 4: one bold
  primary action per state).
- All ride-screen text ≥ 1 rem; all transitions on ride screens removed.

### Free-ride cockpit (`LivePower`)

Same instrument surface: label row (word left, zone pill right), the huge value left-aligned,
waiting note, target card, slim zone bar, stats. No centered hero number with a label above it.

## Token and rule compliance

- Colors only from `base.css`/`schemes.css` tokens (agentic color tests); no new tokens needed.
- DESIGN.md rule 4: ≥ 48 px targets, ≥ 16 px rem text, one primary action, no motion, `--` for
  missing readings (unchanged logic).
- Rule 6: the profile strip gets a `role="img"` text summary; zone meaning stays in words.
- Rule 7: no new copy beyond relabeling; middle dots and eyebrow labels removed.

## Verification

- `npm run lint`, `CTX=riding npm run test:unit:ctx`, `npm run test:agentic`.
- e2e specs covering `/player` (riding, course-ride, virtual-shifting, outdoor, app-shell):
  several were already stale against the current toggle-button form at HEAD (they still use
  `selectOption` for Sport/Sensor source and a `Start` button); selectors are updated to the
  current UI as part of this pass.
- Before/after screenshots in `screenshots/` via `probe.mjs` (Playwright against the dev server).

## Results (implemented)

- Start form: segmented radio controls (sunken track, raised selected pill) with stroke SVG
  icons for Sport/Mode/Sensor source; nested `<details>` flattened into one "More options"
  disclosure with labeled groups (Thresholds, Course, checkboxes); form capped at 46 rem;
  "Connect a device" restyled as secondary; single filled primary "Start ride" (sentence case).
- Cockpit: ghost-button default with exactly one filled primary per state (Pause while riding,
  Finish and save when done); hairline section dividers instead of boxed cards; control-row
  overflow fixed (`min-width: 0`); actions stack full-width below 30 rem.
- `WorkoutCockpit`: ring and redundant status line dropped; two-field hero (Power | Step
  countdown) with a clean two-line step label ("Step 1 of 6," / "main set"); phase names
  lowercased; all text ≥ 1 rem; no transitions; dock stacks below 30 rem.
- `LivePower`: huge left-aligned value, unit beside the value, zone as words + swatch, bar
  marker outline uses `--color-bg`.
- `PowerProfile`: header chrome and time axis removed; `role="img"` + aria-label summary;
  action-color position marker; no transitions.
- `TargetCard` (new `unit` prop, borderless, non-italic), `GearCard`, `CourseCard` restyled as
  instruments; all existing text and aria-labels kept.
- Emoji icons (🏠 🗺️ ⚙️ 🚀) replaced with the app's stroke-SVG language; middle-dot meta
  strings and eyebrow labels removed.
- e2e selectors updated where specs were stale against the toggle-button form (radio roles
  instead of `selectOption`, "Start ride", "More options" disclosure opened before interacting
  with its controls). Legit non-player selects (catalog, analysis filters, ai-chat) untouched.

### Verification evidence

- `npm run lint`: 0 errors, 0 warnings (svelte-check).
- `npm run test:agentic`: 43/43 (color tokens, schemes AA, design rules).
- `npm run test:unit`: 1929 passed. `npm run build`: OK.
- e2e `/player` specs: 70 passed, 1 skipped, 1 failed — the failure
  (`analysis.spec.ts` "riding the same climb twice") was confirmed pre-existing at clean HEAD
  via `git stash` (climb-group dedup merge, unrelated; the test never visits `/player`).
  Final re-run after the last markup change: `e2e/riding.spec.ts` 12/12 passed.
- Before/after screenshots: `screenshots/before-*.png` (6) and `screenshots/after-*.png` (6),
  captured with `probe.mjs` against the HTTPS dev server.

## Restoration: ring, profile card and time axis kept

Review feedback on the first pass: the workout screen had lost its layout. The power ring, the
profile card and its time axis are restored, restyled in the same design language rather than
removed. Free ride (`LivePower`) never had a ring and is unchanged.

- **Power ring** (`WorkoutCockpit`): the SVG gauge is back — track, action-colour progress
  (live value against 0–150% of the current target) and the thin target marker on the track.
  Restyled: no transition (rule 4 keeps motion out of ride screens), non-italic condensed
  tabular figures, unit and "Power"/"Pace" label at 1 rem sentence case, zone as words plus a
  swatch instead of the small bordered pill. The ring is `aria-hidden`; the same value is text.
- **Profile card** (`PowerProfile`): the sunken card container, the "Power profile" title and
  the whole-minute time axis are back (axis labels at 1 rem per rule 4, edge-aligned so the
  first and last never clip). Kept from the first pass: the action-colour position marker, no
  bar transitions, and the `role="img"` aria-label summary on the chart. Dropped as minimal-text
  cleanup (rule 7): the "Session Shape" kicker and the "FTP-relative targets" note.
- **Countdown card**: the boxed step countdown with the next step beside it is back, with the
  first pass's strings kept (`Step 1 of 6, main set`, `Next: 130 W, 5 min`) so the e2e
  assertions are unchanged. Target, step average and the 48 px intensity steppers sit in one
  row below it.
- Still dropped from the old screen, deliberately: the redundant status line
  ("0:02 · 100 W · Z1 · Avg 100 W" — every value in it is shown elsewhere) and the sub-1 rem
  ALL-CAPS micro-labels. Also fixed a double hairline above the stats row (the slot wrapper and
  the stats list both drew a border).
- Screenshots: `screenshots/restored-*.png` (mobile + desktop, sage + slate), captured with
  `probe.mjs restored` and `probe-desktop.mjs restored`; both probes now scroll to the top
  before viewport shots.

### Verification (restoration)

- `npm run lint`: 0 errors, 0 warnings. `npm run test:agentic`: 43/43.
- `CTX=riding npm run test:unit:ctx`: 221 passed.
- e2e player specs: 70 passed, 1 skipped, 1 failed — the failure is the same pre-existing
  `analysis.spec.ts:257` climb-dedup test confirmed at clean HEAD before this work; no new
  failures. `e2e/riding.spec.ts` workout assertions (step label, target, next, intensity, ERG,
  pause/resume) all pass unchanged.
- Known observation, not changed here: starting a ride is an in-place form submit with no
  scroll reset, so the cockpit inherits the start form's scroll position (a rider tapping Start
  low on the form lands mid-cockpit). Pre-existing behavior; a `scrollTo(0, 0)` on start would
  fix it if wanted.

### v3 mockup and implementation (dark instrument)

Reviewer direction: clean and uncluttered, colour from the picked theme; a bigger zone-coloured
ring; no status line; secondary controls behind one disclosure; no recording/privacy tags and no
App button on the workout screen.

- Mockup: `mockup-workout.html` (v3) with `probe-mockup.mjs`; screenshots
  `screenshots/mockup-workout-*.png` (sage + slate, controls open and closed, desktop).
- Implemented as `WorkoutCockpit.svelte` (the component was renamed to drop a third-party
  trademark from the codebase) with `RideCockpit.svelte` hiding the top status row only while a
  workout runs — free ride, outdoor and course rides keep it. Screenshots of the real cockpit
  on the preview build: `screenshots/impl-*.png`, captured with `probe-cockpit.mjs`.
- Layout: head (name + clock) → zone-coloured power ring with its zone label → outlined power
  profile card → unboxed Time left / Target / Next row → two hairline stats rows (the second
  quieter) → full-width Pause → Finish and save / Discard session pair → "More controls"
  disclosure (intensity, Back, Skip, +1 min, ERG).
- Dropped from the cockpit: the step label, the step average and the boxed countdown card. The
  current target stays as a quiet line under the countdown (rule 4 still requires it), and the
  next step reads `130 W · 5:00` with its cadence detail. E2E updated for the new strings and
  for opening the disclosure before using the secondary controls.
- `docs/DESIGN.md` rule 4 records the two reviewed exceptions: the single disclosure for
  secondary step controls, and the top row hidden while a workout runs.
