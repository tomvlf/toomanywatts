# Build "Blocks and rail": the activities page

Status: **implemented** on 2026-12-24. The new page lives at `/activities` (commit `cb9b16e`).
On 2026-12-25 the page was split from the single `ActivitiesTimeline.svelte` into `ActivitiesPage.svelte`
with `activities/` components (PeriodHead, ActivityBlocks, ActivityLog, ActivityRow, TimeRail, Sheet and the
Search, Numbers and Day dialogs); dialogs became history steps in `page.state`. The browser tests in
`e2e/activities.spec.ts` were repaired to match (they seed only after the app has opened `tmw`, and expect the
simulated activity in the list, the arrows landing on the newest day of the stepped-to period, and the Numbers
dialog showing the current period). On 2026-12-25 it moved onto the app's shared frame (`proposals/one-app`): one
typeface, the shared sheet, dates and numbers. Where this plan names Figtree files, a page dialog or the reader's
own date format, the frame wins.
Context: `analysis`, with small changes in `app-shell` (layout, tokens, credits). Branch: `analysis/activities-blocks-and-rail`.

> **Current revision:** the owner later changed `/activities` to open on a full List with an explicit
> List / Month / Year switch and no week view. Month days open activities or a day sheet directly.
> The current behavior and design rules in `docs/DESIGN.md` supersede the week-based details below;
> this document remains the historical implementation plan.

The owner picked prototype 11, "Blocks and rail". `/activities` becomes one page that answers two questions: how is
it going, and where is that old ride. Week, month and year totals are always on top and are also the switch. Every
activity is a block, as tall as it was long. Below the blocks lies everything you ever did, and a rail along the edge
takes you to any month.

![The prototype](prototype.webp)

**Source of truth, in this order**

1. This plan, for real data, missing data and the app's own frame.
2. The prototype at commit `95f5f11`: `docs/prototypes/activities/11-blocks-and-rail.html`, with `core.js` and
   `base.css` beside it. Open it in a browser. Options: `?state=quiet|new`. Its sizes, spacing and motion hold
   wherever this plan is silent.
3. `docs/DESIGN.md`. `AGENTS.md` always wins, also over this plan.

A difference from the prototype is allowed only if section 7 lists it. Put anything else you cannot do in your
hand-over as a question.

| File here                                         | What it is                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `activity-periods.ts`, `activity-periods.test.ts` | All date, block, list and rail arithmetic. Copy as they are to `analysis/domain/`. Tests pass.   |
| `bench.mjs`                                       | Times the drawing of section 5.4 on a slowed-down phone. Proof, not code to copy.                |
| `shots.mjs`                                       | Photographs the prototype: 44 pictures on 4 screens. `node …/shots.mjs <folder>`, 4 seconds.     |
| `prototype.webp`                                  | Eight of those pictures: the look to match. Swim and Strength in it are sample data (section 3). |

## 1. It is done when

1. `/activities` opens on this week, with the totals of this week, this month and this year in view.
2. A tap on a total shows that period in blocks. The arrows step one week, month or year.
3. Scrolling the list, dragging the rail and tapping a block always agree on the same day.
4. Every activity is in the list and can be opened, also undated and simulated ones.
5. Everything today's page can do still works: section 6.7 says where each part went.
6. Back from an activity returns to the same period and the same place in the list. Back closes a dialog.
7. No total looks complete when part of it was not measured. Missing values show `--`.
8. In a production build with the CPU slowed down 6 times, scrolling, dragging the rail and changing the period give no
   main-thread task over 50 ms with 1,000 activities. With 5,000, the middle of five runs stays under 50 ms.
9. It works with the keyboard alone, with reduced motion, at 360 px wide and in all nine color schemes.

## 2. Before you start

1. Make your own worktree and branch from `main`. Never edit the main checkout; other sessions use it.
2. `npm run route -- "activities page"`, then read `src/lib/contexts/analysis/CONTEXT.md` and only the
   `/activities` part of its `REFERENCE.md`.
3. Run `shots.mjs` and keep the pictures open while you build. Click through the prototype on a phone-sized window.

Read these first. Paths without a folder are under `src/lib/contexts/analysis/`.

| File                                                 | Why                                                             |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| `ui/ActivitiesPage.svelte`, `ui/activities/*`        | Today's page. Most of its parts are reused.                     |
| `application/queries/activity-calendar.ts`           | The only data source: `ActivityListItemDto`, `localDay`.        |
| `domain/activity-calendar.ts`                        | Day arithmetic without time zones.                              |
| `ui/activity/MapSheet.svelte`, `src/routes/base.css` | A full-bleed page with its own typeface and container queries.  |
| `src/lib/ui/css-color.ts`                            | Color tokens for a canvas, and redrawing after a scheme change. |
| `e2e/activities.spec.ts`                             | What must keep working, and how to seed activities.             |

Other plans touch the same places. `proposals/climbs-map-and-list` also adds a route to `bleed`, tokens to `base.css`
and a font. `proposals/compare-page` adds a menu item. Merge `main` before phases 2 and 5.

## 3. Facts about today

- The page has three separate views, List, Month and Year. **It has no week view and no week totals.**
- **Only rides and runs can come in**: Strava, Intervals.icu, FIT and GPX map to `ride` or `run`. Other sport IDs exist
  only in restored data, and must survive. The prototype's Swim and Strength are sample data.
- `ActivityListItemDto` has everything the page needs. No query, storage or migration changes.
- **Two kinds of time exist.** `movingSeconds` is null without a speed, so for many indoor workouts. `durationMinutes`
  is then still there. Today's month totals leave those workouts out; Home and the Calendar add `durationMinutes`.
- The app's frame is bigger than the prototype's: a 240 px sidebar from 700 px of window width, and on phones a bar of
  about 57 px on top and one at the bottom.
- FIT devices with an empty clock write 1989-12-31. One such file must not stretch the rail over 37 years.
- SvelteKit is 3.5: `pushState` is deprecated for `goto(url, { state, shallow: true })`, and `snapshot()` comes from
  `$app/navigation`.
- The prototype blocks a slowed-down phone for 367 ms on opening and 223 ms on switching to a year, with 36 months of
  activities. The approach of 5.4, measured with `bench.mjs` (390 × 844 at 3x, CPU 6 times slower):

| Our own work, middle and worst of 5 runs | 1,000 activities | 5,000 activities (15 years) |
| ---------------------------------------- | ---------------- | --------------------------- |
| Opening: rows                            | 19 and 22 ms     | 26 and 47 ms                |
| Opening: rail                            | 4 and 4 ms       | 7 and 8 ms                  |
| Scrolling                                | 11 and 12 ms     | 12 and 29 ms                |
| Dragging the rail over everything        | 13 and 27 ms     | 19 and 25 ms                |
| Changing to a year: layout               | 2 and 2 ms       | 2 and 3 ms                  |

With 1,000 activities the browser never reported a task over 50 ms. With 5,000 it did in 4 of 30 measurements: 51 and
61 ms while dragging, 52 ms while scrolling, and 106 ms once, on changing to a month. So 15 years on a slow phone is
close to the limit. `bench.mjs` is plain HTML, without Svelte and without reading the database: measure again in phases 3
and 5.

## 4. Decisions

Settled. If one turns out to be impossible, stop and report it with evidence.

| #   | Decision                                                                                                                              | Why                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| D1  | One `day` decides everything. Week, month and year are the ones around it.                                                            | Three periods can never contradict each other.                                                                    |
| D2  | Time is `movingSeconds`, else `durationMinutes`, else null. The page uses it everywhere: blocks, totals, rows, rail and numbers.      | A café stop is no training, and an indoor workout counts. Home may show a slightly higher week; leave Home alone. |
| D3  | Block height is always time.                                                                                                          | Kilometres of rides and runs cannot be added up fairly. Load per day stays in the year's Numbers.                 |
| D4  | Blocks are drawn on one canvas. Real buttons lie over it, one per column.                                                             | A year holds hundreds of blocks. Keyboard and screen reader get buttons.                                          |
| D5  | The list keeps every month's heading, at its exact height. Rows exist only near the screen.                                           | 5,000 rows are too heavy, and headings keep the whole history reachable.                                          |
| D6  | The page is full bleed, and the list scrolls inside it.                                                                               | The app's notices can stand above it, and nothing hides under a fixed header.                                     |
| D7  | The summary line opens a dialog, "Numbers": all totals, the split by kind and, for a year, today's month list and heatmap.            | Nothing of today's week, month and year information is lost, and the page stays clean.                            |
| D8  | Sort, columns and all filters move into Search. On wide screens its results are today's `ActivityTable`.                              | Those tools are for finding something. The page itself only switches sports.                                      |
| D9  | Colors for ride, run and "other". Any third sport is "other", with its own name in the list.                                          | Only rides and runs come in. Three colors can be told apart, also by color-blind people.                          |
| D10 | The sport buttons show only sports you have, and are hidden when there is one.                                                        | A legend of one says nothing.                                                                                     |
| D11 | The address keeps `unit` and `day`, as today's page keeps `view` and `day`. Search words, filters and hidden sports never go into it. | Back works, and AGENTS.md rule 1 holds.                                                                           |
| D12 | Home, the menu and its order stay as they are.                                                                                        | The owner has not decided what Home becomes. Do not decide it here.                                               |
| D13 | No comparison with last week or last year, and no route picture beside the blocks.                                                    | Neither is in the chosen prototype.                                                                               |

## 5. How it works

### 5.1 Data

Copy `activity-periods.ts` to `domain/activity-periods.ts`. The UI may not import domain, so
`application/queries/activity-calendar.ts` re-exports it, as it does for the day functions. Add there:

```ts
/** Minutes of an activity: moving time, else its whole duration; null when neither was measured (D2). */
export const activityMinutes = (item: ActivityListItemDto): number | null =>
	item.movingSeconds !== null ? item.movingSeconds / 60 : item.durationMinutes;

/** The dated activities as the period functions need them, in the same order: newest first. */
export const periodItems = (
	items: readonly ActivityListItemDto[],
	dayOf: (time: number) => CalendarDay
): PeriodItem[];
```

Compute days once per load, not per frame. Hidden sports are filtered out before `periodItems`.

Extend `ui/activities/month-summary.ts` with `periodSummary(items, period, dayOf)`. It returns `PeriodTotals`, the
active days and the `KindSummary` list for any period. Let `yearSummary` use the same adding code. Both take time from
`activityMinutes`, so 'moving time' there becomes 'time'.

**What counts**

| Activity          | List                               | Blocks                        | Totals, rail, count                |
| ----------------- | ---------------------------------- | ----------------------------- | ---------------------------------- |
| Normal            | yes                                | yes                           | yes                                |
| Without time      | yes, `--`                          | an outline of 4 px, no length | counted; time gets a `+`           |
| Simulated         | yes, with the tag "Simulated"      | no                            | no                                 |
| Without date      | at the very end, heading "No date" | no                            | no                                 |
| Dated after today | yes, on top                        | yes                           | yes; "Later" goes up to its period |

**Partial totals.** On the tabs and in the summary line, a total that misses a value gets a `+`: "5h 05m+", read out as
"at least 5h 05m". Time is missing when `activityMinutes` is null. Distance and climbing count as missing only for a
ride or run whose kind is not `indoor`, because an indoor workout has none to miss. If nothing was measured: `--`. An
empty period shows `0m` and "No activities". The Numbers dialog always gives the exact "3 of 4 measured".

### 5.2 The state

`View` is `{ unit, day, hold }`. All changes go through one function in `ActivitiesPage.svelte`.

| What happens                             | `unit`                      | `day`                                                 | `hold` | The list                       |
| ---------------------------------------- | --------------------------- | ----------------------------------------------------- | ------ | ------------------------------ |
| Open the page                            | from the address, else week | from the address, else today                          | false  | that day, or the top for today |
| Tap a total                              | that one                    | same                                                  | same   | stays                          |
| Earlier, Later                           | same                        | last day of `stepPeriod`, at most today or the newest | true   | goes to that day               |
| Tap a month in a year, a week in a month | `zoomIn`                    | `zoomIn`                                              | true   | goes to that day               |
| Tap a day in a week                      | same                        | same                                                  | same   | opens the activity, or 6.6     |
| Drag the rail, or a key on it            | same                        | `railDay` of the month                                | true   | goes to that day, at once      |
| Today                                    | same                        | today                                                 | false  | top                            |
| The reader scrolls                       | same                        | the day of the top row; today within 8 px of the top  | false  | is what moves                  |
| A sport is switched                      | same                        | same                                                  | same   | goes to the same day           |

`hold` exists because the list cannot always follow: an empty week has no rows, and the last month cannot scroll to the
top. While it is true, scroll events do not change `day`. It becomes false on what only a reader does: `wheel`,
`touchmove`, a key pressed in the list, or `pointerdown` on the list's scrollbar. Never clear it from a `scroll` event;
our own scrolling fires those too.

The top row is `itemAt(boxes, sizes, y)`, where `y` is the first uncovered place in the list plus half a row. Going to a
day is `offsetOf`. Both need no measuring.

**Address.** `/activities?unit=month&day=2026-10-31`; plain `/activities` for this week. Write it with
`goto(…, { replace: true, shallow: true })` **300 ms after the last change**, never per scroll event: Safari throws after
100 history changes in 30 seconds. Do not write while a dialog is open, since that would drop its `state`. Unknown values
fall back to week and today. Old links keep working: `view=month` and `view=year` become the unit with their `day`,
`view=list` opens this week, `metric` is ignored, and `cols` still sets the columns of 6.5.

**Back.** Use `snapshot()` with `id: 'activities'` for the scroll offset, hidden sports, search words, filters and sort.
The activities arrive after `restore`, so keep the value and apply it once the list has its height.

**Dialogs.** Open with `goto('', { state: { activitiesSheet: 'search' | 'numbers' | 'day' }, shallow: true })` and show
the dialog from `page.state`. Its own close button and Escape call `history.back()`. Add the field to `App.PageState` in
`src/app.d.ts`. So Back closes a dialog, and Back from an opened search result returns to the results.

### 5.3 The frame

Add `/activities` to `bleed` in `src/routes/+layout.svelte`. `main.bleed > *` gives children a side margin and no growth;
the page's root needs `flex: 1; min-height: 0; margin: 0`.

Below 900 px of **page** width (a container query, not the window):

```
head      title and three round buttons, totals, summary line      stays
body      position: relative; flex: 1; min-height: 0
  scroll  fills the body, overflow-y: auto                         padding on top: full stage + 28 px
  stage   on top of it, opaque                                     full height, shrinks to low while scrolling
  rail    right edge, from 10 px under the stage to the bottom
```

The scroller itself never changes size, so shrinking the stage causes no layout loop: its height is
`max(low, full - scrollTop)`. `scroll-padding-top` is `low + 28 px`, so a focused row is never covered. Give the list
enough room at the end for its oldest row to reach the top.

From 900 px the head and stage form a left panel over the full height, and the list stands beside it. Nothing shrinks.

### 5.4 Drawing

**Blocks.** `layoutBlocks` gives fractions; the canvas multiplies them. Colors come from `cssColors`, once per scheme
change. Draw all blocks of one color as one path with `roundRect`. Device pixel ratio at most 3.

- Changing period: each block that exists in both moves from its old place to its new one in 0.4 s, with the
  prototype's `--ease`. New ones fade in, old ones fade out in 0.2 s. A change during the movement starts from what is on
  the screen. With reduced motion, draw the end at once.
- Shrinking: redraw per frame at the new height; no animation.
- Same period, other day while scrolling: do not draw. Only the dark line moves.
- In a week, a block taller than 44 px shows its icon and main value. Those labels are HTML over the canvas, at most
  about 14. They fade in after the movement and hide while the stage is under 75% of its full height.

**List.** One `<section>` per box of `monthBoxes`, with that exact height and `contain: strict`. Rows are filled when a
section is within 600 px of the screen, and emptied when it leaves. Fill **at most one month per frame, the nearest
first**; `bench.mjs` shows it. Without that rule a dragged rail made a task of 76 ms. Never empty the month that holds the
focus.

**Rail.** Draw it once per load, sport switch or resize with `railMonths` and `railMarks`. They leave out years without
activities and thin out ticks and years for long histories. While scrolling only the `on` classes change.

If 5,000 activities are too slow in the real page, do this first: give `layoutBlocks` only the items of the period, found
through `monthBoxes`, and draw the blocks during a drag only when the finger rests for 100 ms.

Read `scrollTop` in the scroll event and do the work in one `requestAnimationFrame`. Never read layout after writing it.

## 6. The screen

Sizes are in the prototype's CSS; keep them. This section adds what the prototype does not settle. Every text on the
page is listed here. Do not add explanations.

### 6.1 Head

- `h1` "Activities". Round buttons: "Earlier week" / "Later week" (month, year), disabled at the first and last period
  with an activity, and "Search".
- Three totals, a group labelled "Period", with `aria-pressed`. Names: "This week", "Last week", else the dates; the
  month's name; the year. Make week names with `Intl.DateTimeFormat(…).formatRange`, so they follow the device's
  language. No year in the week name: the year stands beside it.
- Time: "45m", "5h 05m", from 100 hours "385h".
- Summary line: "70.6 km", "575 m up", "4 activities". It is one button, 36 px high, with a small chevron at its end
  and the name "Numbers". Leave out a value that nothing measured, if other values are there.
- After a button, a total or the rail changed the period, a hidden `aria-live="polite"` line names it with its time.
  Nothing is announced while scrolling.

### 6.2 Blocks

- Columns: weekdays; day numbers, one per button of `buttonSpans`; months, one letter below 900 px. Today's column is
  bold. An empty column is disabled.
- Button names: "Thursday 24 December, 2h 27m", "14 to 20 December, 6h 57m", "June, 38h 10m".
- The dark line under the blocks marks the days on screen (`hereSpan`). It is decoration for screen readers.
- One color per sport, and always a second sign: icon and name in the list, icons in a week.

### 6.3 The list

A region labelled "Activities"; several e2e tests find it by that name. Month headings are `h2`: "December", with the year
when it is not this year. Rows are links to `/activity/[id]`: day and weekday, `SportIcon` in a colored tile, title.
A day with two activities shows its number twice, as in the prototype.

| Below 900 px of page width                                                              | From 900 px                             |
| --------------------------------------------------------------------------------------- | --------------------------------------- |
| Under the title: time, or the kind if there is no distance. Right: distance, else time. | Columns, with the heads staying on top. |

**Columns depend on the width of the list**, because the app's sidebar takes 152 px more than the prototype's. With all
five of the prototype's columns a title would get about 100 px on a 1360 px window.

| List at least | Columns                              |
| ------------- | ------------------------------------ |
| any           | Distance, Time                       |
| 620 px        | + Climbing                           |
| 702 px        | + Load                               |
| 786 px        | + Power, before Load                 |
| 951 px        | + Speed and Heart rate, before Power |

This leaves at least 180 px for the title. The left panel is `clamp(340px, 37%, 40rem)` of the page. Runs show pace
under Speed (`formatPace`, unit as "/km"). Each value has a visually hidden name in front ("Time 2h 27m").

### 6.4 The rail

`role="slider"`, "Month", vertical, with `aria-valuetext` "October 2026". Arrow down is older, one month; Page Down a
year; Home and End the ends. While dragging, a bubble names the month. `touch-action: none` on the rail only.
"Today" floats over the list when it is scrolled more than one screen or the day is before this week.

### 6.5 Search

A `<dialog>`: full screen below 900 px, else centered and at most 76 rem wide. Focus starts in the field.

- Every word must occur in title, kind, sport, weekday, day number, month name or year: "june gravel", "fondo 2025".
  Extend `filterActivities`. Take the month and weekday names from 19 strings made once, not from a date formatter per
  activity.
- "Filters", closed at first: from, to, minimum and maximum distance, minimum climbing. Active ones show as
  removable chips, as today.
- Sort below 900 px: Newest, Oldest, Longest, Farthest, Most climbing, Highest load. Missing values last.
- Results below 900 px: the rows of 6.3 with their full date, 50 at a time. From 900 px: today's `ActivityTable`, with
  sortable columns, totals and "Columns". Column choice stays in `cols`.
- "12 activities". Nothing found: "No matches" and "Clear all". Simulated and undated activities can be found.

### 6.6 Numbers, and a day with more activities

**Numbers** has the period's name as its title, and Time, Distance, Climbing, Load and Active days, with "3 of 4 measured"
where values are missing. Then the split by kind. For a year `MonthList` takes the place of both, followed by
`YearHeatmap` with its Load, Time and Activities buttons and legend. A month there opens that month on the page, and a
day its week; both close the dialog. Load this dialog lazily.

**A day** with more than one activity opens a dialog with the date as its title and that day's rows. With one, the
activity opens directly.

### 6.7 Where today's parts go

| Today                             | New place                                                |
| --------------------------------- | -------------------------------------------------------- |
| List / Month / Year buttons       | The three totals                                         |
| List of all activities            | The list                                                 |
| Sorting, columns, totals row      | Search, from 900 px; sorting on every width              |
| Search, dates, distance, climbing | Search                                                   |
| Sport filter                      | Sport buttons above the list, and in the page for totals |
| Month list, split by kind         | Numbers of a year; split by kind also for week and month |
| Year heatmap, metric, legend      | Numbers of a year                                        |
| "Totals per month" table          | Gone: the month list has the same numbers and more       |
| Load per month and year           | Numbers                                                  |

### 6.8 Other states

| State                   | What shows                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reading                 | Title and "Reading activities..." (`role="status"`). No zeros and no empty blocks.                                                                                |
| Cannot read             | Title and the error (`role="alert"`) with "Try again"                                                                                                             |
| No activities at all    | "Your first activity goes here", with the links "Record one" (`/player`), "Import files" (`/settings#import`) and "Connect Intervals.icu" (`/settings#intervals`) |
| Empty period            | "No activities"; empty stage; the list below stays                                                                                                                |
| All sports switched off | "No activities" in list and totals; the sport buttons stay                                                                                                        |
| New activities analyzed | Read again on `AnalysisQueueDrained`, as today. Keep unit, day, hidden sports and place in the list                                                               |
| Midnight passes         | Work out today again when the page becomes visible                                                                                                                |

### 6.9 Colors and type

Figtree, self-hosted (`@fontsource-variable/figtree`, OFL-1.1), added as Albert Sans was in `9760cf5`: package, credits,
its own line in `globPatterns`. It loads only on this page. `vite.config.ts` has a code owner; say so in the PR.

The page uses the app's own tokens for everything but the sports: `--color-surface` as background, `--color-text-strong`,
`--color-muted`, `--color-border`, `--color-surface-sunken` for round buttons and hover. The pressed total, the Today
button, the bubble and the dark line are `--color-text-strong`, with `--color-surface` as text on them.

New tokens in `base.css`, with the dark set for the dark schemes in `schemes.css`:

| Token `--color-activities-…` | Light     | Dark      | For                               |
| ---------------------------- | --------- | --------- | --------------------------------- |
| `ride`                       | `#c97600` | `#cc7f00` | Blocks, icon tiles, sport buttons |
| `run`                        | `#ec3f76` | `#ee4f7f` | same                              |
| `other`                      | `#0a90a4` | `#1097a9` | same, every other sport           |
| `ink`                        | `#14181c` | `#14181c` | Icon and value on those three     |

They are a little darker than in the prototype, whose orange has 2.45 : 1 on white; charts here need 3 : 1. All six pass
the check for color-blind vision and have at least 3 : 1 on every scheme they are for. The ink on them has at least
4.5 : 1. Nobody has seen the dark set on a screen yet.

## 7. Allowed differences from the prototype

1. The app's own top bar, tab bar and sidebar. On a 360 × 640 phone at least two whole rows must stay visible.
2. Sports: two and "other" instead of four; hidden with one (D9, D10). Slightly darker colors (6.9).
3. Fewer columns on normal laptops (6.3).
4. The summary line opens Numbers and is 36 instead of 30 px high.
5. A `+` on partial totals. "Simulated", "No date" and outlined blocks.
6. A thinner rail for long histories. Page Up and Page Down.
7. Filters, sort and the table in Search.
8. Activities and days open the app's own pages and dialogs, not the prototype's sheets.
9. Dark colors.

## 8. Phases

Each phase leaves the app working and ends with one commit. Per step run only `npx vitest related <files> --run` and the
browser tests of what you touched. The new page lives beside the old one, unlinked, until phase 5 swaps them.

### Phase 1: the arithmetic

**1.1 Periods, blocks, list, rail (S).** Copy `activity-periods.ts` and its test to `domain/`. Re-export from
`application/queries/activity-calendar.ts`. The 17 tests pass unchanged.

**1.2 Time and items (S).** `activityMinutes` and `periodItems` with tests: no speed, neither time, undated left out,
an activity just before and after local midnight.

**1.3 Totals of any period (M).** `periodSummary` in `month-summary.ts`. Tests: a week over New Year; a simulation left
out; an indoor ride without distance is not missing, an outdoor one is; nothing measured is null, not 0. Update the
expectations of `month-summary.test.ts` for D2 and nothing else.

**1.4 Words (S).** `ui/activities/labels.ts` and test: period names, times, `+`, button names. Pass the locale and today
in as arguments, so the tests do not depend on the machine.

Verified when: `CTX=analysis npm run test:unit:ctx` and `npm run test:agentic` pass.

### Phase 2: look and frame

**2.1 Tokens and font (S).** Section 6.9. Extend `tests/agentic/color-schemes.test.ts`: the three sports on
`--color-surface` at 3 : 1, `ink` on the three at 4.5 : 1, `--color-surface` on `--color-text-strong` at 4.5 : 1, in every
scheme.

**2.2 A page to build on (S).** `ui/activities/ActivitiesTimeline.svelte` with the frame of 5.3, loading, error and empty
states, on a temporary route `/activities/next`. Delete that route in phase 5. No link leads there.

### Phase 3: the page

**3.1 The list (M).** `ActivityLog.svelte`, `ActivityRow.svelte`. Rows by month (5.4), columns by width, "No date" at the
end. Test in the browser with 5,000 seeded activities: the oldest one can be reached with End on the rail and opened.

**3.2 The blocks (M).** `ActivityBlocks.svelte`, `blocks-canvas.ts`. Keep the mixing of two layouts pure and test it in
Node: a block in both, a new one, a removed one, a change halfway.

**3.3 The head and the state (M).** `PeriodTabs.svelte` and the table of 5.2. Test every line of that table in the browser.

**3.4 The rail (S).** `TimeRail.svelte`: drag, keys, bubble, Today.

Verified when: pictures at 390 × 844, 360 × 640, 1360 × 850 and 1720 × 950 match those of `shots.mjs`, apart from section
7; and a production build with 5,000 activities meets point 8 of section 1. Write the measured times in the commit.

### Phase 4: the dialogs

**4.1 Search (M).** `SearchDialog.svelte`, and the date words in `activity-list.ts`. `ActivityTable.svelte` stays as it is.

**4.2 Numbers (M).** `NumbersDialog.svelte` with `MonthList.svelte` and `YearHeatmap.svelte`. Feed both with the time of
D2, so they agree with the blocks.

**4.3 A day (S).** `DayDialog.svelte`.

Test: Back and Escape close each dialog and return the focus; Back from a result returns to the same results.

### Phase 5: swap

**5.1 The route (M).** `ActivitiesPage.svelte` becomes the new page. Remove `/activities/next` and code that nothing uses.
Keep `SportIcon.svelte`: `RideStartForm.svelte` uses it too. Old addresses (5.2) work.

**5.2 Browser tests (M).** Rewrite `e2e/activities.spec.ts`. Keep what its five tests protect:

- each kind of ride and run has its own named icon;
- a missing load shows `--`, without an explanation;
- a simulation is labelled and not counted;
- totals say what was not measured;
- the heatmap fits at 320, 390 and 1440 px, and a tap between cells picks the nearest day;
- nothing scrolls sideways at 360 px.

Add: the week over New Year, Back to the same place, the keyboard alone, reduced motion, and an activity from 1989.
These other tests open this page and need a look:

| Test                                                                                  | Why                                                                                      |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `e2e/analysis.spec.ts` (two places)                                                   | One counts `tbody tr`; one opens the first link of the region "Activities"               |
| `e2e/app-shell.spec.ts` (`importTrack`, and "each scheme draws one background motif") | The motif test uses `/activities`, which is now full bleed and has none: use `/calendar` |
| `e2e/integrations.spec.ts`                                                            | Finds an imported activity by its link                                                   |
| `e2e-pwa/tiles.spec.ts`                                                               | Opens the first link; runs only with `npm run test:e2e:pwa`                              |

**5.3 Documents (S).** `docs/DESIGN.md`: a section "Blocks and rail: the activities page" after "The bottle", in the
same form: Layout, What differs, What stays the same. It differs from rule 1 (blocks and totals first, the list is the
table) and rule 2 (no customize drawer; Search and Numbers). Add `/activities` to the analysis row of "Rules by context".
Update the `/activities` part of `REFERENCE.md`.

**5.4 Everything (S).** `npm run check`, all of `npm run test:e2e`, and `npm run test:e2e:pwa` after a fresh build. Raise
the analysis floor in `tests/coverage.json` if coverage went up. It has a code owner.

Do not push or merge without the owner's yes.

## 9. Check by hand

- On a real phone: drag the rail with a thumb, flick the list, turn the phone.
- One light and one dark scheme. Can you tell a ride from a run in a year?
- With a screen reader: totals, a column, headings from month to month, the rail.
- Only the keyboard: Tab to a row far down, open it, go back. Is the focus still useful?
- An account with one activity, one with 15 years, and one with none.

## 10. What can go wrong

| Risk                                                         | What to do                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Day and list chase each other                                | Only 5.2 changes `day`. A scroll event never clears `hold`.                                       |
| Svelte makes rows slower than measured                       | Fill half a month per frame. Do not go back to all rows at once.                                  |
| Reading 5,000 activities is itself a long task               | Measure it apart. It is today's behavior; report it instead of changing the query here.           |
| A momentum scroll on a phone goes on after a tap on a total  | Its `touchmove` came before the tap, so `hold` stays. Test it on a real phone.                    |
| The place in the list is wrong after Back                    | `restore` runs before the activities are there (5.2).                                             |
| A sticky head or 125% text size breaks the known row heights | Heights are in `rem`-based CSS variables; pass the same numbers to `Sizes`, read once per resize. |

## 11. Open questions for the owner

Neither stops the work. The plan follows the answer in brackets.

1. Should this become the first page, and what happens to Home then? (Home stays first.)
2. Should the last ride's route fill the empty space beside this week's blocks? (No.)
