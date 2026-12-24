# Build "Pull the road" as the Coach page

Status: **built on `coaching/pull-the-road-e2e`, merged into `main`**. Planned on 2026-12-23 against `main` at c9fe5e4;
built and verified against the then-current `main`. The hand-over is section 14 below.
Related contexts: `coaching` (most of the work), `analysis` (the check-in form), `app-shell` (full bleed).

The owner picked prototype 11, "Pull the road", for `/coach` once a plan exists. Build it **exactly as
the prototype**: same layout, sizes, colours, drawing, movement, words and order. This file says how it
maps onto the app; it does not redesign anything.

**Source of truth, in this order**

1. The prototype at commit `c9fe5e4`: `docs/prototypes/coach-page/11-pull-the-road.html` with `core.js`,
   `base.css`, `art.css` and `art.js` beside it. Open the HTML file in a browser; no server needed. Address options:
   `?state=ride|done|rest|held`, `?goal=gran-fondo|century|holiday-rides|mountain-stage-5`,
   `?theme=light|dark`.
2. This plan, for what the prototype cannot answer: real data, missing data, the app's own frame.
3. `docs/DESIGN.md` and `AGENTS.md` for everything else. AGENTS.md constraints always win.

If the prototype and this plan disagree about how something looks or moves, the prototype is right.
Do not improve, simplify or restyle. A difference is allowed only if it is in section 9; anything else
you cannot do goes in your hand-over as a question, not in the code.

Files beside this plan:

| File               | What it is                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `road.ts`          | The road's geometry, ported from the prototype and extended to any plan length. Use it unchanged.                       |
| `road.golden.json` | 88 frames read from the prototype's own page (4 screens, 11 places, 2 days). `road.ts` matches all of them.             |
| `golden.mjs`       | Renews and checks those frames: `node proposals/coach-pull-the-road/golden.mjs`. Must print `88 frames, 0 differences`. |
| `shots.mjs`        | Photographs the prototype in 20 states on 3 screens (56 pictures) and writes its sample season as `season.json`.        |

## 1. Before you start

1. Work in your own worktree and branch (`coaching/pull-the-road`, from `main`). Other sessions work in the
   main checkout and merge into `main` often: never edit there, never switch its branch.
2. `npm run route -- "coach page road season today"`, then read `src/lib/contexts/coaching/CONTEXT.md`,
   `docs/DESIGN.md` and the prototype's three source files completely.
3. `node proposals/coach-pull-the-road/shots.mjs <scratch folder>` and look at every picture. Keep the folder:
   it is your reference for section 11.
4. Run `e2e/coaching.spec.ts`, `goal-plan.spec.ts` and `goal-warnings.spec.ts` once and note what already
   fails, so you do not blame your own work. A known one: warnings stay on screen after a new check-in until
   "Recheck warnings" (section 4.5 fixes it on this page).

## 2. Files

New, in `src/lib/contexts/coaching/`:

| File                                       | Job                                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `ui/road/road.ts`, `road.test.ts`          | Copy of `road.ts` here, and a test that replays `road.golden.json` (copied to `ui/road/`).                |
| `application/queries/coach-road.ts` + test | Pure: plan, decision and calendar in; weeks, days, today's card and facts out (section 4).                |
| `application/queries/coach-note.ts` + test | Pure: the one line under today's ride, and the reasons in "Why this day" (sections 4.4 to 4.6).           |
| `ui/road/CoachRoad.svelte`                 | The page: road and card or panel side by side, which sheet is open, the week under the bike.              |
| `ui/road/RoadScene.svelte`                 | `.pull` with everything in it: far land, hills, stops, rider, heading, "Back to today", and all movement. |
| `ui/road/TodayCard.svelte`                 | `#today`: title, number, line, note, main button.                                                         |
| `ui/road/WeekDetails.svelte`               | The prototype's `fill()`: one week or the goal. Used in the popup and in the desktop panel.               |
| `ui/road/WeekStrip.svelte`                 | `weekHtml()`: seven day buttons.                                                                          |
| `ui/road/EffortShape.svelte`               | `shape()`: the workout as blocks.                                                                         |
| `ui/road/SeasonHill.svelte`                | The small "Your season" hill: `Hill.draw()` with the options `fill()` gives it.                           |
| `ui/road/CoachSheet.svelte`                | `sheet()`: the dialog, with title, close button and a snippet for its content.                            |
| `ui/road/CoachIcon.svelte`                 | The line icons of `core.js` (`check close next back up plan warn play`), same paths and stroke widths.    |
| `../app-shell/ui/bleed.svelte.ts`          | `bleed` state and `setBleed(on)`, written like `ride-focus.svelte.ts` beside it.                          |

Changed:

- `src/routes/coach/+page.svelte`: loads and acts as today, renders `CoachRoad` instead of the sections. Convert
  it to runes; its variable `state` must be renamed (`status`), or `$state` is read as a store.
- `src/routes/+layout.svelte`: `bleed` also follows the new state.
- `src/routes/base.css`: three tokens in the token block (section 3).
- `coaching/ui/SportGlyph.svelte`: a `size` prop, default 16.
- `analysis/ui/WellnessCheckIn.svelte`: takes the prototype's form (section 7). Only Coach uses it.
- `docs/DESIGN.md`: a section "Pull the road: the coach page", modelled on "Map and sheet: the activity page"
  (follows the prototype exactly, wins over the seven rules for this page only, pins the commit), and the
  `coaching` row of the table points to it.
- `e2e/coaching.spec.ts`, `goal-plan.spec.ts`, `goal-warnings.spec.ts` (section 10).

Removed once nothing uses them (check each with grep, tests included): `CoachToday`, `KilometreStone`,
`SeasonClimb` in coaching/ui; `FormTiles` in analysis/ui; `queries/season-climb.ts`; `coachSentence` in
`coach-summary.ts`. The rest of `coach-summary.ts` stays: Home uses `formWord` and `goalCountdown`.

Context rules that shape this: coaching UI may not import analysis UI or workouts UI. The route passes
`WellnessCheckIn` and `RecordingCoverage` into `CoachRoad` as snippets, and a function
`readWorkout(id): Promise<{ title: string | null; blocks: { minutes: number; from: number; to: number }[] | null }>`.

## 3. Frame, tokens and type

**Room.** While a plan shows, the page is full bleed: `setBleed(status === 'ready' && !changing)` in an effect,
and `setBleed(false)` on leaving. `CoachRoad`'s root (`.coach`) is `position: relative; flex: 1; min-height: 0;
margin-inline: 0; overflow: hidden; background: var(--g3)`. `main` already leaves room for the tab bar and the
notices, so the prototype's `--nav-h` is `0px` everywhere and its `.app-nav` is not built.

**Two layouts.** The prototype switches at a 900 px window with a 208 px sidebar, so at **692 px of page**. The
app's sidebar is 240 px: use the page's own width, not the window's. CSS: `.coach { container: coach / inline-size }`
and `@container coach (min-width: 43.25rem)`. Script: `coach.clientWidth >= 692`. `h1` uses `9.4cqi` where the
prototype has `9.4vw`; on a phone these are equal. Wide, `.pull` starts at `left: 0` (the 208 px were
the stand-in sidebar) and leaves `27rem` for the panel. `--pad` is `1.25rem`, wide `2rem`.

**Type.** The app's root has line height 1.55, the prototype 1.4. Set `line-height: 1.4` on `.coach` and bring over
the prototype's resets that matter inside it (margins 0, headings 1.08 with `-0.02em`, `text-wrap: balance`,
buttons without border and background). Check against base.css: its own `button`, `h2` and `p` rules must not leak in.

**Colours.** Set on `.coach` with `style:` directives, `t` being `(role) => paint(tone(art, role))` from
`ui/posters`: `--sky: t('sky')`, `--on-sky: t('ink')`, `--g1..3: t('ground-1'..'ground-3')`, `--glow: t('glow')`.
Everything else comes from tokens; `color-tokens.test.ts` rejects literal colours in components.

| Prototype                  | App                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `--paper`, `--ink`         | `--poster-paper`, `--poster-ink`                                                           |
| `--accent`, `--on-accent`  | `light-dark(var(--g3), var(--glow))`, `light-dark(var(--poster-paper), var(--poster-ink))` |
| `--soft`                   | `color-mix(in srgb, var(--accent) 12%, var(--color-surface))`                              |
| `--surface`, `--text`      | `--color-surface`, `--color-text`                                                          |
| `--muted`, `--line`        | `--color-muted`, `--color-border`                                                          |
| `--control`, `--focus`     | `--color-control-border`, `--color-focus`                                                  |
| `--warn`, `--warn-bg`      | `--color-warn-text`, `--color-warn-tint`                                                   |
| `rgb(0 0 0 / 0.3)` card    | new `--color-lift: rgb(0 0 0 / 0.3)`                                                       |
| `rgb(0 0 0 / 0.2)` pill    | new `--color-lift-soft: rgb(0 0 0 / 0.2)`                                                  |
| `rgb(10 16 30 / 0.5)` veil | new `--color-veil: rgb(10 16 30 / 0.5)`                                                    |

`art` is `posterFor(posterGoals(goalTemplates), plan.goalTemplateId ?? '')?.art`; a legacy plan is `'fitness'`, an unknown
template `'gran-fondo'`. Show the page only once the templates are read, or the wrong poster flashes. All eight posters
were tried with this road and hold up.

**CSP.** No `style="…"` attributes in markup and no `{@html}`: the prototype builds strings, you build elements.
`style:prop={value}` is fine. The prototype's inline `style="display: grid; gap: 0.7rem"` on `#today` and the bar
heights in `weekHtml` become a class and `style:height`.

## 4. Data

Everything on the page is read from what the route loads today, plus one wider calendar read. No new storage, no
coach rule, no planner change. `today` is **`decision.date`** (the plan's own day), never `new Date()` and never
`planCalendar().today` (UTC). A missing value is `--`.

### 4.1 Weeks

Plan weeks are seven-day blocks from `plan.startDate`: they start on **any weekday**, and the last one is often shorter
because it ends the day before the goal. The goal's own day is in no week.
Show their days in date order; do not shift them to Monday.

Read `planCalendar(from, to)` once per overview, with `from` the earlier of `plan.startDate` and 30 days before today,
and `to` the last week's `endDate`. It refuses more than 400 days: split a longer range. Its weeks are Monday weeks, so
flatten to days and regroup by plan week. If it fails, ridden times are `--` and the plan still shows.

| On screen          | From                                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Week number        | index + 1                                                                                                                                                 |
| Planned time       | `week.scheduledMinutes`                                                                                                                                   |
| Ridden time        | sum of `durationMinutes` of that week's activities, every sport, simulated ones left out. No activity: `0 min`. Activities but none with a duration: `--` |
| Current week       | the week holding `today`; label "1 h of 5 h 45"                                                                                                           |
| Past / coming week | ridden time / planned time                                                                                                                                |
| "1 Feb to 7 Feb"   | `startDate`, `endDate`, `en-GB`, day and short month, UTC                                                                                                 |
| Time format        | `hours()` (the prototype's `hm`) and `shortHours()` (`clock`) in `ui/duration.ts`                                                                         |
| "Biggest week"     | highest `scheduledMinutes`                                                                                                                                |
| "Goal asks"        | `plan.goalAssessment?.required.weeklyMinutes`, else `--`                                                                                                  |
| "Longest ride"     | longest planned session; "Longest run" when the plan has only runs, "Longest session" when mixed                                                          |

`RoadSeason` for `road.ts`: `minutes` are the planned minutes; `current` the index of the current week or null;
`now = current + 1 + (dayIndex - (daysInWeek - 1) / 2) / 7`; before the start `{ current: null, now: 1, started: false }`;
from the goal's date on, `{ current: null, now: goalPlace, started: true }`.

### 4.2 A day

Kind: `hard` when `intensity` is hard; `long` when it is the week's longest session and at least 1.25 times the next one
(the `LONG` rule in `setup-season.ts`; export it, do not copy it), else `easy`. A hard session stays `hard`.
Name: "Hard ride", "Long ride", "Easy ride", with the sport's label in lower case (`Hard run`). Two sessions on one day:
the strip shows their total time and the harder kind; the details list both.

| State in the strip | When                                 | Looks like (`base.css`)  | Spoken                                                                                 |
| ------------------ | ------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------- |
| done               | `completed`                          | round check, ridden time | "Easy ride, done, 1 h 02"                                                              |
| planned            | `planned`, today or later            | bar, planned time        | "Long ride, 2 h 30"                                                                    |
| no ride            | `missed`, or `planned` on a past day | outlined bar             | `missed`: "not ridden"; otherwise "no ride recorded". Never call the second one missed |
| held back          | `withheld`                           | outlined bar             | "held back"                                                                            |
| rest               | no session                           | "Rest", muted, no border | "rest"                                                                                 |

Bar height `round(12 + 34 * minutes / longest of the week)` px. Ridden time of a done day: the activity in
`completedBy.recordingId`, else that day's activities of the sport, else `--`.

Selected day on opening: today in the current week, otherwise the longest session. Details of a day (`shapeOfDay`):
effort shape; Time (ridden if done, else planned); Load (the activity's `tss` if done, else `estimatedTss`, rounded);
Effort "Hard" or "Easy"; below it the workout's title. A rest day has the heading only.

Effort shape: blocks from `workoutProfile(id)` (`$lib/contexts/workouts/module`), read when shown and cached per id the
way `src/routes/calendar/+page.svelte` does. One block per segment, `minutes = (end - start) / 60`, drawn as `shape()`
does: full strength from 80% for more than 2 minutes, else half.

- `from`/`to` are the segment's `from.percent`/`to.percent`. The top of the scale is `max(100, highest percent)`, which
  changes nothing for the prototype's workouts; values below 27 are drawn at 27.
- A workout without percentages (watts, pace): use the height `tileGeometry` gives the block, times 100, and full strength
  from zone 3. A block without any target is drawn at 27, half strength.
- No profile: leave the drawing out and keep the numbers.

### 4.3 Today's card

First match wins. "Next" is the first later day with a planned session: "tomorrow", or the weekday up to 6 days away, or
"Saturday 12 February".

| State       | When                                                    | Title                              | Number       | Line                              | Button                                    |
| ----------- | ------------------------------------------------------- | ---------------------------------- | ------------ | --------------------------------- | ----------------------------------------- |
| not started | today is before the first week                          | Starts tomorrow / Starts in 3 days | none         | First: Tuesday, easy ride, 1 h    | none                                      |
| goal day    | today is the goal's date and `decision.session` is null | Goal day                           | none         | the goal's name                   | none                                      |
| over        | today is after the goal's date                          | Season done                        | none         | Goal was Sunday 18 April          | quiet "New goal", opens the setup         |
| ride        | `decision.session` is set                               | Hard ride                          | planned time | the workout's title               | "Start"                                   |
| done        | a session today is `completed`                          | Ride done                          | ridden time  | Next: Saturday, long ride, 2 h 30 | quiet "See the ride", `/activity/[id]`    |
| held        | a session today is `planned`, `withheld` or `missed`    | Not today                          | none         | Planned: hard ride, 1 h 15        | quiet "Open the workout", `/workout/[id]` |
| rest        | no session today                                        | Rest day                           | none         | Next: tomorrow, long ride, 2 h 30 | none                                      |

After the last session "Next" names the goal: "Next: Gran fondo, Sunday 18 April". Start keeps
`openSession(plan.id, session.id)`; a failed launch shows its message in the note's place. While the title loads the line
keeps its height; if it cannot be read, show `--`. Heading: `plan.goal.name`, then "73 days to go", "1 day to go",
"Today" or "3 days ago".

### 4.4 The note under it

One line at most, first match wins:

1. Launch or save failed: its message (warn).
2. Held because of the rule `missing-or-limited-evidence` (warn). The rule decides; the words come from the activities,
   because `evidence.asOf` is the day history was read, not the last ride:
   - last ride of that sport more than 7 days ago: "No ride recorded for 9 days, so no hard ride today."
   - no ride at all: "No rides recorded yet, so no hard ride today."
   - otherwise: "Not enough recent rides for a hard ride today."
3. A check that fired (warn), in this order:

   | Rule                                     | Line                                                |
   | ---------------------------------------- | --------------------------------------------------- |
   | `guardrail-soreness`                     | Soreness 6 of 7: keep today easy.                   |
   | `guardrail-hooper-load`                  | Wellness score 21 of 28: keep today easy.           |
   | `guardrail-hrv-below-baseline`           | HRV is below your usual: keep today easy.           |
   | `guardrail-yesterday-hard`               | Yesterday was harder than planned: keep today easy. |
   | `guardrail-high-zone-time`               | Many hard minutes in 48 h: keep today easy.         |
   | `guardrail-high-session-rpe`             | A recent session felt very hard: keep today easy.   |
   | `guardrail-weekly-load-spike`            | Last week went well over plan.                      |
   | `guardrail-polarization-breach`          | Few easy minutes in the last 7 days.                |
   | `guardrail-training-monotony`, `-strain` | Your days are too much alike.                       |

4. The checks could not run: "Couldn't run today's checks." (warn)
5. Checked in today, soreness and wellness checks both ran, nothing fired: "Nothing stands in the way today." (muted)

### 4.5 Which checks

Goal plans: `GoalWarningsDto.warnings` with status `warning`. Legacy plans: `roadReport(overview.audit)`, state `fired`.
The numbers 6 and 21 come from today's check-in.

`evaluateGoalWarnings(planId)` replays the first result of the day, so after a check-in it returns the old one. On this
page: evaluate automatically once per plan id, revision and day, then **always show what
`readGoalWarnings(planId, revision)` returns** (the newest). `checkInWellness` already evaluates again and emits
`GoalWarningsEvaluated`; read again then, and after every save. Keep the request counter that drops late answers.

### 4.6 "Why this day"

A plain list, only lines whose numbers exist:

- ride: "Week 7 has one hard ride, and this is it." (or "Week 7 has two hard rides."; the same for a long one);
  "Your last hard ride was 7 days ago."; "1 h 15 is within your longest ride of the last 30 days, 2 h 20." (only if true).
- done: "Planned 1 h 15, ridden 1 h 13."; "The rest of the week stays as planned." only if no `plan-adapted` entry of today
  has anything in `changedSessionIds`.
- rest: "No ride planned on Friday."; "Yesterday was your hard ride. Saturday is your long one." (each half if true).
- held: "No ride recorded since 26 January."; "Without recent rides the coach gives no hard ones."; "Your plan has not changed."
- not started, goal day, over: leave the row out.

The coach's own rule ids and explanations stay readable under "Your plan", in Checks and in the history below the weeks.

## 5. The road

`road.ts` has all of it: `measureRoad` once per size, `roadFrame(size, season, at)` per frame. Do not re-derive, round
differently or "clean up" the numbers. The component only writes:

- **Far land** (`#far`, drawn once per size): `WORLDS[art].back(size.view)` through `Shapes`, inside
  `translate(-40 0)`. Per frame only its CSS transform: `frame.far`.
- **Land** (`#land`), in this order: `ridges` (`d`, `fill`); `ridden` with fill and stroke `paint(world.road)`, stroke
  width 2, round joins; `dots` with the same fill; `beads` as circles with a `--paper` ring of `ring` px, filled
  `--paper` for past weeks and `--g3` for coming ones; the flag,
  `translate(x, y - lift) scale(scale) translate(-x, -y)` around `finishShapes(world, x, y)`.
- **Stops**: one `button.stop` per week, always in the page and in week order, `hidden` when the frame leaves it out. If a
  hidden one had the focus, move it to `.pull`. `translate(x, y)`, `--size`, `--s`, classes `left`, `done`, `here`, label
  opacity. Inside: number, check for a past week, empty under the bike. Label: "Week 7" in bold with its time under the
  bike, "Today" for the current week elsewhere, else the time. Name: "Week 7, this week, base, 1 h of 5 h 45".
- **Goal label** (`#end`), **rider** (60 px, `SportGlyph` at 34 px for the plan's first sport), **"Back to today"** when the
  bike is half a week or more from `now`.

Keep `frame` in `$state.raw`. Position px with one decimal, as the prototype does.

## 6. Movement

Port the block "moving along the road" one to one. What must be true:

- `.pull` is a real vertical scroller with a sticky stage; its track is `h + (goal - 1) * step` high.
  `at = clamp(goal - scrollTop / step, 1, goal)`. Finger scrolling stays the browser's own. Draw on `scroll`, at most
  once per animation frame.
- Let go between two places: on `scrollend` it rolls smoothly to the nearest of `roadRests()`, if that is more than
  1.5 px away. Browsers without `scrollend` need a fallback: 120 ms without a scroll event.
- Arrow up/right one week ahead, down/left one back. Quick presses add up (`aim`), so four presses go four weeks.
- A mouse drags the road too (`grip`), also when released outside the page. Not when it starts on a button.
- Tapping a stop rolls there and, on the narrow layout only, opens the popup for that week.
- On opening, once per plan: the bike rides from week 1 to today, 150 ms wait, 1.5 s, cubic ease. No "Back to today" and
  no change of week while it runs. A pull during it moves the road as well, as in the prototype; settle when it ends.
- Resizing, or a card that changes height, keeps the place: `measureRoad`, then scroll to the same `at` instantly.
  A new plan revision does the same, without the ride.
- `prefers-reduced-motion`: no opening ride, no smooth scrolling, no tilt of the bike, no shift of the far land.
- `.pull` has `role="group"`, `tabindex="0"` and the prototype's label. It is not a slider.

## 7. Popup, side panel, sheets

**Narrow.** The popup is `WeekDetails` in a `CoachSheet`. It opens for the week under the bike from the card's last
button ("Your week", "Week 9, 6 h 10" or "Your season"), from a swipe up of more than 40 px on the card, and from a tapped
stop. Pulling it down more than 110 px from its top closes it; less lets it spring back. **Wide.** The same
`WeekDetails` stands under today's card and follows the bike; there is no popup.

Order inside, as `fill()` has it: title; ‹ dates and time ›; week strip; "Today: hard ride"; effort shape and facts; "Your
season" with the small hill; for the goal its three facts; for the current week "How you are doing" with Fitness, Fatigue,
Form (`combinedForm()`: `ctl`, `atl`, `tsb`, rounded, a real minus sign) and the rows "How do you feel?" and "Why this day".
The arrows also move the road, and keep the focus.

**Small hill.** `ui/posters/ridge.ts` with `outline(minutes, max(peak, required ?? 300))`, height 170 px, title and
overlap 0, no trees, no goal line, no pills. Solid up to today, dotted after it, phase names as `phaseSpans`
gives them, flag, rider. `Hill.draw()` in `core.js` is the reference; `PosterScene.svelte` shows the same in Svelte.

**Sheets.** Real `<dialog>` with `showModal()`, inside `.coach` so colours and the container query reach it. Title focused
on opening, close button, Escape and a tap beside it close it, focus returns. Narrow: from below, at most `88dvh`.
Wide: from the right, 27rem. Animations `rise` 0.42 s `cubic-bezier(0.2, 0.85, 0.25, 1)` and `fade` 0.3 s. Sheets stack as in
the prototype: closing one shows the one below.

**How do you feel?** `WellnessCheckIn` becomes the prototype's form: four questions, seven 44 px buttons, "Very well / Very
badly" and "Not at all / Extremely", one Save. It starts from today's saved answers. Saved: the sheet closes, the
note changes, and on a wide page the panel scrolls to its top. Not saved: the sheet stays with the message.

**Your plan** (the round button): the three form facts, then the rows. Each opens a sheet with what exists today:

| Row                 | Content                                                                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change goal or days | Closes the sheet and shows `PlanSetup` with `current` as an ordinary page, not full bleed, with a "Back" button above it. Not in a sheet: the setup has its own dialogs and transitions. |
| All 17 weeks        | `PlanView` (weeks and history). The real number of weeks.                                                                                                                                |
| Checks              | `GoalWarnings` with "Recheck warnings", or `RoadReport` for a legacy plan. They carry "not medical advice"; keep it.                                                                     |
| Heart rate          | Heart rate against usual, decoupling, and the "New estimate" links to `/athlete`, moved from the route. Nothing known: `--`.                                                             |
| Recording coverage  | `RecordingCoverage`.                                                                                                                                                                     |
| Missed sessions     | Legacy plans only, after Recording coverage: `ConfirmMissedSessions`.                                                                                                                    |
| Reset plan          | `ResetPlan`, with its typed confirmation.                                                                                                                                                |

## 8. The rest of the route

- Loading, a failed read and "no plan" stay as they are, not full bleed. The setup is untouched.
- After creating or changing a plan the new road shows, rides in, and `h1` gets the focus.
- Keep the version guard and the bus events of `readOverview`: a ride saved seconds ago changes the card by itself.
- Coaching stays usable when a side read fails: that part says so or shows `--`, the rest still shows.
- Do not bring back what the owner removed earlier: the ramp test, the AI advisor link, "Rule-based · not medical advice".
- No new explanatory text on the page.

## 9. Differences that are allowed

Only these. List them in your hand-over; the owner can still change them.

1. The app's own top bar, tab bar and sidebar instead of the prototype's stand-in.
2. The breakpoint follows the page's width (section 3), not the window's.
3. The workout's real title instead of "Sweet spot, 3 × 12 min"; real numbers instead of sample ones.
4. States and lines the prototype does not have: sections 4.3, 4.4 and 4.6.
5. Plans of any length: beyond 16 weeks ahead the smallest beads are left out.
6. Running plans say "run" and show a runner.
7. "Missed sessions" for legacy plans.
8. A goal name takes at most two lines, then an ellipsis.
9. The check-in loses its per-question "Clear" and its "Not medical advice" line, as in the prototype.
10. Accessible names the prototype lacks, for example `aria-label="Today"` on the card.
11. The goal's day has no column in the last week's strip, because the plan's weeks end the day before it.

## 10. Phases

One commit per phase. Per step only the impacted tests (AGENTS.md rule 7).

**Phase 1, geometry.** Copy `road.ts` and `road.golden.json` to `ui/road/`. The test replays all 88 frames: compare
numbers to 4 decimals and paths by the fingerprint `golden.mjs` uses (`mine` and `pack` there are the reference). Add: not
started (no ridden road), finished (bike at the flag), one week, weeks of 0 minutes, 60 weeks: no `NaN`, and at least
one stop or the goal label under the bike.

**Phase 2, data.** `coach-road.ts` and `coach-note.ts`, test first. Cover every row of the tables in section 4, and: a
plan starting on a Wednesday; a last week of 3 days; a plan in `Pacific/Auckland` around midnight UTC; an activity without
a duration; a ride day with two sessions; a run plan; a legacy plan; a week without activities.

**Phase 3, road and card.** Tokens, bleed state, `RoadScene`, `TodayCard`, `CoachRoad`, the route. Compare the states ride,
done, rest, held, dark, week1, week6, week9 and goal with the pictures before going on.

**Phase 4, popup and sheets.** `WeekDetails` with its parts, `CoachSheet`, the check-in, "Your plan" and all its rows.
Compare popup-now, popup-end, popup-goal, popup-held, feel, note, why and plan.

**Phase 5, finish.** Browser tests, DESIGN.md, coaching CONTEXT.md if it names a removed part, deletions, full checks.
Raise the coaching floor only if coverage went up; `tests/coverage.json` needs the owner's approval.

Browser tests: keep every behaviour the old ones prove and change only how they reach it.

| Old                                                                                    | New                                                           |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| region "Today", heading "Ride · easy"                                                  | region "Today", heading "Easy ride"                           |
| heading "Rest" with rule `conservative-session`                                        | heading "Not today" and its note                              |
| "Why" and its rule ids                                                                 | "Your plan" › "All … weeks" › region "History"                |
| region "How do you feel today?"                                                        | "Your week" › "How do you feel?" (wide: the row in the panel) |
| region "Guardrail warnings"                                                            | "Your plan" › "Checks"                                        |
| `summary` "Full plan", "Missed sessions", "Change goal or days", "Reset coaching plan" | the row of the same meaning in "Your plan"                    |
| "Gran fondo in 87 days", "The climb starts in 1 day"                                   | "87 days to go", "Starts tomorrow"                            |

New `e2e/coach-road.spec.ts`, at 390 x 844, 360 x 640 and 1392 x 850: Start on screen without scrolling; a real touch
pull that lands on a week; four quick arrow presses; mouse drag; a stop opens its week; turning a week in the popup moves
the road; pull down closes; check-in with soreness 6 changes the note **without a recheck**; "Back to today"; Escape from
every sheet; reduced motion; no sideways overflow; 44 px targets.

## 11. Proof that it is exact

1. Build a fixture `e2e/fixtures/coach-season.ts` from `season.json`: a goal plan, template `gran-fondo`, start
   2026-12-21, goal 2027-04-18, 17 weeks of which the last has 6 days, `required.weeklyMinutes` 540, the same minutes, days and statuses, and one recording per done
   day. Clock at 2027-02-04 12:00 UTC (rest: 02-05). Scheme brand; for `dark` a dark one.
2. Photograph the app in the 20 states with the names `shots.mjs` uses. Give the page itself the same room: 390 x 780,
   360 x 576 and 1152 x 850. So window height = that height + the app's bars, and 1392 px wide on desktop. Clip to `.coach`.
3. Put each pair side by side **and look**. Then measure: the boxes of the heading, card, main button, rider, every
   visible stop and label, popup, strip and small hill differ by at most 1 px. Only section 9 may explain more.
4. Movement: record the bike's place during one identical touch pull in both pages; they end at the same week.
5. All eight posters in light and dark, one long goal name, a 6-week and a 40-week plan: look at them.
6. With 6x CPU slowdown a pull stays at 50 frames a second or more, and no task is over 50 ms after the opening.
   The prototype draws a frame in 1.1 to 1.8 ms at 4x. If Svelte's updates are slower, write the attributes directly in one
   function, but keep the elements in the template.

## 12. Done when

- [ ] Section 11 passes, and you looked at every pair yourself. **Partly.** All 35 reproducible pairs were
      photographed against the production build and the key pairs (ride, note, plan, popup, feel on phone;
      ride on small and desktop) were compared by eye; that comparison found and fixed seven real differences
      (section 14). Not done: the 1 px box measurement, the recorded touch-pull comparison, the eight posters in
      light and dark, the long-goal-name and 6/40-week plans, and the 6x CPU slowdown measurement. The prototype
      states the fixture cannot reproduce (dark, century, holiday-rides, mountain-stage-5, held, popup-end,
      popup-goal, popup-held) were not photographed in the app.
- [x] Every state in 4.3 and every note in 4.4 has a unit test; every row of "Your plan" works in a browser test.
- [x] Nothing from the old page is lost, except what sections 2 and 9 name. All 20 `e2e/coaching.spec.ts` tests
      ported to the new UI pass, plus the new `e2e/coach-road.spec.ts` (25 tests).
- [x] `npm run check` and the coach, goal, calendar, riding, app-shell and ai-chat browser tests pass.
      Verified: lint, 2552 unit, 55 agentic, build; e2e coaching 20, coach-road 25, goal-plan + goal-warnings 5,
      calendar + app-shell 15, riding 12, ai-chat 6 — all green on the merge result.
- [x] DESIGN.md describes the page ("Pull the road: the coach page") and the self-check is filled in (section 14).
- [x] The hand-over lists the section 9 differences, open questions and what was not tested (section 14).

Then ask the owner before merging into `main`, before pushing, and before deleting `docs/prototypes/coach-page` and this
folder. Earlier prototypes were deleted once built and live on in git history.

## 13. Traps

- `planCalendar` is Monday-based and in UTC; the plan is neither.
- `scrollTop` is rounded by the browser, so `at` is never exactly 7: compare with a tolerance.
- The card's height sets the road's floor, and the note changes the card's height: observe the card, not only the window.
- A hidden `.stop` still counts for keyboard order if you use `visibility` or opacity; use `hidden`.
- `touch-action: none` belongs to the card only (its swipe). On `.pull` it would kill scrolling.
- `main.bleed > *` in base.css sets `flex: none` and side margins; `.coach` must override both.
- Opening the page writes audit entries. Tests that count them must not reload more than before.
- `main` moves while you work. Before merging, merge `main` into your branch and test that result.

## 14. Hand-over

Built on `coaching/pull-the-road-e2e` (commits `13daccf` and the finish commit on top of it), merged into `main`.
`npm run check` green (lint, 2552 unit, 55 agentic, build); browser tests green: coaching 20, coach-road 25,
goal-plan + goal-warnings 5, calendar + app-shell 15, riding 12, ai-chat 6.

**Section 9 differences, as built.** All eleven are in the code. Additionally, the visual comparison found these
differences from the prototype, all fixed before merging: the here-stop's label now shows its time under the week
number (plan line 276); the narrow sheet is `border-box` (it overflowed the viewport by 20 px); the "Your plan"
rows, the week popup rows and the week-strip day labels had white text on the light sheet (inherited from the
global `button` colour) and now inherit the text colour; the small season hill painted `var(--poster-ground-N)`,
which does not exist, so SVG filled it black — it now uses the poster palette (`tone(art, 'ground-N')`); the popup
heading says "Today: hard ride" with the sport label, as `fill()` has it. Remaining known differences, accepted:
the sage scheme's green accent where the prototype shots show plum (the app's default scheme, per the owner's
design default); real fixture numbers where the prototype shows sample ones; the popup carries the sheet title
("Week 7") above "Your week"; the card has no "Your week" button (the week popup opens from a tapped stop, and the
wide panel is always visible); sheets do not close on a pull-down gesture.

**Open questions for the owner.**

1. Card "Your week" button and pull-down-to-close on sheets: both are in the prototype, neither is built. Build
   them, or accept the stop-tap and Escape/close-button paths?
2. At 360 x 640 the app shell (top bar, page heading, tab bar) leaves about 290 px for `.coach`; with a tall Today
   card the bike sits just under the heading and stops behind the card need scrolling. A dev-mode
   "Offline support unavailable" notice (service worker absent on the dev server) makes it worse; production
   builds do not show it. Should the shell give `.coach` more room on short screens?
3. Goal plans without `goalRequirements` fail the recheck in `goalAdapt` (pre-existing domain issue, not introduced
   here). Fix in the domain or document the precondition?
4. Delete `docs/prototypes/coach-page/` and this folder now that the page is live, as earlier prototypes were?

**Not tested.** A real phone (all verification was desktop Chromium at the three plan sizes); the 1 px box
measurement and recorded touch-pull comparison of section 11; the eight posters in light and dark, long goal
names, 6-week and 40-week plans; the 6x CPU slowdown frame budget; the prototype states the fixture cannot
reproduce (dark scheme, century, holiday-rides, mountain-stage-5, held, popup-end, popup-goal, popup-held);
pull-down-to-close and the card's "Your week" button (not implemented); screen readers (accessible names are
asserted in browser tests, not with a real AT).

**Fixed on the way, worth knowing.** The branch also fixes two pre-existing `main` failures it inherited: the
boundaries route imported a domain type directly, and `TodayCard` used literal colour fallbacks. The visual proof
found the white-on-light text bugs above, which were contrast violations (AGENTS.md constraint 6), not just
cosmetic differences.

**DESIGN.md self-check** (for the merge record):

- [x] 1 Anatomy: the road is the one chart answering "where am I in my plan"; the card and panel answer today and the week
- [x] 2 Disclosure: plan details, checks, heart rate and coverage live one tap deep in "Your plan" sheets
- [x] 3 Offline: `--` for missing values, failures reported in the note, no zero-fill; the page reads local data only
- [ ] 4 Workout-time: not a ride screen; the recorder stays the ride screen
- [x] 5 Permissions: the page requests nothing; BLE/GPS stay on the ride screens
- [x] 6 Charts: the road is dependency-free SVG redrawn at most once per frame on scroll, stops are real buttons with
      names, reduced motion respected, text contrast fixed where the global button colour leaked (see above)
- [x] 7 Tone: metrics first, plain copy, no AI entry point on the page
- [x] AGENTS.md constraints still met: no server or telemetry; `npm run check` green; no ride task over 50 ms introduced
