# Build "Your body" as the Athlete page and "Sunny side" as the Time machine

Status: **built** on branch `analysis/your-body-and-sunny-side` (commits 2c702789, 9fa191e0,
ddcc3972, e5b6b865, 6730cef1). Written on 2026-12-25 against `main` at d7d33e9f.
Related contexts: `analysis` (almost all of it), `app-shell` (one Home link, docs).

The owner asked for both pages:

- `/athlete` becomes prototype **A1 Your body**: what the athlete's body can do **today**. No history.
- `/time-machine` becomes prototype **1 Sunny side**, with four tabs: Numbers, Climbs (Races for a run),
  How long and Bottles. The bottle moves here from the Athlete page.

**Source of truth, in this order**

1. The prototypes on `main`, in `docs/prototypes/time-machine/`: `a1-your-body.html` and
   `1-sunny-side.html`, with `tm.js`, `tm.css`, `athlete.js`, `athlete.css`, `core.js`, `places.js` and
   `bottle.js` beside them. Open them in a browser; no server needed. Address options: `?sport=run`,
   `?state=new`, `?dark`, and for A1 `?body=woman`.
2. This plan, for what the prototypes cannot answer: real data, missing data, the app's own frame.
3. `AGENTS.md` and `docs/DESIGN.md` for everything else. The AGENTS.md constraints always win.

If a prototype and this plan disagree about how something looks or moves, the prototype is right, except for
the differences in section 9. Do not redesign. Anything else you cannot do goes in your hand-over as a
question, not in the code.

What the owner already decided, so do not bring it back:

- No orange in the legs, no muscle patches or muscle lines on legs and arms (one small line at the elbow and
  one at the knee are all there is).
- A woman and a man, with the switch **on the Athlete page**, not in Settings. Each has a background and
  clothes of their own color: the man teal, the woman violet.
- Bottles is a fourth tab. It is not mixed into the other three.

## 1. Before you start

1. Work in your own worktree and branch from `main`, for example `analysis/your-body-and-sunny-side`. Other
   sessions use the main checkout: never edit there and never switch its branch.
2. `npm run route -- "threshold time machine"`, then read `src/lib/contexts/analysis/CONTEXT.md`,
   `docs/DESIGN.md` ("The look", "Getting around", rules 1–7, "The bottle", "The Time machine") and both
   prototype files completely.
3. In `docs/prototypes/time-machine/`, run `node check.mjs <scratch folder>`. It photographs every state on
   390x844, 360x640 and 1392x850. Keep the pictures: they are your reference in section 12.
4. Run `e2e/analysis.spec.ts`, `time-machine.spec.ts`, `app-shell.spec.ts` and `history-reads.spec.ts` once
   and note what already fails. If another session uses the port, set `E2E_PORT`.
5. Check whether `main` changed `src/lib/contexts/analysis/ui/athlete`, `ui/time-machine` or the two routes
   since d7d33e9f. Line numbers in this plan are from that commit.

## 2. Choices with a default

The owner has not confirmed these. Build the default and name them in your hand-over.

| Choice                                                              | Default                                                                    | Why                                               |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------- |
| Where the Home form tile and "Fitness and form" on an activity lead | `/time-machine#bottles`                                                    | The bottle and the fitness history live there now |
| Where the old `/progress` address leads                             | Stays on `/athlete`                                                        | Old links may be about thresholds; nothing breaks |
| The figure on first use                                             | Man                                                                        | As in the prototype                               |
| The month table under the old bottle                                | Removed; the Bottles tab reaches every day of the last year                | Months further back are no longer shown anywhere  |
| The zones sheet with its "Zones by" switch                          | Removed; one table on the page shows power or pace and heart rate together | As in the prototype                               |

## 3. Files

Paths are relative to `src/lib/contexts/analysis/` unless they start with `src/`.

### New

| File                                                      | Job                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `application/queries/heart-limits.ts` + test              | `readHeartLimits`: resting and highest heart rate, each null on its own (section 5.2)           |
| `infrastructure/repositories/body-choice.local.ts` + test | The chosen figure in localStorage (section 5.4)                                                 |
| `ui/athlete/BodyScene.svelte`                             | The picture: circle, floor, figure, scales, lead lines, the three labels                        |
| `ui/athlete/Body.svelte`                                  | Draws the parts of one figure as SVG elements                                                   |
| `ui/athlete/body.ts` + test                               | Pure: the prototype's `SHAPES`, `leg`, `arm`, `head`, `tail`, `torso` and `body` as typed parts |
| `ui/athlete/body-layout.ts` + test                        | Pure: figure size, label places and lead lines from the picture's size                          |
| `ui/athlete/ZonesBoth.svelte`                             | The table: zone, Watts or Min/km, Heart                                                         |
| `ui/time-machine/sunny.ts` + test                         | Pure: dunes, the road between sun and shade, the shade's outline                                |
| `ui/time-machine/hills.ts` + test                         | Pure: the two hills, their scales, and pointer height to effort and back                        |
| `ui/time-machine/answer.ts` + test                        | Pure: the three lines of words for each tab (section 6.2)                                       |
| `ui/time-machine/BottlesView.svelte`                      | Two bottles on Athlete's forest road or track                                                   |
| `ui/time-machine/Badge.svelte`                            | The round rider badge: today white, the other day ink                                           |

### Changed

| File                                                                                              | Change                                                                                            |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `domain/heart-range.ts`                                                                           | Split out `restingHeartRate` and `highestHeartRate`; `heartRange` uses both and keeps its results |
| `domain/ports.ts`, `domain/memory.ts`                                                             | `BodyChoiceStore` and its in-memory fake                                                          |
| `application/queries/time-machine.ts`                                                             | `form` (TSB) in `DayTotals`, and `loadOn(data, day)` for the bottles                              |
| `src/lib/composition/analysis.ts`                                                                 | Bind `readHeartLimits` and the body choice                                                        |
| `ui/athlete/AthletePanel.svelte`                                                                  | Rewritten as the whole page below the route: scene and zones                                      |
| `ui/athlete/bottle.ts`                                                                            | `formStatus`, `formShare` and `bottleFill` accept `Pick<PmcPoint, 'ctl' \| 'tsb'>`                |
| `ui/time-machine/TimeMachinePage.svelte`                                                          | Picture left, panel right; words; four tabs without icons                                         |
| `ui/time-machine/NumbersView.svelte`, `RoadView.svelte`, `HowLongView.svelte`, `DayPicker.svelte` | Redrawn (section 6)                                                                               |
| `ui/time-machine/words.ts`, `road.ts`                                                             | Zone names shared with Athlete; geometry nobody uses goes                                         |
| `src/routes/athlete/+page.svelte`, `src/routes/time-machine/+page.svelte`                         | Section 5.1 and 6.1                                                                               |
| `src/routes/+page.svelte`, `src/routes/activity/[id]/ActivityView.svelte`                         | The two links of section 2                                                                        |
| `src/routes/base.css`, `src/routes/schemes.css`                                                   | Tokens (section 7)                                                                                |

### Removed, once a search shows that nothing uses them

`ui/athlete/BottleHero.svelte`, `ZonesSheet.svelte`, `ZonesView.svelte`, `ZoneTable.svelte`,
`ui/ZoneRibbon.svelte`, and the functions in `bottle.ts` only the shelf used.

**Keep**: `ThresholdSheet.svelte` (every write goes through it), `Bottle.svelte`, `bottle.ts` with
its forest and track scenes, `FormTile.svelte` (Home) and `SportIcon.svelte`.

## 4. The shared frame

Both pages have the same frame, and it already exists in the app: full bleed (`setBleed(true)`), the picture
first, the panel under it on a phone and to its right on a wide screen.

- **Phone**: the picture is a share of the height between the page switch and the tab bar. Athlete: 0.74, at
  least 440px. Time machine: 0.62, at least 430px. The page scrolls; the picture is not sticky.
- **Wide**: the picture fills the height, the panel is 26rem on the right and scrolls on its own if needed.
  Switch with the container query the Time machine has now (43.25rem), not with a new breakpoint.
- **Words** in the picture's top left: a line (1.125rem, 600), the `h1` (clamp 2.1rem to 2.75rem, 750), a
  line under it (1.0625rem). On a wide screen take the sizes from `tm.css`.
- The sport switch stays the existing radio group with `SportIcon`, in the picture's top right. Two targets of
  at least 44px.
- One `h1` per page: the big words. Keep the page's name in it as hidden text first, for example
  `<span class="visually-hidden">Athlete: </span>Training well`, so the title a screen reader hears still
  says where it is. Check `e2e/navigation.spec.ts` and the untitled-page announcer.
- Low landscape phones (480px high or less): the picture takes its minimum height and the page scrolls.
  Nothing may overlap.

## 5. Athlete: Your body

### 5.1 The route

Keep from `src/routes/athlete/+page.svelte`: `ask`, the tickets, `views` per sport, `selectedSport`, the
three bus events, the day change on `visibilitychange`, `ThresholdSheet` and `setBleed`.

Change:

- Read `combinedForm` instead of `combinedProgress`: the page needs today's point only.
- Read `readHeartLimits` with it, and again on `AnalysisQueueDrained` and `MorningReadingsRecorded`.
- Remove everything about the shelf, the shown month and the zones sheet.

`e2e/history-reads.spec.ts` allows `/athlete` one read of `summaries`. The repository shares its rows, so
two queries should still count as one. Run that test early.

### 5.2 What it shows

| Part                              | Value                                                                                    | Missing                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Line                              | "Today"                                                                                  | –                                                      |
| Big words and the line under them | `formStatus` of today's all-sports point: "Training well", "Tired, and getting fitter"   | Its own words: "No load yet", or `--`                  |
| Label at the heart                | Threshold heart rate, "168 bpm"; under it "53 rest, 187 highest"                         | `--` for each of the three on its own                  |
| Label at the legs                 | Ride: "255 W", under it "FTP, 3.51 W per kg". Run: "4:12 /km", under it "Threshold pace" | `--`; no W per kg unless FTP and weight are both known |
| Label at the scales               | "72.6 kg", under it "Weight"                                                             | `--`; the scales then have no needle                   |
| Zones table                       | Seven rows: Very easy, Easy, Medium, Hard, Very hard, All out, Sprint                    | `--` in the column whose threshold is missing          |

- **Suggestions**: today's rows show a yellow mark such as `263 W?` for FTP or pace and for heart rate. Keep
  both, under the same condition (`comparison !== 'similar'`). The mark only fills in the sheet.
- **While reading**: labels stay empty until the read is done. `--` means "missing", not "not read yet".
- **Resting and highest heart rate** are measured, not entered. Split `heartRange` like this, with the same
  constants, so that no evidence label in `docs/coach-evidence.md` changes:
  - `restingHeartRate(mornings)`: median of the newest 60 readings, null under 7.
  - `highestHeartRate(rows)`: second highest peak up to 220, simulated activities excluded.
  - `heartRange` still needs both and still returns null if resting is not below highest. In that case the
    page shows `--` for both, because one of them is wrong.
- **Zones** come from `readCurrentZones(sport).tables`. Write ranges as in the prototype: `< 139`,
  `140–193`, `> 385`. For pace, slower is `>` and faster is `<`. Put the names in one shared list that the
  Time machine uses too.
- A sport without a heart rate sensor keeps today's rule (`usesHr`): no heart label and no Heart column.
- **"Not medical advice"** has to stay readable on the page, small, under the table. A test in
  `e2e/coaching.spec.ts` looks for it.

### 5.3 The labels are the buttons

Each label opens the existing `ThresholdSheet` for its field (`hr`, `main`, `kg`). There are no rows under the
picture. Keep the accessible names, because the sheets and six e2e files depend on them:

- The three buttons stand in one `<section aria-label="Training thresholds">`.
- Their names **start** with "Threshold heart rate", "FTP" or "Threshold pace", and "Weight", followed by the
  value and any mark. Put the name first in the markup, visually hidden where the visible text differs.
- The table stands in `<section aria-label="Training zones">` with a hidden caption, "Bike zones" or
  "Run zones".
- After a sheet closes, focus returns to the label that opened it.
- Order in the document: heart, legs, weight.

Labels are at least 60px tall, white (`--poster-paper`) with the figure's ink as text in every color
scheme. Their places come from the prototype's `draw()`: body heights 176 (100 when wide), 246 and 368, at
12px from the picture's edge on a phone. Dotted lines join each label to the body. In `body-layout.ts`, keep
labels inside the picture and at least 8px apart for any value: test with the longest texts, such as
"Threshold pace" with a mark, at 320px wide and at 200% text size.

### 5.4 The figure

- `body.ts` returns parts: a tag, its geometry and a **role** (`skin`, `skinShade`, `line`, `kit`,
  `kitDark`, `hair`, `accent`, `heart`, `white`...). `Body.svelte` turns a role into a token. No color values
  in either file, no `{@html}` and no inline `style` attribute (use `style:`).
- Take over both `SHAPES`, both sets of clothes and the scales unchanged. Clip paths need ids that are unique
  per figure (`$props.id()`).
- The picture is decoration: `aria-hidden="true"`. Everything it says is in the labels.
- **Switch**: two radios, "Woman" and "Man", group name "Body", 52px under the sport switch. The icons are in
  the prototype's `WHO`. They change the drawing with its background and clothes (section 7),
  and nothing else: no value, zone or advice.
- **Storage**: key `tmw.athlete.body`, value `woman` or `man`; anything else counts as never chosen. Copy the
  pattern of `riding/infrastructure/repositories/bike-weight.local.ts`: a port that returns `Result`, a
  local store, a memory fake. It is outside backups and the local erase clears it; check that the erase
  covers it. If storage fails, the switch still works until the page closes.

## 6. Time machine: Sunny side

### 6.1 What stays

The functionality is good; the owner said so. Keep all state and rules in `TimeMachinePage.svelte`: `opening`,
`canPick`, `chooseSport`, `drag`, `jump`, the arrow keys of the tabs, `missing` and its links to `/athlete`,
the empty state with its "Activities" button, and the estimates. `sideOn`, `figuresOn`, `placeSeconds`,
`holdTime` and `quickDays` do not change.

New: `#bottles` in the address opens the Bottles tab. Accept only the known tab names (`numbers`, `road`,
`howLong`, `bottles`); ignore anything else. Never put a date or a value in the address.

### 6.2 Words instead of the score

The score ("7 – 0") goes. The words say who wins, on every tab:

| Tab           | Line                  | Big                                                                      | Under it                                   |
| ------------- | --------------------- | ------------------------------------------------------------------------ | ------------------------------------------ |
| Numbers       | "Today or a year ago" | "Stronger now", "Stronger then", "As strong"                             | "7 of 7 numbers better"                    |
| Climbs, Races | The place             | "18:08 faster", "2:10 slower", "As fast"                                 | "21 km, 1569 m up, estimate"               |
| How long      | "265 W, hard"         | "20 min longer", "5 min shorter", "As long", "Longer now", "Longer then" | "Than a year ago, estimate"                |
| Bottles       | "Today or a year ago" | "Fitter now", "Fitter then", "As fit"                                    | "Fitness 50, was 28" and "Form −8, was −1" |

- **Numbers**: count only rows where both days have a value. "5 of 6 numbers better" then has 6 comparable
  rows. With none, the big text is `--` and there is no count. "As strong" shows no count either.
- **Climbs**: `--` when either time is missing. Compare whole seconds, as `gapText` does. With today's weight
  used for the other day, add "with today's weight" to the line under it.
- **How long**: "Longer now" and "Longer then" are for when an end is only known as "under" or "over"
  (`holdTime`'s kinds). Compare the shown texts first, so "As long" never stands next to two different times.
- **Bottles**: compare the rounded fitness. Either fitness missing: `--`.
- The words are the page's live region, but do not announce every step of a drag: update it when the pointer
  is released or 500 ms after the last key. The sliders have their own `aria-valuetext`.

### 6.3 The panel

From top to bottom: tabs, places (only on Climbs), the year, the three buttons.

- **Tabs**: one pill of words, no icons, `role="tablist"` as now. Four tabs must fit at 360px without
  scrolling. Bottles is always there; the others keep their conditions.
- **Year**: an orange hill of all-sports fitness per day, month names under it, the shown month underlined.
  The other day's badge slides along it; today's stands at the right end. Gaps in the data are gaps in the
  hill, not zero. Keep the slider's name, keys and rules from `DayPicker.svelte` and `slider.ts`.
- **Buttons**: Year ago, Best, Month ago; pressed when that day is shown; disabled as now.

### 6.4 Numbers

A road runs from top to bottom between a sunny side (today, left) and a shaded side (the other day, right).
Each row pushes it towards the loser, by `row.by` from `words.ts` (at
most 20% of the width). The pill with the row's name follows it, but at most 15%.

- The rows are the app's own from `figuresOn`: seven for a ride, six for a run. The row height is what is left
  under the words divided by the number of rows, and at least 34px; the picture grows if that does not fit.
- Keep a real table for screen readers, as `NumbersView` does now: row name, today, the other day. The road
  and the dunes are `aria-hidden`.
- The better value is bold, so color is not the only sign.
- `row.name` may be "W per today's kg". That pill is the widest: check it at 360px.

### 6.5 Climbs and Races

The poster of the place fills the picture; two badges ride up its road.

- Draw the poster in the height under the words (the prototype's `low`) and fill the space above it with the
  poster's own sky color, `--poster-<place>-sky-1`. The words take that poster's ink color.
- Keep the race: 1.4 s, once per choice of tab, place, sport or quick button. None while dragging and none
  with reduced motion. The label with the gap next to the riders goes; the big words say it.
- **Phone**: places are a strip of chips that scrolls sideways; the chosen one is scrolled into view.
- **Wide**: rows with a 60x44 poster, the name and the better of the two times. Work out all the times only
  when the rows are shown. Today's times change only with the data or the sport, so keep them.

### 6.6 How long

Two hills replace the zone bands. Across is time and up is output, both logarithmic. Today's hill is orange
(`near`), the other day's `wine`; the lower one stands in front.

- Time runs from `SHORTEST_EFFORT_SECONDS` (5 s for watts, 60 s for pace) to `LONGEST_HOLD_SECONDS` (4 h).
- Draw a hill only where `outputFor` returns a value. Never extend it to the edge.
- A dotted line lies across both hills at the chosen effort. Each badge stands where the line meets its hill,
  with the time in a pill. A time that is "under" or "over" stands at the edge with its own text (`< 5 s`,
  `4 h +`).
- The slider is vertical, named "Effort", with 200 steps for the keyboard and `spoken` as its value text. The
  line has to lie exactly under the finger: turn the pointer's height into an output with the inverse of the
  hill's scale. `hills.ts` does both directions; test that they cancel out.
- The effort's word comes from today's zones (`effortScale`). Without a threshold today: no hills, big text
  `--`, and the "Add your FTP" or "Add your threshold pace" button.

### 6.7 Bottles

- Today's bottle stands left, the other day's right, each with a pill under it: "Today" and the date words.
  The scene is Athlete's: forest road for a ride, track for a run.
- Taller is fitter: the height goes by fitness against the fittest day of the shown year, with the same
  smallest height as `bottleSize` has now. Fuller is fresher: `bottleFill`.
- Fitness and form count every sport, so the ride/run switch changes the scene, not the numbers.
- A day without a load has an empty bottle at the smallest height, and `--` in the words.

## 7. Colors

Literal colors only in `src/routes/base.css`; `tests/agentic/color-tokens.test.ts` guards that. Both pictures
keep their colors in dark and in every color scheme, like the posters. The panels use the normal tokens.

**Time machine**: these replace the `--time-*` tokens at `base.css:264–273` and the override at
`schemes.css:66`.

| Token         | Value     | Token          | Value     |
| ------------- | --------- | -------------- | --------- |
| `--time-sky`  | `#ffd08a` | `--time-shade` | `#4c2238` |
| `--time-sun`  | `#fff1d0` | `--time-fold`  | `#5d2c43` |
| `--time-far`  | `#f7b472` | `--time-wine`  | `#8a3b41` |
| `--time-near` | `#f0955c` | `--time-road`  | `#ffe9c9` |
| `--time-dune` | `#f4a56c` | `--time-edge`  | `#c65f45` |
| `--time-ink`  | `#3a1f0b` |                |           |

**Athlete**: new. The man and the woman each have their own background and clothes; skin, shoes, heart and
watch are shared. Set the figure's colors on the picture (for example with `data-body="man"`), so that the
markup uses one name for both.

| Token                                             | Man       | Woman     |
| ------------------------------------------------- | --------- | --------- |
| `--body-<figure>-sky`                             | `#d3ebe7` | `#dcd5f8` |
| `--body-<figure>-far`                             | `#b7dcd7` | `#cbc1f4` |
| `--body-<figure>-floor`                           | `#99cbc5` | `#b8acef` |
| `--body-<figure>-ink` (words, scales, label text) | `#0d3338` | `#24164f` |
| `--body-<figure>-kit`                             | `#1d8388` | `#6a56c8` |
| `--body-<figure>-kit-dark`                        | `#0f565f` | `#46319d` |
| `--body-<figure>-hair`                            | `#3a2e2a` | `#3b2a4a` |

| Shared token        | Value     |
| ------------------- | --------- |
| `--body-skin`       | `#fbdcc0` |
| `--body-skin-shade` | `#f5cfb1` |
| `--body-skin-line`  | `#cf9672` |
| `--body-accent`     | `#fbb13c` |
| `--body-heart`      | `#f0533f` |

Use the app's existing token for the yellow mark if its pair passes; the prototype's yellow is `#ffd84d`.
Keep the `--athlete-*` bottle tokens: the Home tile and the Bottles tab use them.

**Contrast**, to add to `tests/agentic/color-schemes.test.ts` in place of the old Time machine pairs:

- `--time-ink` on sky 10.6, sun 13.6, far 8.5, near 6.6 and dune 7.6. Never on wine (2.0).
- `--time-road` as text on shade 11.1 and fold 9.3. Never on edge or near.
- The woman's ink on her sky 11.5, far 9.6 and floor 7.8; the man's on his 10.9, 9.2 and 7.6. On the white
  labels both are over 13.
- The near hill against the sky is only 1.6, so the hills alone may not carry meaning: the badges, the pills
  and the words do.

## 8. Missing data, errors and speed

- Both pages: the states "reading", "failed" (`role="alert"` with the error), "nothing yet" and "partly
  missing". A failed read of one part leaves the rest of the page usable. Never a zero for a missing value.
- Time machine without an earlier day: "Ride for a month, then meet yourself here" on the plain sky, the
  "Activities" button, and no tabs, year or buttons.
- No main-thread task over 50 ms. Dragging a day may only redraw what depends on that day: the dunes, scenery
  and posters depend on the size alone. Draw at most once per animation frame.
- Everything stays local. No new request, no new dependency, no migration.
- Reduced motion: no race and no moving bottles; the end state shows at once.
- Everything works with the keyboard, focus is always visible, targets are at least 44px.

## 9. Where the app may differ from the prototype

1. The line on How long follows the finger exactly; in the prototype it is slightly off.
2. Hills and the year have gaps where nothing is known.
3. The rows and place times are the app's own, also where the prototype has other sample rows.
4. Heart rate suggestions have a mark too.
5. Labels move a little where a long value would make them touch.
6. Sheets, buttons, the page switch and the navigation are the app's own components.
7. "Not medical advice" stands under the zones.

## 10. Tests

**Unit**, next to the code: both heart limits (6 and 7 readings, one and two peaks, simulated, contradiction),
the body store (missing, invalid, blocked), `form` per day, every row of the table in 6.2 with its missing
cases, `hills.ts` in both directions, label places at 320, 360, 390 and 1000px, and that both figures use only
known roles. The line floor for `analysis` in `tests/coverage.json` is 96; never lower it.

**E2E to update** (lines at d7d33e9f):

| File                                | What changes                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `analysis.spec.ts` 125–165          | "Fitness and form" now opens the Bottles tab                                                            |
| `analysis.spec.ts` 305–400          | The buttons are labels; names and values as in 5.3                                                      |
| `analysis.spec.ts` 658–735, 762–823 | One zones table; no "Zones by"; `--` instead of "No FTP."                                               |
| `analysis.spec.ts` 825–950          | Bottle, shelf and month table are gone; replace with the new layout                                     |
| `analysis.spec.ts` 952–1020         | Focus returns to the label; the step from zones to FTP goes                                             |
| `app-shell.spec.ts` 328–371         | The form tile's address                                                                                 |
| `coaching.spec.ts` 1139–1185        | The region "Fitness, fatigue and form" moves; "not medical advice" stays                                |
| `integrations.spec.ts` 398          | Clicks the first button with "kg" in its name; that becomes the FTP label ("W per kg"). Use `/^Weight/` |
| `time-machine.spec.ts`              | Words instead of the score, four tabs, hills instead of bands, no gap label                             |

These use the region "Training thresholds" and should pass **unchanged**: `course-ride`, `start-shelf`,
`virtual-shifting`, `ride-record` and `coaching` (1235–1281). If one fails,
look at your names first, not at the test.

**E2E to add**: the figure's switch survives a reload and changes no value; each label opens its sheet and
gets the focus back; a new athlete sees `--` everywhere; `/time-machine#bottles` opens Bottles and a made-up
tab name opens Numbers; the effort slider works with the keyboard and with a pointer.

## 11. Order of work

One commit per phase. Per step, run `npx vitest related <changed files> --run` and the e2e files of the page.

| Phase           | Work                                                                 | Done when                                                                    |
| --------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. Data         | Section 5.2's heart limits, the body store, `form` per day, bindings | Unit tests pass; both pages look the same as before                          |
| 2. Time machine | Section 6, its tokens and contrast tests                             | All four tabs match the pictures; `time-machine.spec.ts` passes              |
| 3. Athlete      | Section 5, its tokens and contrast tests                             | The page matches the pictures; the unchanged e2e files of section 10 pass    |
| 4. Clean-up     | The two links, removed files and tokens, docs                        | No unused file or token left; `npm run lint` and `npm run test:agentic` pass |
| 5. Check        | Section 12                                                           | Every line there is ticked or reported                                       |

The Time machine comes first, so the bottle is never missing from the app.

**Docs in phase 4**

- `docs/DESIGN.md`: the Athlete row in "The look" (38), lines 157 and 175, the sections "The bottle: the
  athlete page" (570) and "The Time machine: you against you" (604), and the context table (803).
- `src/lib/contexts/analysis/REFERENCE.md` (512–522) and `CONTEXT.md`; the Home paragraph in
  `src/lib/contexts/app-shell/CONTEXT.md`.
- `.github/agents/routes/analysis.json`: add `"athlete page"`, so that task finds this context.

## 12. Final check

- [ ] `npm run check`
- [ ] The e2e files of section 10, and `history-reads.spec.ts`
- [ ] Pictures of the app beside the prototype's: 360x640, 390x844 and 1392x850; light and dark; ride and run;
      woman and man; all four tabs
- [ ] A full year, a few weeks, nothing at all; only an FTP; only a weight; no heart rate
- [ ] Keyboard only; reduced motion; 200% text; a phone on its side (844x390)
- [ ] At least two other color schemes
- [ ] Dragging the day and the effort with 420 activities and 6x slowdown: no task over 50 ms
- [ ] A real phone, or say in the hand-over that you did not try one

Do not merge or push without the owner's yes. Run `npm run check:prepush` right before a push.

**Hand-over**: what was built, the choices of section 2, every difference that is not in section 9, what you
could not check, and which tests failed before you started.
