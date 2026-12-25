# Build "Month and day": the calendar page

Status: **all 5 phases done** on 2026-12-25, built on `main` at `bd71073a` in branch `coaching/calendar-page`.
The hand-over checks of section 9 are run; their results and open questions are in `HAND-OVER.md`.
Contexts: `coaching` (almost everything), `integrations` (its two calendar components), `app-shell` (Home listens to one
more event). Branch: `coaching/calendar-page`.

The owner picked prototype 1, "Month and day", from ten. `/calendar` becomes one month in which every day is a bar:
taller is longer, the color is the effort, solid is done and pale is still to come. The chosen day stands on a dark card
with Start, Move and Skip. The week view, the chips and the legend go.

**Source of truth, in this order**

1. The prototype at commit `75e4547`: `docs/prototypes/calendar/1-month-and-day.html`, with `core.js` and `base.css` beside
   it. Open the HTML file in a browser. Options: `?state=normal|done|rest|noplan|new`.
2. This plan, for real data, missing data and the app's own frame.
3. `docs/DESIGN.md` and `AGENTS.md`. AGENTS.md constraints always win.

A difference from the prototype is allowed only if section 8 lists it. Put anything else you cannot do in your hand-over
as a question.

| File here                                         | What it is                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `athlete-change.ts`                               | Move, swap, skip, put back, add, remove. Use as it is, in `coaching/domain/services/`.           |
| `ChangePlanByHand.ts`, `ChangePlanByHand.test.ts` | Saves such a change with its audit entry. Use as they are, in `coaching/application/use-cases/`. |
| `coach-keeps-changes.patch`                       | Six small edits, so that the coach keeps those changes. `git apply` it.                          |
| `colors.css`                                      | The light and the dark color set (section 7).                                                    |
| `shots.mjs`                                       | Photographs the prototype: 108 pictures, 3 screens, 3 looks. `node …/shots.mjs <folder>`.        |
| `prototype.webp`                                  | Eight of those pictures: the look to match. The first is the prototype as picked.                |

The three TypeScript files and the patch were tried together on this `main`: all coaching, AI and architecture tests pass
with them.

## 1. It is done when

1. `/calendar` opens on this month with today chosen. On a phone, today's workout and its Start button are in view without
   scrolling, at 390 × 844 and at 360 × 640.
2. Start offers exactly what the Coach page and Home offer today, never a workout the coach holds back.
3. A planned workout can be moved to another day with the Move button, by dragging and with the keyboard. If that day has a
   planned workout, the two swap.
4. A planned workout can be skipped and put back. A workout can be added to a free day.
5. Every change can be undone, survives a reload, and is still there after the coach recalculates the plan.
6. A change that goes past a coach rule says which one, in a few words. It is never refused for that.
7. Home, Coach and the calendar show the same thing right after a change.
8. Without a plan the page still shows what was done. Intervals.icu's planned workouts show, read-only.
9. It works offline, with the keyboard alone, with reduced motion, at 360 px wide and in all nine color schemes.
10. No duration, load or status is shown that nobody measured or planned.

## 2. Before you start

1. Make your own worktree and branch from `main`. Never edit the main checkout; other sessions use it. This folder and the
   prototypes are on `coaching/calendar-month-and-day`; merge that branch into yours if it isn't on `main` yet.
2. `npm run route -- "calendar month and day"`, then read `src/lib/contexts/coaching/CONTEXT.md`.
3. Run `shots.mjs` and keep the pictures open while you build.

Read these first:

| File                                                             | Why                                                                                            |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `src/routes/calendar/+page.svelte`                               | Today's page. Keep: the workout cache, `unlink`, `ride`, the Intervals.icu reads.              |
| `coaching/application/queries/plan-calendar.ts`                  | The read model. Home, Coach and the AI advisor use it too.                                     |
| `coaching/application/queries/coach-road.ts`                     | `dayKind`, `kindLabel`, `dayMark`: what easy, long, hard, open and held mean.                  |
| `src/routes/+page.svelte`, `readPlan`, `readWarnings`            | How Home reads today's decision and runs the coach's daily check before it offers Start.       |
| `coaching/application/use-cases/RevisePlan.ts`                   | The other way a plan is changed by request (by the AI advisor). `ChangePlanByHand` follows it. |
| `coaching/domain/services/season-planner.ts`, `AdaptGoalPlan.ts` | The two planners that recalculate a plan.                                                      |
| `coaching/ui/MonthPicker.svelte`, `ui/month-grid.ts`             | A month grid with one tab stop and arrow keys. Reuse `moveDay` and `addMonths`.                |
| `src/lib/ui/Sheet.svelte`                                        | The app's sheet: focus, Escape, a tap beside it.                                               |
| `docs/DESIGN.md`, "Layout" and "Map and sheet"                   | Full bleed, container queries, and how a page with its own look is described.                  |

## 3. Facts about today

Measured or read in the code on 2026-12-25.

- **The coach undoes every change by hand.** It recalculates the plan after every analyzed activity. With today's code 9 of
  the 23 tests of moving, skipping and adding failed: the moved workout was gone, its old day filled again, a skip taken
  back, an added workout removed. This happens in both kinds of plan (season plans and goal plans). The patch fixes it.
- Session IDs are made from the date they were planned on. If the coach refilled the day a workout was moved away from,
  two sessions would share one ID. That is why such a day stays empty (`vacatedDays`).
- `PlanRevised` is emitted when the AI advisor changes a plan, but **no page listens to it**. Home and Coach stay old.
- `PlanCalendarSession` lacks the kind (easy, long, hard), the recording that completed it, and whether it was moved,
  skipped or added. `DoneActivity` lacks a name.
- `coach-road.ts` imports from `plan-calendar.ts`, so `plan-calendar.ts` cannot import `dayKind` from it.
- Only `ride` and `run` exist as sports. The prototype's swim and strength workouts are not possible yet.
- An activity without a plan has no effort. Its load per hour is a usable stand-in: at 60 per hour or more, "hard" agrees
  with the difficulty label for 79% of the 3,943 rides and 79% of the 19 runs in the workout library.
- `PlanWeek.svelte` and `PlanMonth.svelte` are used by this page only, and so is the `?week=` address.
- Backups keep unknown fields on a session, so the new `movedFrom` survives. No migration and no new store are needed.
- The prototype's planned bars have a contrast of 1.4 to 1.8 against white. AGENTS.md asks for AA, which is 3 for graphics.
  Its easy blue has 2.8.

## 4. Decisions

Settled. If one turns out to be impossible, stop and report it with evidence.

| #   | Decision                                                                                                                         | Why                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| D1  | The athlete may move, swap, skip, put back and add. The coach's rules warn and never refuse.                                     | The athlete knows their week. The AI advisor already works this way.                           |
| D2  | A change is a new plan revision with an audit entry. Undo is an ordinary change the other way.                                   | AGENTS.md rule 8: no writer overwrites in place.                                               |
| D3  | The coach keeps moved, skipped and added workouts when it recalculates, and leaves the old day of a moved workout empty.         | Otherwise the page would forget what you asked, usually within a day.                          |
| D4  | In a season plan the coach may still make the later of two hard days easy after a missed session.                                | An existing safety rule, which also applies to the AI advisor's changes. A test records it.    |
| D5  | A skip is saved as a confirmed miss, with the rule `athlete-skip`. Its load is not made up on another day.                       | The status exists and both planners understand it. Missed work is not made up.                 |
| D6  | Only planned workouts from today on can change. Past days cannot, not even a workout nobody recorded.                            | A past day is a fact. Making up for it would double the load.                                  |
| D7  | Only a workout the athlete added can be removed. The coach's own is skipped.                                                     | The plan stays readable: you see what was planned.                                             |
| D8  | Start appears only on the session of `coachOverview().decision`.                                                                 | The coach may hold back a hard workout today. The calendar must not offer it.                  |
| D9  | A done workout is one bar: the recording's minutes in the planned effort's color. Other activities get their own bar.            | One ride, one bar. As in the prototype.                                                        |
| D10 | An activity without a plan: hard from a load of 60 per hour, long as `isLongSession` says, else easy. Unknown load: gray-violet. | Without this a calendar without a plan has one color. It only colors; no coach rule reads it.  |
| D11 | Planned bars get an edge of 1.5 px in their own color, and the easy blue is a little darker.                                     | AA contrast, and done and planned then differ in form too, not only in how pale they are.      |
| D12 | Load per week, week numbers, the week view and the legend are not on the page any more.                                          | The prototype has none. Load stands on Athlete and Activities.                                 |
| D13 | Without a plan there is no Add. The button is "Make a plan".                                                                     | A workout needs a plan to belong to. Anything can still be started from Train and the Library. |
| D14 | Intervals.icu's workouts show as plain gray outlines, read-only, and never count in a sum.                                       | They are somebody else's plan. The coach never reads them.                                     |
| D15 | Nothing missed, skipped or held back is red.                                                                                     | Red is the color of a hard workout here, and a missed day should not scold.                    |

## 5. How it works

### 5.1 Changing the plan

Copy the three files, then `git apply proposals/calendar-month-and-day/coach-keeps-changes.patch`. The patch:

- adds `movedFrom?: string` to `PlannedSession`;
- lets both planners keep every session for which `chosenByHand` is true, and skip `vacatedDays`;
- removes `advisor-revision.ts`, whose only function is now part of `chosenByHand`;
- counts an added session as all-new work in `overriddenRules`;
- keeps `athlete-change` out of the guardrail runs of the road report. Without this, Coach would show every check as clear
  after a move.

Add these rows to `docs/coach-evidence.md` after `ai-revision`; `coach-evidence.test.ts` fails without them.

```markdown
| `athlete-change` | The athlete moved, swapped, skipped, put back, added or removed a workout on the calendar; the audit entry lists every change and every coach rule it goes past | The athlete decides; the coach names the rule and does not refuse | record |
| `athlete-move` | The athlete moved this session; replans keep it on its new day and leave its old day empty | The athlete knows their week | record |
| `athlete-skip` | The athlete skipped this session beforehand; it is saved as a confirmed miss, so its load is not made up | The athlete's word wins; missed work is not made up | record |
| `athlete-add` | The athlete added this workout from the catalog; replans keep it | The athlete decides | record |
```

In `composition.ts`, beside `revisePlanByAi`, and in the same queue as every other coach write:

```ts
/** One change the athlete makes on the calendar: move, swap, skip, put back, add or remove. */
changePlanByHand: (planId: ID, change: AthleteChange) =>
	coaching.serialize(() => changeByHand(planId, change)),
/** The days a workout can move to, with who it would swap with and the rule it would go past. */
moveDays: (planId: ID, sessionId: ID) => …, // reads the newest plan, `planDay`, then the domain's `moveDays`
/** The workouts the Add sheet offers. */
quickWorkouts: () => …,
```

Write `application/queries/move-days.ts` and `quick-workouts.ts` for the last two. The UI may import application only, so
re-export the types `AthleteChange` and `MoveDay` there.

**Warnings.** `overridden[0]` gives the rule. The words, in `move-days.ts`:

| Rule                | Words                        |
| ------------------- | ---------------------------- |
| `hard-spacing`      | Two hard days in a row       |
| `taper-integrity`   | Hard work close to the goal  |
| `recovery-week`     | This is a recovery week      |
| `session-spike-cap` | Longer than you are used to  |
| `ramp-rate`         | A big week                   |
| anything else       | More than your coach planned |

**Best** is the nearest day with nothing on it (no session, no activity, no Intervals.icu workout) and no warning; the
earlier one if two are equally near. No such day: no "Best".

**The Add list**: an easy ride of about 45 min, a hard ride of about 60, an easy run of about 40. For each, take the catalog
workout of that sport and intensity nearest in minutes, at most 10 off, with a known load before one without, then the
smallest ID. No match: leave the row out. The new session's ID is `${planId}:athlete:${crypto.randomUUID()}`, made in
`composition.ts`.

### 5.2 The page's data

Move `dayKind` and `isLongSession` to `coaching/domain/services/session-kind.ts`, and re-export them from `coach-road.ts`. Then
extend the read model. All additions; nothing is removed, because three other readers use it.

```ts
// PlanCalendarSession
kind: 'easy' | 'long' | 'hard';
/** The recording that completed it; null when none was saved with it. */
recordingId: ID | null;
/** The day the coach planned it on, when the athlete moved it. */
movedFrom: string | null;
skipped: boolean;
added: boolean;

// DoneActivity
/** The title its source gave it; null when it has none. */
name: string | null;
```

What the page draws is a pure function with its own test, `application/queries/calendar-month.ts`:

```ts
export type CalendarItem = Readonly<{
	/** Session ID, activity ID, or `intervals:<id>`: stable, for keyed blocks and view transitions. */
	key: string;
	state: 'done' | 'planned' | 'held' | 'open' | 'missed' | 'skipped' | 'elsewhere';
	effort: 'easy' | 'long' | 'hard' | 'other';
	sport: SportId;
	/** "Long ride"; an activity's own name; an Intervals.icu workout's name. */
	name: string;
	/** Done minutes when done, else planned; null when nobody measured them. */
	minutes: number | null;
	plannedMinutes: number | null;
	/** False for something the card lists but the grid does not draw. */
	drawn: boolean;
	session: PlanCalendarSession | null;
	activityId: ID | null;
	simulated: boolean;
}>;
export type CalendarDayView = Readonly<{
	date: string;
	inMonth: boolean;
	today: boolean;
	goal: string | null;
	items: readonly CalendarItem[];
	/** The whole day in one sentence, for a screen reader. */
	spoken: string;
}>;
export type CalendarWeekView = Readonly<{
	start: string;
	days: readonly CalendarDayView[];
	/** "1 h 02 of 5 h 45", for the line above the grid. */
	text: string;
	/** "5 h 45", for the week column; empty when the week holds nothing. */
	sum: string;
}>;
export function calendarMonth(input: {
	calendar: PlanCalendarDto;
	month: string;
	elsewhere: readonly {
		id: string;
		day: string;
		name: string;
		type: string | null;
		minutes: number | null;
	}[];
}): readonly CalendarWeekView[];
```

Rules:

1. A completed session and the activity with its `recordingId` are one item: done, the activity's minutes, the session's
   `kind`. Without a saved `recordingId`, take the longest activity of that sport on that day. Without that: done, minutes
   `null`.
2. Every other activity is an item of its own, with the effort of D10. A simulated one is listed on the card as
   "Simulated", is not drawn and does not count.
3. A planned session before today is `open`: no recording proves nothing. It is `missed` only if its status is. If anything
   was recorded that day, it is not drawn, and the card still lists it. This is what `dayMark` does on Coach and Home.
4. `missed` with `skipped` is `skipped`. Status `withheld` is `held`.
5. Order in a day: done, planned, the rest, elsewhere; then by key. At most four bars per day; the card lists everything.
6. The week's text. This week: "done **of** planned". A week that is over: done. A later week: what is planned. Missed, open
   and planned sessions count as planned; skipped, held and elsewhere do not. A swap inside the week changes nothing.
7. If some durations are unknown, the text ends in " + 1 unknown". If all are, it is `--`. Never a sum that looks complete.
8. The name of the line: "This week", "Next week", "Last week", else "Week of 1 Mar".
9. `spoken`: "Saturday 26 December: Long ride, 2 h 30, planned; Gran fondo". Words: done, planned, held back, not recorded,
   not done, skipped, planned in Intervals.icu. Nothing: "rest" with a plan and between its first and last day, else
   "nothing planned", or "nothing recorded" in the past.

"Today" is `calendar.today`, the plan's own day, never `new Date()` in the page. Use `hours()` and `shortHours()` from
`duration.ts`. Load the six weeks around the month (`mondayOf(first)` to the Sunday after the last day). While another month
loads, keep the old one on screen; show "Loading…" only when there is nothing yet.

The card of the chosen day also needs the workout's title and blocks. Read these for that day only, with the cache that the page
has now (`workout(id)`).

### 5.3 Today's Start

Home already does this right: it reads `coachOverview`, runs the daily check of a goal plan once, and shows the coach's
warning. Move `readPlan` and `readWarnings` out of `src/routes/+page.svelte` into a file both pages use, for example
`src/routes/today.ts`, without changing what they do. Home's tests must pass unchanged.

On the calendar, for today's card only:

- `decision.session` is this session: Start, which does what `ride()` in today's page does.
- Another planned session is on this day and the coach offers none: no Start. The line under the name reads the coach's
  note, and a button "Coach" goes to `/coach`. Move and Skip stay.
- The coach's note (`note.text`) shows under the workout when its tone is `warn`.
- The decision cannot be read: no Start, and its error in an alert. The month still shows.

### 5.4 Who hears about a change

`ChangePlanByHand` emits `PlanRevised`. Add `bus.on('PlanRevised', …)` to Home and Coach, next to `PlanReplanned`. The calendar
listens to `SessionSaved`, `SessionReviewed`, `AnalysisQueueDrained`, `PlanAdapted`, `PlanEvidenceRefreshed`, `PlanReplanned` and
`PlanRevised`, and reads again. Do not redraw during a drag; read when it ends.

`coach-note.ts` says "You marked this ride as missed." for a confirmed miss. For a skipped session it must say "You skipped
this ride.", in the note and in "Why this day". Add `skipped: boolean` to `held` of kind `missed`.

## 6. The screen

All sizes are in the prototype's CSS; keep them. This section adds what the prototype doesn't settle.

### 6.1 Frame

Full bleed: `setBleed(true)` on entering, `false` on leaving. The page's root needs `flex: 1; min-height: 0; margin-inline: 0`.
The break is at 900 px of **page** width in a container query, not of the window, because the sidebar takes room.

| Part          | Below 900 px                                              | From 900 px                                 |
| ------------- | --------------------------------------------------------- | ------------------------------------------- |
| Month         | Fills what the card leaves; a week is at least 46 px high | Left, with an eighth column: hours per week |
| Bars          | No text; at least 7 px high                               | `h:mm` inside; at least 24 px high          |
| Card          | Under the grid, 26 px radius on top                       | Right, 25 rem wide, full height             |
| Workout shape | Hidden when the page is under 700 px high                 | 120 px high                                 |

If a month has six weeks or a card has much on it, the page scrolls. Nothing is squeezed.

### 6.2 Heading and address

Month name (with the year if it isn't this one) as the visible `h1`, then the round arrows and "Today". Under it the week of the
**chosen day** and, with a plan, the flag button "73 days", which goes to the goal day. On the goal day it reads "Today"; after it the
button is gone.

Arrows change the month and keep the chosen day. "Today" returns to this month and chooses today.

| Address            | Opens                                                    |
| ------------------ | -------------------------------------------------------- |
| `/calendar`        | This month, today                                        |
| `?day=2026-12-26`  | That day and its month                                   |
| `?month=2027-03`   | That month, with today still chosen                      |
| `?week=2026-12-21` | That Monday. For old links; the page no longer writes it |
| Anything invalid   | As without it                                            |

Keep the address up to date with `replace` and `shallow`, as now. Home's `openDay` goes to `/calendar?day=…` instead of `/calendar`.

### 6.3 The grid

- Every day is one `<button>` with `aria-label={spoken}` and `aria-pressed`. One tab stop, arrows, Home, End, PageUp and
  PageDown as in `MonthPicker`. Leaving the month with an arrow key shows the next one. Enter chooses.
- Bar height: `min(100, minutes / 1.7)` percent, so 2 h 50 fills the cell. Unknown minutes: the lowest bar, and `--` on desktop.

| State     | Bar                                               | Card, second line                                |
| --------- | ------------------------------------------------- | ------------------------------------------------ |
| done      | Solid                                             | Title. "Planned 1 h 15" if the two differ        |
| planned   | 34% color, 1.5 px edge in the color               | Workout title                                    |
| held      | Dashed gray outline, 9 px high (24 px on desktop) | "Held back by your coach"                        |
| open      | The same                                          | "Not recorded"                                   |
| missed    | The same                                          | "Not done"                                       |
| skipped   | The same                                          | "Skipped"                                        |
| elsewhere | Solid gray outline, no fill, height by minutes    | "Planned in Intervals.icu", and its load or `--` |
| goal day  | Red flag, before any bars                         | Goal name, days left                             |

- Days of other months: muted number, bars at 45% (done) or 14% with a 55% edge (planned). `shots.mjs` has the exact mixes.

### 6.4 The card

Day name ("Today", "Tomorrow", "Yesterday", else "Sat 26 Dec"), then every item: name and time, second line, shape. The name of a workout
links to `/workout/[id]`, of an activity to `/activity/[id]`. A moved workout adds "Moved from Thu 24 Dec". The card is a `section` with
an `aria-label`; it is not a live region, because the grid button already says the day. The prototype's live card would read
everything twice.

| Day                                   | Buttons                   |
| ------------------------------------- | ------------------------- |
| Today, offered by the coach           | Start, Move, Skip         |
| Planned, today or later               | Move, Skip                |
| Planned and added by the athlete      | (Start,) Move, Remove     |
| Skipped, today or later               | Put back                  |
| Done, paired by day (`autoMatched`)   | Unlink                    |
| Free, today or later, inside the plan | Add                       |
| Today or later, no plan               | Make a plan (to `/coach`) |
| Everything else                       | None                      |

With two planned workouts on a day, each has its own Move and Skip below it, named "Move long ride" for a screen reader.

**Intervals.icu**, only when connected: at the bottom of the card of a day with such a workout, "Intervals.icu, 24 Dec 14:05" with a round
Refresh button. It uses `refreshPlanned()`, is off when offline, and shows its error. On desktop, and on a phone when no day of this month has
such a workout, the same line stands under the grid. Opening the page asks Intervals.icu nothing.

### 6.5 Moving

**Move sheet** (`Sheet.svelte`, title "Move long ride"): the days of `moveDays`, each a button. Left the day, then "Free", "Swap with hard ride", or
what else is on that day; the warning below it; "Best" on the right.

**Dragging**, as in `core.js`: a mouse pulls a bar more than 6 px; a finger holds it for 260 ms, and a finger that moves earlier scrolls.
Only planned bars. Targets are days from today on, inside the plan, not the goal day. Escape and `pointercancel` cancel. Put this in one file,
`ui/calendar/drag.svelte.ts`, with pointer capture, and remove every listener when it ends. While dragging near an arrow nothing happens:
moving to another month is what the sheet is for.

**After a change** the chosen day follows the workout, and focus goes to that day's button. Bars glide to their new day in 0.32 s with a view transition:
set `view-transition-name` only on the bars that change and only for that moment, and with reduced motion or no support just draw.

**Message** at the bottom, `role="status"`, with Undo:

| Change   | Text                                                                         |
| -------- | ---------------------------------------------------------------------------- |
| Move     | "Moved to Friday". With a warning: "Moved to Friday. Two hard days in a row" |
| Swap     | "Swapped with hard ride"                                                     |
| Skip     | "Long ride skipped"                                                          |
| Put back | "Long ride is back"                                                          |
| Add      | "Easy ride added"                                                            |
| Remove   | "Easy ride removed"                                                          |
| Undo     | "Undone", without a button                                                   |

It stays for 6 seconds, and longer while the pointer or focus is on it. Draw the change only after it is saved; until then the pressed button is
disabled. If saving fails, nothing moves and the message is the error, as an alert that stays until the next action.

Undo sends the `undo` of the result. If the plan was changed in between, `ChangePlanByHand` refuses or applies it to the newest plan; show what it says.

### 6.6 Situations

| Situation                           | What shows                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| First read                          | Heading and empty grid, "Loading…" for a screen reader                                                                                     |
| Read fails                          | An alert with the error and "Try again"; the last good month stays                                                                         |
| No plan, some activities            | Month with done bars, "This week: 2 h 10", no flag, "Make a plan" on the card                                                              |
| No plan and nothing recorded at all | "Nothing here yet": Make a plan, Import rides (`/settings#import`), Connect Intervals.icu (`/settings#intervals`; left out when connected) |
| Plan is over                        | As without a plan; planned days keep their bars                                                                                            |
| Offline                             | Everything works, except Refresh                                                                                                           |
| Recording in progress               | Reading works. Changing the plan too: it needs no network and no GPS                                                                       |

Whether nothing was ever recorded comes from `app.activities()`; read it only when the shown month is empty and there is no plan.

## 7. Colors and type

Figtree, self-hosted: `@fontsource-variable/figtree` (OFL-1.1), added as Albert Sans was in `9760cf5`: package, import in the page component, its own line in
`globPatterns` of `vite.config.ts`, `app-shell/domain/credits.json`, `THIRD-PARTY.md`.

`colors.css` has both sets, 20 tokens called `--color-calendar-…`. The light one goes in `base.css` and is the same in all three light schemes; the dark one goes in
the shared dark block of `schemes.css`. Sheets inside the page take the page's colors: set `--color-surface`, `--color-surface-sunken`, `--color-text` and
`--color-focus` on the page's root, as `MapSheet.svelte` does.

Calculated contrast, lowest of each group. Add these pairs to `color-schemes.test.ts`.

| Pairs                                                             | Needed | Light | Dark |
| ----------------------------------------------------------------- | ------ | ----- | ---- |
| `ink`, `muted`, `warn` on `surface`; `ink`, `muted` on `selected` | 4.5    | 5.35  | 5.88 |
| `on-bar` on `easy`, `hard`, `other`; `on-long` on `long`          | 4.5    | 4.84  | 6.32 |
| `ink` on the 14%, 34% and 45% mixes                               | 4.5    | 8.05  | 6.39 |
| `card-ink`, `card-muted` on `card`; `card-ink` on `card-tool`     | 4.5    | 9.97  | 7.84 |
| `easy`, `long`, `hard`, `other`, `line`, `focus` on `surface`     | 3      | 3.17  | 5.04 |
| `easy`, `hard`, `card-long`, `card-other`, `card-focus` on `card` | 3      | 5.19  | 4.82 |

The dark set was looked at on the prototype only, on three screens. Check it in the app.

## 8. Allowed differences from the prototype

1. Edges on planned bars, a darker easy blue, darker dashes (D11), and readable bars in other months.
2. Dark colors.
3. States the prototype lacks: held back, not recorded, skipped with "Put back", simulated, Intervals.icu, Unlink, Remove, "+ 1 unknown".
4. A skipped workout stays visible. In the prototype it disappears.
5. The chosen day follows a moved workout.
6. Warnings come from the coach's own rules: hard next to hard, not long next to hard as in the prototype. The words are in 5.1.
7. The Add list has rides and a run only.
8. Without a plan "Make a plan" instead of "Add" (D13).
9. A week with nothing in it has no number, instead of "0 min".
10. The app's own `Sheet.svelte`, navigation and buttons' focus rings.
11. No live card (6.4), and one tab stop in the grid.

## 9. Phases

Each phase leaves the app working and ends with one commit. Per step run only `npx vitest related <files> --run` and the browser tests of what you touched.

### Phase 1: the coach keeps your changes

**1.1 (S)** Copy the three files, apply the patch, add the evidence rows. Run `prettier --write` on `coach-evidence.md` only if it was clean before; today it isn't, and
formatting it changes 368 lines.

**1.2 (S)** `changePlanByHand` in `composition.ts`, with a case in `composition.coach-writes.test.ts`: it waits its turn behind other coach writes.

**1.3 (S)** `PlanRevised` on Home and Coach; the "You skipped" words. This also fixes that a change by the AI advisor doesn't show until a reload.

**1.4 (S)** `docs/coach-explained.html`, "What stays exactly as saved": add "Workouts you moved, skipped or added, and the day a moved workout came from". `REFERENCE.md` of coaching: a section
`ChangePlanByHand`.

Verified when: `CTX=coaching npm run test:unit:ctx` and `npm run test:agentic` pass, including the 24 tests of `ChangePlanByHand.test.ts`.

### Phase 2: the data

**2.1 (S)** `session-kind.ts`, the new fields, `name` on `DoneActivity` with its adapter and fakes. Existing tests of Home, Coach and the advisor's tools pass; an exact comparison may need the new fields.

**2.2 (M)** `calendar-month.ts` with tests for all nine rules of 5.2, among them: a session done with a linked recording, with a same-day pair, and without a saved one; two activities on a day; an activity on a day
with a planned workout nobody did; a month that starts on Sunday; the week around New Year; every duration unknown; one unknown; a swap across two weeks.

**2.3 (S)** `move-days.ts`, `quick-workouts.ts` with tests. A plan in another time zone; "Best" with two equally near days; no best day; a catalog with built-in workouts only.

### Phase 3: month and card

**3.1 (S)** Tokens, dark set, contrast tests, font, bleed. `vite.config.ts` has a code owner; say so in the PR.

**3.2 (M)** `coaching/ui/calendar/CalendarPage.svelte`, `MonthBars.svelte`, `DayCard.svelte`, `WorkoutShape.svelte`. The route file loads and passes data. The old views stay in the repository until phase 5, unused.

**3.3 (S)** Today's Start (5.3), the addresses of 6.2, Home's `?day=`.

**3.4 (S)** Every row of 6.6.

Verified when: today's Start is in view at 390 × 844 and 360 × 640, and you have compared screenshots with those of `shots.mjs` on all three screens, light and dark.

### Phase 4: changing the plan

**4.1 (M)** `MoveSheet.svelte`, Skip, Put back, `AddSheet.svelte`, Remove, Unlink, the message with Undo.

**4.2 (M)** Dragging and gliding. Browser tests with a mouse and with touch (`hasTouch`, through CDP `Input.dispatchTouchEvent`): drag, swap, drop on the past, on the goal day and beside the grid, Escape, and a swipe
that starts on a bar still scrolls.

**4.3 (S)** Browser test: move a workout, save a ride so that the coach recalculates, reload. The workout is where you put it, and its old day is empty.

### Phase 5: Intervals.icu and cleaning up

**5.1 (S)** Intervals.icu's workouts and Refresh (6.4). Delete `IntervalsPlannedWeek.svelte`. Rewrite `IntervalsCalendarBar.svelte` as the one line, or delete it. Its `CONTEXT.md` says "shown read-only under each week": correct it.

**5.2 (S)** Delete `PlanWeek.svelte`, `PlanMonth.svelte`, `isoWeek` and the week number and totals in the read model that nobody reads any more. Check each with `grep` first: Home uses `planned` and `done` of a week, and the AI advisor sends
the whole answer to the model.

**5.3 (S)** `docs/DESIGN.md`: a section "Month and day: the calendar page", like "Map and sheet", with where it differs from the seven rules, `/calendar` in the table of "The look" and in "Rules by context".
`CONTEXT.md` and `REFERENCE.md` of coaching ("GetPlanCalendar"). Raise the coaching floor (96) in `tests/coverage.json` if coverage rose; never lower it. That file has a code owner.

### Before handing over

1. `npm run check:prepush`, then all of `e2e/calendar.spec.ts`, `home.spec.ts`, `coach-road.spec.ts`, `integrations.spec.ts` and `app-shell.spec.ts`.
2. In the production build, with the CPU slowed down 6 times, at 390 × 844: open the page, go three months on and back, drag a workout. Report the longest task of each. Over 50 ms is a defect for everything after opening.
3. Walk through it with the keyboard alone and once with a screen reader's text (the accessibility tree).
4. Try dragging on a real phone if there is one, and say so if there wasn't.

## 10. Existing tests that change

| Test                                              | Change                                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `e2e/calendar.spec.ts`, all five                  | Rewrite for the new page. Keep its seeded plan: it has every status. Keep the case "unlinked and reopens".             |
| `e2e/integrations.spec.ts`, "the calendar shows…" | No Week button and no region. Choose the day, read the card. Keep both checks that opening and reloading send nothing. |
| `e2e-pwa/shell.spec.ts`, "Updated in another tab" | Looks for an `h1` "Calendar". Make the `h1` the month and change the test to the page's `main` or its address.         |
| `e2e/home.spec.ts`, a tap on a day                | The address now has `?day=`.                                                                                           |
| `coach-note.test.ts`                              | The `skipped` field.                                                                                                   |
| `plan-calendar.test.ts`, `coach-road.test.ts`     | New fields in exact comparisons. Not one expected number may change.                                                   |

## 11. Traps

- Season plans count days in UTC and goal plans in the athlete's zone. Only `planDay` and the read model know which. Never compare with the browser's date.
- Session IDs contain colons. Use them in `data-` attributes and `Map`s, not in selectors, and make the `view-transition-name` from an index. Two equal names cancel the whole transition.
- `applyAthleteChange` moves the **planned** workout of the target day away. Done, skipped and held ones stay, and the day then has two.
- A swap can take a hard workout into the taper. That warns and is allowed (D1).
- The coach may recalculate between opening the Move sheet and choosing a day. The use case reads the newest plan, so show its refusal instead of assuming success, and close the sheet when `PlanRevised` or `PlanReplanned` arrives.
- `touch-action: none` on a bar would stop scrolling. Follow the prototype: block `touchmove` only once the hold has begun, with a listener that is not passive.
- `base.css` styles every `button`, `h1`, `h2`, `p` and `a`. Reset them inside the page.
- No literal colors in `.svelte` or `.ts` files; `color-tokens.test.ts` fails on them.
- `main.bleed > *` has `flex: none` and a side margin; the page's root must undo both.
- No explaining text on the page. The owner wants screens without it, and no form banner here either.
- `coach-evidence.test.ts` reads the rule IDs from the source text. Write each one out; never build it from parts.
- Ports 5173 and 4173 may be taken by another session. Use another port; never stop someone else's server.

## 12. Not in this plan

- Making the calendar the start page or a tab on phones. The page is built so that it could be; Home stays the start page.
- Changing a workout's length or swapping it for another workout. The AI advisor can do the second.
- Adding any workout from the Library to a day, and planning without a coach's plan.
- Writing to the Intervals.icu calendar.
- Swim and strength, until those sports exist.
- Several weeks at once: a holiday, illness, moving a whole week.

## 13. Progress

| Phase                           | Status      | Commit |
| ------------------------------- | ----------- | ------ |
| 1 The coach keeps your changes  | done        | `0f6774c` |
| 2 The data                      | done        | `995f0ed` |
| 3 Month and card                | done        | `6a4a251` |
| 4 Changing the plan             | done        | `807d35ca` |
| 5 Intervals.icu and cleaning up | done        | `221f1de8` |

Update this table and the Status line at the top with every phase.
