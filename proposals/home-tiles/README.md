# Build "Tiles" as the home page

Status: **built** (35619ba6, 2026-12-24). Written on 2026-12-24 against `main` at 4d7c582.
Related contexts: `app-shell` (the page), `coaching` (week strip, poster tile), `analysis` (bottle, map),
`workouts` (landscape, Library preset).

The owner picked prototype 10, **Tiles**, for `/`. Every tile is a drawing the app already has, and opens the
page it comes from. This plan maps it onto real data. It does not redesign anything.

**Source of truth, in this order**

1. The prototype: `docs/prototypes/home/10-tiles.html`. Open it in a browser, no server needed.
   `?state=ready|warn|held|done|rest|missed|goal|bare|new` and `?scheme=brand|sage|paper|slate|charcoal|dusk|volt|graphite|plum`.
   `docs/prototypes/home/tiles.html` shows all of them on one page.
2. This plan, for what the prototype cannot answer: real data, missing data, failures.
3. `docs/DESIGN.md` and `AGENTS.md`. AGENTS.md always wins.

## 1. The result

`/` answers one question: what is there for me today? It is done when:

1. The Today tile says the same as today's card on `/coach`, in every state of section 5.
2. Start is one tap, and `/player` accepts the session it is given.
3. At 390 × 844 everything is on one screen. At 360 × 640 the button is, and the page scrolls at most about 50 px.
4. All nine schemes pass AA, everything works by keyboard, and nothing scrolls sideways at 360 px.
5. A tile that cannot be read says so, and the others still work.
6. At 6× slower CPU no main-thread task of the page passes 50 ms.
7. Home saves nothing but the coach's check of the day (section 10) and makes no network request.

## 2. Facts about today

Read from the code; the first one was not reproduced in a browser.

- **Home can offer a session the coach holds back.** `src/routes/+page.svelte` takes the first session with
  status `planned`. The coach's decision may still be "no session" (for example too few recent rides). Start
  then opens `/player`, which refuses: "This session is no longer today's recommendation." D1 fixes it.
- **A past session without a recording stays `planned`.** It becomes `missed` only when the athlete says so, or
  after a day of grace when they declared their recordings complete (`InferMissedSessions`). Goal-directed plans never
  mark a session missed: both use cases refuse them. So "missed" and "not recorded" are two different things.
- **Another ride on the same day already counts.** `pairSessions` links an activity to the open session of that
  day and sport, whatever workout it was. "Change" therefore needs no write to the plan.
- `WeekStrip` draws a past open session as a normal bar, as if it were still to come.
- Coach weeks start on the plan's own weekday; Calendar and Home weeks start on Monday.
- Home names form in TSB bands (`formWord`), Athlete in shares of fitness (`formStatus`). They can disagree.
- The phone layout has a 58 px top bar and a 57 px tab bar. The prototype has both.

## 3. Decisions

Settled. If one turns out to be impossible, stop and report it with evidence.

| #   | Decision                                                                                                                                 | Why                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| D1  | Today follows the coach's card: `coachOverview()`, then `coachRoad(overview)`, then `road.card`. Never pick a session from the calendar. | Home, Coach and the player then agree.                                                                                |
| D2  | Home changes no plan. `coachOverview()` may append its daily decision to the audit, as it does on `/coach` and `/player` today.          | The first screen should not change a plan.                                                                            |
| D3  | Change, Pick one, Ride easy and Ride anyway open `/library`, preset through `page.state`, never the URL.                                 | The Library is the app's picker for time and effort; AGENTS.md rule 1 keeps training data out of URLs.                |
| D4  | The landscape follows the coach's word: `hard` is the climb, `easy` and `long` the fields. The forest is for a day without a plan.       | The picture must not contradict the title. A sweet spot ride is "Medium" in the Library but "Hard ride" at the coach. |
| D5  | The week is Monday to Sunday from `planCalendar`; each day's session comes from the road, by date.                                       | Works without a plan, and the kinds match Coach.                                                                      |
| D6  | Two marks: `×` in a ring for `missed`, `?` in a ring with `--` for nothing recorded.                                                     | Section 2: absence proves nothing, and missing values show `--`.                                                      |
| D7  | The marks go into the shared `WeekStrip`, so Coach gets them too.                                                                        | One strip, one meaning.                                                                                               |
| D8  | No red, no "you missed", no make-up offer, no banner.                                                                                    | The coach never moves missed load; Home must not suggest it.                                                          |
| D9  | Words for form come from `formStatus`. Remove `formWord` and `goalCountdown` when nothing uses them.                                     | Same word on Home and Athlete.                                                                                        |
| D10 | A check's warning shows under the workout, with `dayNote`, as on Coach.                                                                  | In goal plans checks only warn, and Start on Home skips the Coach page.                                               |
| D11 | Pictures keep their fixed tokens in every scheme; week, map, page and navigation follow the scheme.                                      | `docs/DESIGN.md`, "Color".                                                                                            |
| D12 | System font.                                                                                                                             | The owner asked to match the app.                                                                                     |
| D13 | The streak leaves Home. `weekStreak` stays in the domain.                                                                                | It is on none of the prototypes. See section 10.                                                                      |
| D14 | The route composes the tiles; each lives in the context that owns its drawing.                                                           | `boundaries.test.ts` forbids one context's UI importing another's.                                                    |

## 4. Where the code goes

| File                                           | What                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/routes/+page.svelte`                      | Reads, `setBleed(true)` and off on leaving, composes the tiles. Replaces the banner. |
| `src/routes/home-ride.ts`                      | Loads the last activity's route and land (section 6).                                |
| `app-shell/application/queries/home.ts` + test | Pure: `homeToday`, `homeWeek`, `lastActivity`.                                       |
| `app-shell/ui/home/HomeTiles.svelte`           | The grid only; one snippet per tile.                                                 |
| `app-shell/ui/home/HomeDashboard.svelte`       | Delete.                                                                              |
| `workouts/ui/library/EffortScene.svelte`       | A landscape for a box, with `road` on or off, from `scenes.ts`.                      |
| `workouts/ui/library/TodayTile.svelte`         | Landscape, words, buttons. Takes plain props, knows no coach types.                  |
| `coaching/ui/road/WeekStrip.svelte`            | Existing; gets the marks and an optional goal flag.                                  |
| `coaching/ui/posters/PosterTile.svelte`        | The `.poster` button cut out of `PlanSetup.svelte`; both use it.                     |
| `analysis/ui/athlete/FormTile.svelte`          | `Bottle` and its scene from `bottle.ts`.                                             |
| `analysis/ui/activity/RideTile.svelte`         | Canvas with `drawLand` and `drawRoute` from `sheet-map.ts`.                          |
| `src/lib/ui/Sheet.svelte`                      | Moved from `analysis/ui/athlete/`, as DESIGN.md rule 2 asks.                         |

Paths without `src/` are under `src/lib/contexts/`. Do not import `docs/prototypes/home/app.js`: it is a bundle
of these same sources, made for the prototype.

## 5. The tiles

### 5.1 Today

First match wins. `card` is `road.card`; `Ride` stands for the sport's own label (`sportLabel`), so a runner reads
"Run now".

| When                   | Title           | Line                   | Buttons                                      | Landscape                    |
| ---------------------- | --------------- | ---------------------- | -------------------------------------------- | ---------------------------- |
| no plan, no activities | Your first ride | No plan needed         | **Ride now**, Pick one                       | fields                       |
| no plan                | Free day        |                        | **Ride now**, Pick one                       | forest                       |
| `ride`                 | `card.title`    | `card.big`, `card.sub` | **Start**, Change                            | climb if `hard`, else fields |
| `done`                 | Done            | `card.big`             | **See the ride**; none without `recordingId` | as the session was           |
| `held`                 | Not today       | the text of `dayNote`  | **Ride easy**, Why                           | fields                       |
| `rest`                 | Rest day        | `card.sub`             | Ride anyway (outlined)                       | fields without a road        |
| `not-started`          | `card.title`    | `card.sub`             | Ride anyway (outlined)                       | fields without a road        |
| `goal-day`             | Goal day        | the goal's name        | **Ride now**                                 | climb                        |
| `over`                 | Season done     | `card.sub`             | **New goal**                                 | climb                        |

- `h1` is the small line: "Today", or "Welcome" on the first visit. The title is an `h2`.
- `card.sub` for `rest` starts with "Next: "; the prototype's "Tomorrow: long ride" is sample text. Keep the app's.
- Targets: Start → `/player` with `state: { plannedSession: { planId, plannedSessionId: card.sessionId } }`.
  Ride now → `/player`. See the ride → `/activity/[id]`. Why and New goal → `/coach`.
- Library presets: Change → today's sport, `hard` or `easy`, `session.minutes`. Ride easy and Ride anyway → the
  sport, `easy`, 60. Pick one → the last activity's sport, `medium`, 60.
- In state `ride`, a `dayNote` with tone `warn` adds one line with the warning sign. Tones `ok` and `muted` show nothing.
- `dayNote` needs `readAthleteInputs().wellness` and, for a goal-directed plan,
  `readGoalWarnings(plan.id, plan.revision)`. Without an evaluation of today, Home runs it
  (`evaluateGoalWarnings`, one audit row per plan revision and day; section 10).
  If either read fails, pass `checksFailed: true`; never drop a warning silently.
- The words stay above the landscape. Measure where they end and draw from there, as `landscape()` does in the
  prototype. Leave the flag out when under 40 px of rise is left, and the easy scene's cloud always.

### 5.2 This week

- Header: "This week", a link to `/calendar`. Right: `1 h 02 of 5 h 45` from the calendar week's `done.minutes` and
  `planned.minutes`. Without planned sessions only the done time. Unknown time is `--`.
- `homeWeek(calendarWeek, road | null)` gives seven `RoadDay`s, Monday first.

| Day                                                     | Mark                   | Under it            | Spoken                        | A tap opens                          |
| ------------------------------------------------------- | ---------------------- | ------------------- | ----------------------------- | ------------------------------------ |
| done, planned or not                                    | check in a filled ring | ridden time         | "…, done, 1:02"               | the activity; `/calendar` if several |
| `planned`, today or later                               | bar, height by minutes | planned time        | "easy ride, 1:00"             | the workout                          |
| `planned`, before today                                 | `?` in a ring          | `--`                | "easy ride, nothing recorded" | the sheet below                      |
| `missed`                                                | `×` in a ring          | planned time, muted | "easy ride, missed"           | `/calendar`                          |
| held: `withheld`, or today while `card.state` is `held` | hollow bar             | planned time        | "hard ride, held back"        | `/coach`                             |
| goal day without a session                              | flag                   | Goal                | "goal day"                    | `/coach`                             |
| nothing, with a plan                                    |                        | Rest                | "rest"                        | `/calendar`                          |
| nothing, no plan                                        |                        |                     | "no activity"                 | `/calendar`                          |

An activity today with a still-open session keeps the check only once the coach has paired it.

**Sheet of an unrecorded day.** Title: the weekday. The workout's title and time, "Nothing recorded", then
**Import the ride** → `/settings#import`. For a legacy plan also "I missed it" →
`/coach` with its existing "Missed sessions" sheet open. A goal-directed plan has no such sheet: leave the button
out. Home does not mark anything itself.

### 5.3 Form, goal, last ride

- **Form** → `/athlete`. Series: `combinedProgress()`, `pmc[0].days`, as on Athlete. Word: `formStatus(last)`. Second line:
  `Form ` and `showNumber(tsb)`. Fill: `bottleFill`. Size: `bottleSize(last, fittestEnd(monthEnds(…)))`. Scene: track
  when the last activity is a run, else forest. No series: "No load yet", "Import rides", empty bottle →
  `/settings#import`.
- **Goal** → `/coach`. Art: `posterFor(posterGoals(goalTemplates()), plan.goalTemplateId)`, with the same fallback as
  `/coach`; move that rule into `poster.ts` so it exists once. Name: `plan.goal.name`, at most two lines. Below:
  "73 days", "Tomorrow", "Today", or "Done" once past. No plan: Gran fondo art, "Got a goal?", "Make a plan".
- **Last ride** → `/activity/[id]`. The newest activity that is not simulated and has a date, any sport. Label:
  Today, Yesterday, the weekday within six days, else "12 Dec". Right: distance in km, else time, else `--`. Without
  a route: the sport's icon on plain ground.
- **First visit**: the week tile becomes "Workouts" with the Library's four effort pictures (preset: that effort, 60),
  the goal tile takes two rows and the last ride is absent.

## 6. Loading, failures, speed

- The grid has fixed rows, so nothing jumps. While loading, a tile is an empty surface in its final place; one
  visually hidden `role="status"` says "Loading…".
- Read in this order: overview and road, calendar and activities together (first paint of Today, week, goal);
  then `combinedProgress`; last the route.
- Each tile fails alone: its picture stays out, it says `--`, and one `role="alert"` line above the grid names the cause,
  as today ("Couldn't read your plan. …"). A failed plan read is never shown as "Free day" or "Your first ride".
- **Route**: cut `loadRoute(activityId)` out of `load-activity.ts` (track, `openActivityStreams`, `trackOnTimeline`,
  `sheetSeries`, `planeFrame`, `routePlane`) and use it in both places. Draw the route first; the land comes from the
  worker (`streams.land`) and is added when ready. The streams run in the kept worker that the activity page also uses. Import this lazily, after the
  first paint. Never use map tiles here: that would be a network request from the first screen.
- Redraw the canvas on resize and on `onColorSchemeChange`.
- Reload on `SessionSaved`, `PlanAdapted`, `PlanReplanned` and `PlanEvidenceRefreshed`, as `/coach` does, and when the page
  becomes visible on another day than it was drawn for.

## 7. Layout

Take sizes from the prototype's `<style>`. Changes for the app:

- Container queries on the page's root instead of `min-width: 900px`: wide from 43.25 rem of page width. The
  small-phone rules become a height query (page under 36 rem high), so the root needs `container-type: size`.
- The page root is `flex: 1; min-height: 0; margin-inline: 0; overflow-y: auto`.
- Phone: Today, week, then the bottle over two rows beside goal and last ride. Wide: Today, form, goal; below them week
  and last ride.
- In a low window on its side (at most 480 px high) the page scrolls; Today comes first.
- Focus ring `--color-focus` on surfaces, the picture's ink on pictures.
- Nothing moves by itself. The bottle does not fill on opening.

## 8. Contracts

```ts
// app-shell/application/queries/home.ts. Pure; every date comes in, none is read from the clock.
export type HomeScene = Readonly<{ id: 'easy' | 'medium' | 'hard'; road: boolean }>;
export type HomeAction = Readonly<
	{ label: string } & (
		| { kind: 'start'; planId: ID; plannedSessionId: ID }
		| { kind: 'ride' }
		| { kind: 'activity'; id: ID }
		| { kind: 'library'; preset: LibraryPreset }
		| { kind: 'coach' }
	)
>;
export type HomeToday = Readonly<{
	kicker: 'Today' | 'Welcome';
	title: string;
	line: string;
	/** A check's warning beside a session that is still offered. */
	warning: string | null;
	scene: HomeScene;
	/** Filled; null on a day whose only action is the quiet one. */
	main: HomeAction | null;
	quiet: HomeAction | null;
}>;
export const homeToday: (input: {
	day: CoachDay | null;
	note: CoachNote | null;
	last: ActivityListItemDto | null;
}) => HomeToday;
export const homeWeek: (week: PlanCalendarWeek, road: RoadOverview | null) => readonly RoadDay[];
export const lastActivity: (items: readonly ActivityListItemDto[]) => ActivityListItemDto | null;

// src/app.d.ts, PageState
library?: { sport: SportId; feel: 'easy' | 'medium' | 'hard' | 'all-out'; minutes: number };
coachSheet?: 'missed';
```

`LibraryPreset` is that `library` state; publish the type from `workouts/application/dto.ts`. `LibraryPage` reads it once
on opening. Without it, it opens as now. `minutes` is rounded to the slider's own steps
and range (20 to 180, by 5).

`WeekStrip` needs today's date to tell an open past day from a coming one: add a prop `today: string`, and take
`days` instead of a whole `RoadWeek` so Home can pass its own seven. Keep its selected state for Coach.

## 9. Steps

Own worktree and branch from `main`. One commit per phase. Ask before pushing. Run `npm run route -- "home page tiles"` and
read the four `CONTEXT.md` files first.

1. **Shared parts, nothing new to see.** `Sheet` to `src/lib/ui/`, `PosterTile` out of `PlanSetup`, `EffortScene`, `loadRoute`
   out of `load-activity.ts`, the poster fallback rule into `poster.ts`.
   Check: impacted unit tests, `e2e/coaching.spec.ts`, `goal-plan.spec.ts`, `activity-detail.spec.ts`.
2. **Week marks.** `WeekStrip` with `days`, `today`, `?`, `×` and the flag; Coach uses it.
   Check: `e2e/coach-road.spec.ts` with a past open, a missed and a held day.
3. **`home.ts`** with a test for every row of 5.1 and 5.2, both planning modes, and a run plan.
4. **The page**: grid, Today, week, form, goal. Delete `HomeDashboard`, the banner and unused queries and tokens.
5. **Presets**: Library reads `page.state.library`, Coach opens the missed sheet from `page.state.coachSheet`.
6. **Last ride**: route, then land. Measure at 6× slower CPU and write the numbers in the hand-over.
7. **Finish.** `docs/DESIGN.md` (below), the four `CONTEXT.md` files, coverage floors up where they rose,
   photographs of all states at 390 × 844, 360 × 640 and 1392 × 850 in Sage and Slate, beside the prototype.
   Then `npm run check`.

**Existing tests that will break and must be rewritten, not removed**: `e2e/workouts.spec.ts` (link "Browse
workouts") and `e2e/app-shell.spec.ts` ("Home shows form from every sport's load added up"; it also expects the `h1`
"Today", which is "Welcome" on an empty app).

**New e2e, in `e2e/home.spec.ts`**: Start reaches the cockpit without the "no longer today's recommendation" message;
a held day has no Start; a past day without a recording shows `?` and never the word "missed"; an unreadable plan
shows the alert and not "Free day"; Change opens the Library on today's length; no request leaves the app.

**Contrast** (`color-schemes.test.ts`): ink on every sky, `--poster-paper` on every `ground-3`, `--athlete-ink` on hill,
ground and road are there already. Add `--color-text` and `--color-muted` on the 12% tint of today's cell.

**DESIGN.md**: add Home to the table in "The look" and "Rules by context", and one exception to "no grid of equal
tiles" and "no dashboard of tiles": Home, whose tiles differ in size and are each another page's own picture with that
page's own data. Remove "as the home page does" from rule 7 only if it is no longer true.

**Overlap**: `riding/record-cockpit` changes `/player` and `base.css`, `analysis/activities-blocks-and-rail` changes
`color-schemes.test.ts`. Check whether they are merged, and rebase before phase 4.

## 10. Answered by the owner

On 2026-12-24:

1. **Streak**: it leaves Home. The calculation stays in the code (D13).
2. **Coach's week strip** gets `?` and `×` too (D7).
3. **The daily check**: Home runs it itself, because Start on Home skips the Coach page.

Not asked separately, so keep the default: on a hard day in a Gran fondo plan two tiles are orange, because the
app uses the same colors for both.
