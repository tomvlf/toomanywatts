# Library page: Time and legs, with the Just type search

Status: **built** (2026-12-24). Written on 2026-12-23 against `main` at c9fe5e4. Changed the same day: the
owner asked for landscapes behind the four efforts, in the style of the coach's posters (D14, D17, D18).
Related contexts: `workouts` (most of the work), `riding` and `analysis` (step 6.1), `persistence`
(step 7.1), `app-shell` (layout, credits).

The owner chose prototype 1, **Time and legs**, from ten designs, plus the search of prototype 9,
**Just type**, behind a button. This plan holds every decision needed to build it. Where it is
silent, copy the prototype.

The effort is a landscape: Easy a flat road, Medium a single track through a forest, Hard a steady
climb, All out a wall between snowy peaks. The road through it is the time slider.

## 1. The result

`/library` asks two things: how long, and how hard. It answers with one good workout and a Start
button, and more to choose from below. A search button finds a workout the rider already has in mind
("3x12 sweet spot", "45 min vo2"). A second button holds the rider's own list: ridden lately, saved,
made by them.

It is done when:

1. From `/library`, a rider reaches the cockpit with a fitting workout in at most three taps: one on
   time or effort, one on Start, and one spare.
2. `reference.mjs` and the app give the same answers for every line of `expected.txt`.
3. `/workouts` no longer exists as a second list, and old links still land somewhere useful.
4. At 360 px nothing scrolls sideways, everything works by keyboard, and text meets AA in all schemes.
5. On a phone simulated at 6× slower CPU, one move of the time slider and one change of effort each
   take under 50 ms.

## 2. Read first

| What                                   | Where                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Project rules                          | `AGENTS.md`, `docs/DESIGN.md`, `src/lib/contexts/workouts/CONTEXT.md`                                                                |
| The design to follow                   | `docs/prototypes/library/1-time-and-legs.html` (open it in a browser, no server needed)                                              |
| The search to follow                   | `docs/prototypes/library/9-just-type.html`                                                                                           |
| Shared prototype code                  | `docs/prototypes/library/core.js`, `base.css`                                                                                        |
| The four landscapes to port            | `docs/prototypes/library/scenes.js`                                                                                                  |
| The coach's poster code they build on  | `src/lib/contexts/coaching/ui/posters/`: `shapes.ts`, `Shapes.svelte`, and `PosterScene.svelte` for the moving hill                  |
| Naming algorithm to port               | `docs/prototypes/library/data.build.mjs`: `flatten`, `fold`, `describe`, `code`                                                      |
| Exact rules for choosing and searching | [reference.mjs](reference.mjs), and its answers in [expected.txt](expected.txt)                                                      |
| Precedent for a page with its own look | the activity page: "Map and sheet" in `docs/DESIGN.md`, `--color-sheet-*` in `src/routes/base.css` and `schemes.css`, commit 9760cf5 |

If prototype and `reference.mjs` disagree, `reference.mjs` wins. It fixes mistakes found in the
prototype's search (section 4, D11).

Work in your own worktree (`git worktree add ../tmw-library -b workouts/time-and-legs main`). Never
switch branches in the main checkout. One commit per phase. Do not push without the owner's yes.

## 3. Facts about today

Measured on the real library, so you do not have to measure again.

- 4,082 library workouts: 4,063 rides and 19 runs. **613 are exact copies** of another one (same
  sport, same steps), which leaves 3,469.
- Titles are poor: 2,406 of the 4,082 share their title with another workout, and many titles are
  wrong about the content ("Mixed 2x40s" is a 2 × 10 min sweet spot ride).
- `index.json.gz` is 105 KiB now. With the fields of step 1.2 it is **193 KiB**, measured with the
  build's own compressor. The drawings (`outline`) are 70 KiB of that.
- Loading at 6× slower CPU: unzip 44–51 ms, parse 17–22, decode 14–19, choose 2–4. Before the change
  33–41, 13–16, 10–11, 2. **No worker is needed**, and no single step passes about 50 ms.
- One search takes about 1.5 ms on a desktop.
- New titles do not disturb Intervals.icu: uploads carry activities, never workout titles. The AI
  tool `workoutCatalog` does send titles when the owner asks the advisor something; it only gains.

## 4. Decisions

Settled. Do not reopen them; if one turns out to be impossible, stop and report it with evidence.

| #   | Decision                                                                                                                                                                                                                                                                                                                        | Why                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Names are made once, at index build, in a pure module in `src/lib/formats/`.                                                                                                                                                                                                                                                    | The page stays light, and every screen can use them.                                                                                                                      |
| D2  | Two names. `name` is short, for the library, where the effort stands beside it: "3 × 12 min". `title` is complete, for every other screen: "Sweet spot 3 × 12 min".                                                                                                                                                             | Calendar, Coach and Home show a title alone.                                                                                                                              |
| D3  | Keep every ID. A copy stays in the index with `copyOf`; only the library page hides it.                                                                                                                                                                                                                                         | Plans and past rides point at these IDs, and `library.get` returns null for an ID that is not in the index.                                                               |
| D4  | Calibrate with the **original** title, rename afterwards.                                                                                                                                                                                                                                                                       | `emphasisOf` reads "FTP test" from the title.                                                                                                                             |
| D5  | A workout opened before this change keeps its stored name on other screens. The detail page prefers the title from the index.                                                                                                                                                                                                   | Stored workouts are immutable, and reading the index on Home only for a name is too expensive.                                                                            |
| D6  | A new query, `readLibrary`, serves the page. `ListCatalog` and `readWorkoutCatalog` stay as they are.                                                                                                                                                                                                                           | Coach, the detail page and the AI tool use them, and hiding copies there would change plans.                                                                              |
| D7  | The hero and the rows are links to the existing `/workout/[id]` page. The prototype's workout sheet is not built.                                                                                                                                                                                                               | That page exists, is tested, and has more than the sheet.                                                                                                                 |
| D8  | Start goes straight to `/player` with `state: { workoutId }`, as `openRide` in `WorkoutDetailPage.svelte` does.                                                                                                                                                                                                                 | One way to start a workout.                                                                                                                                               |
| D9  | One library page. `/workouts` and `/workouts/[id]` redirect (308) to `/library` and `/workout/[id]`.                                                                                                                                                                                                                            | They show the same workouts twice today.                                                                                                                                  |
| D10 | Search opens as a full-screen `<dialog>`. Nothing the rider types goes into the URL.                                                                                                                                                                                                                                            | Escape, focus return and Android's back button come with it, and AGENTS.md rule 1 keeps such data out of URLs.                                                            |
| D11 | Search words mean what the buttons mean: "hard" is threshold and VO2 max, "medium" is tempo and sweet spot. "ftp test", "20 min test" and "vo2 max 45 min" are understood.                                                                                                                                                      | In the prototype these found nothing or the wrong thing.                                                                                                                  |
| D12 | Over-unders need a swing of at least 4 points of % FTP.                                                                                                                                                                                                                                                                         | The prototype called a ride alternating 86% and 84% "over-unders". With this rule 6 names change, all for the better. From 5 points on, real over-unders lose their name. |
| D13 | Drawings use the app's zone colors (`zoneColor`), so sweet spot has no color of its own.                                                                                                                                                                                                                                        | The same workout looks the same on the detail page. The prototype's extra green exists nowhere else.                                                                      |
| D14 | The top of the page is a landscape per effort, in the coach's poster colors: century for Easy, trail for Medium, fondo for Hard, and a new `wall` palette for All out. The colors are the same in light and dark schemes, like the posters. The typeface is Rethink Sans. Everything below the landscape uses the app's tokens. | The owner asked for it, and the coach already works this way.                                                                                                             |
| D15 | Under 480 px, "Create workout" is only in the Yours sheet, not in the header.                                                                                                                                                                                                                                                   | Four buttons beside the title do not fit at 360 px.                                                                                                                       |
| D16 | The page opens on Ride, Medium, 1 h. Coming back with Back restores the last choice; nothing is stored longer.                                                                                                                                                                                                                  | Predictable, and no new setting.                                                                                                                                          |
| D17 | The road is the time slider: its length is the time, its slope the effort. A real `<input type="range">` lies invisibly over the landscape, and the rider on the road shows where it stands.                                                                                                                                    | One picture says both answers, while keyboard and screen reader keep a normal slider.                                                                                     |
| D18 | `shapes.ts` and `Shapes.svelte` move from the coach to `src/lib/ui/poster/`. The coach's landscapes stay where they are.                                                                                                                                                                                                        | `workouts` may not import another context's UI, and two copies would drift apart.                                                                                         |

## 5. Contracts

### 5.1 New fields in an index row (`src/lib/formats/workout-index.ts`)

```ts
/** What the main part looks like. */
export type WorkoutShape =
	'steady' | 'long' | 'mid' | 'short' | 'burst' | 'wave' | 'ladder' | 'mixed' | 'test';

// Every row
title: string; // the complete title (D2)
// Originals only
name?: string;
shape?: WorkoutShape;
effortSeconds?: number; // length of one effort; the whole workout for 'steady', 0 for 'test'
efforts?: number;
outline?: string;
// Copies only: the ID of the first row, in index order, with the same sport and steps
copyOf?: string;
```

`outline` is every step in order, seconds and % of threshold, with repeats folded:
`540@50~75 3(720@90 180@55) 360@55~45`. `a~b` is a ramp. Folds nest at most twice. A workout with
any step without a relative target gets no `outline`, `shape` or efforts, and keeps its old title
without the trailing `(60min)`. No workout has that today.

`title` is built from the short name:

- Runs, and workouts with emphasis `test`: the short name itself.
- All others: the emphasis label, then the short name with its first letter in lower case.
  "Sweet spot 3 × 12 min", "Endurance steady + 5 × 1 min", "Threshold over-unders 2 × 12 min".

For runs the short name is the original title without a trailing ` 45 min`, and with `3x8` written
as `3 × 8`.

### 5.2 Domain (`src/lib/contexts/workouts/domain/model.ts`)

`CatalogEntry` gets the same fields, but always present: `name: string` (falls back to `title`),
`shape`, `effortSeconds`, `efforts`, `outline` and `copyOf`, each `… | null`. In `decodeEntry` an
unknown or malformed value becomes null, like the other optional measurements. It never rejects the
index: Coach needs the index even if a drawing is broken.

### 5.3 What the page reads (`application/dto.ts`, `application/queries/library.ts`)

```ts
/** One workout as the library page shows it. */
export type LibraryWorkoutDto = Readonly<{
	id: ID;
	sport: SportId;
	name: string;
	/** Whole minutes. */
	minutes: number;
	/** Whole load points; null shows as `--`. */
	load: number | null;
	emphasis: Emphasis | null;
	shape: WorkoutShape | null;
	effortSeconds: number | null;
	efforts: number | null;
	outline: string | null;
	/** Place in the index, the last tie-breaker. */
	order: number;
	/** library; own: made in the editor; basic: the three built-ins. */
	source: 'library' | 'own' | 'basic';
}>;
export type LibraryDto = Readonly<{
	/** Without copies. Empty when the library cannot be read. */
	workouts: readonly LibraryWorkoutDto[];
	/** This device's workouts: own first, then basic. */
	local: readonly LibraryWorkoutDto[];
	/** Copy ID to original ID, so a planned or saved copy still finds its row. */
	copies: ReadonlyMap<ID, ID>;
	library: Readonly<{ available: true }> | Readonly<{ available: false; error: string }>;
}>;
export const readLibrary: (
	reader: WorkoutReader,
	library?: WorkoutLibrary
) => () => Promise<Result<LibraryDto>>;
```

- `local` leaves out IDs that start with `library:` (opened library workouts are stored too), but
  only while the library is available. When it is not, they are listed as `own`, because they still
  open offline.
- A local workout gets an `outline` only if every step has `percent` and no absolute target.
  Otherwise null, and the row draws nothing. Never guess watts or paces.
- One unreadable local row must not hide the library: skip the row. A failing `reader.list()` is an
  `err`.

The same file re-exports the pure functions the page needs, because UI may not import domain:
`pickWorkouts`, `lengthCounts`, `searchLibrary`, `outlineBlocks`.

### 5.4 Pure functions (`src/lib/contexts/workouts/domain/services/`)

```ts
// outline.ts
export function outlineBlocks(outline: string, sport: SportId): readonly OutlineBlock[];
// OutlineBlock: { start, seconds, from, to, zone }; zone of the harder end, floors from profile.ts
export function outlineOfSteps(steps: readonly WorkoutStep[]): string | null;

// picks.ts
export type Feel = 'easy' | 'medium' | 'hard' | 'all-out';
export function pickWorkouts(items, feel: Feel, minutes: number): readonly LibraryWorkoutDto[];
export function lengthCounts(items, feel: Feel): readonly number[]; // 33 bins, 20 to 180 min by 5

// search.ts
export function searchLibrary(
	items,
	typed: string
): Readonly<{
	terms: readonly { label: string; from: number; text: string }[];
	unknown: readonly string[];
	hits: readonly LibraryWorkoutDto[];
}>;
export function withoutTerm(typed: string, term: { from: number; text: string }): string;
```

`items` is one sport only. The domain may not import the DTO, so declare the item type in the domain
and let the DTO re-export it. `withoutTerm` cuts by position, not by replacing text: the prototype
removes the first match, which can be the wrong one.

## 6. The screen

Copy sizes, spacing and breakpoints from the `<style>` block of `1-time-and-legs.html` and the parts
of `base.css` it uses. One change: the prototype has no sidebar, the app does. So make the 900 px
breakpoint a container query on the page's own width, and turn its `vw` sizes into `cqi`. The points below are what the prototype does not say, or does differently.

**Header.** Title "Library". Then the sport switch, Search, Yours, and Create workout from 480 px.
The sport switch lists `Object.values(SPORTS)`, so a new sport appears by itself. Every icon button
has an `aria-label`: "Search", "Yours", "Create workout", and the sport's label.

**Landscape.** `aria-hidden`, drawn as one `<svg>` behind the header, the time and the effort buttons.
From back to front: sky, far scenery, what stands on the land, the land with its road, and for Medium
the pines in front. The header and the big number stand on the sky in the scene's `ink`; the header's
buttons are white in every scheme. `scenes.js` holds every shape and number. Keep these rules:

- The far scenery depends only on size and effort. Do not redraw it while the slider or the road moves.
- The summit stays below the header's buttons, with room for the flag (`top` in the prototype's
  `measure`). Hard and All out have a flag at the end of the road, Easy and Medium do not.
- The land runs on below the road as one dark field (`ground-3`), which carries the bars and buttons.
- Measure again on resize and once the font has loaded, because the horizon follows the number.

**Time.** The big number is the label of a range input: 20 to 180, step 5. At 180 it reads "3 h +", and
`aria-valuetext` says "3 h or more". The input lies transparently over the landscape, from under the
header to the bars. Its thumb is 84 px wide, twice the road's side margin of 42 px, so the finger and
the rider stay together.

The rider is a white pill of 72 × 44 px on the road with the sport's icon between two small arrows. It
leans with the road, at most 0.45 rad uphill and 0.35 rad downhill, and it takes no pointer events.
The input's focus ring is drawn around the pill, in white.

Below the road stand the `lengthCounts` as white bars: height `4 + 56 × √(n / highest)` of 60, 0 when
empty, the three around the rider solid and the others at 28%. They are `aria-hidden`.

**How hard.** Four toggle buttons with `aria-pressed`: Easy, Medium, Hard, All out. Each shows its own
landscape in small (`small` in `scenes.js`), with its name in white on the dark land. The chosen one
has a double ring: `ground-3`, then white.

Choosing another effort moves the road from its present shape to the new one in 520 ms (cubic ease
out) while the old scenery fades in 450 ms. The rider rides along. A new choice halfway starts from
the shape on screen. With `prefers-reduced-motion` the new landscape shows at once.

**Answer.** The first pick is large: drawing, short name, time, effort, load. Below it Start and
Another. Another shows the next pick, keeps the focus, and is hidden with fewer than two picks. The
remaining picks follow as rows, starting after the current one. After Another, a visually hidden
`role="status"` names the new workout; moving the slider announces nothing.

**No result.** "No workouts here yet." A run with All out has none today.

**Search.** A field with the placeholder "1 hour easy", a clear button and a close button. Below it
each understood term is a chip that removes itself, unknown words are struck through with a visually
hidden "not used", and the number of hits is a `role="status"`.

- Empty field: the example searches of `TRY` in the prototype for this sport (runs' examples for a
  sport without its own), then Recent once phase 6 is done.
- No hits with two or more terms: "No workout has all of these. Remove one." Otherwise: "Try a time,
  like 45 min, or an effort, like easy."
- Results are rows, 24 at a time, more when the end comes near (`IntersectionObserver`, 600 px).
- Enter opens the first hit. Escape closes, and the focus returns to the Search button.

**Yours.** A sheet with Recent, Saved, Made by you, Basics, and a Create workout button. A group
without workouts is not shown. "Basics" are the three built-ins; the prototype lists them under "Made
by you", which is not true in the app.

**Rows.** Drawing, short name, effort, time. The effort reads "Your workout" for own and "Basic" for
built-in ones. The link's name is "3 × 12 min, Sweet spot, 1 h".

**Loading, offline, errors.**

| State                     | What shows                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Loading                   | The header and both controls work at once. The answer area keeps its height, without text or spinner.                            |
| Offline, library readable | Nothing special. The shell already says "Offline".                                                                               |
| Library unreadable        | No controls. "The library is not on this device yet." as `role="status"`, a "Try again" button, then the local workouts as rows. |
| Local storage unreadable  | The error as `role="alert"`.                                                                                                     |

**Text.** No other explanations on the page. The owner wants screens without helper copy.

### Colors

Every scene color is a `--poster-*` token, set once in `src/routes/base.css` and overridden by no
scheme. Easy, Medium and Hard need nothing new. These are their roles:

| In `scenes.js`          | Easy (`century-`)                    | Medium (`trail-`)                | Hard (`fondo-`)           | All out (`wall-`)  |
| ----------------------- | ------------------------------------ | -------------------------------- | ------------------------- | ------------------ |
| `sky`, `ink`            | `sky`, `ink`                         | `sky`, `ink`                     | `sky`, `ink`              | `sky`, `ink`       |
| `ground`                | `ground-1` to `-3`                   | `ground-1` to `-3`               | `ground-1` to `-3`        | `ground-1` to `-3` |
| road                    | `road`, dashes `paper`               | `road`                           | `road`                    | `road`             |
| scenery behind the road | `sun`, `cloud`, `field-1`, `field-2` | `far-1`, `wood-1`                | `sun`, `hill-1`, `hill-2` | see below          |
| on the land, in front   | `ground-3` (poplars)                 | `wood-2`, `ground-1`, `ground-3` | none                      | none               |
| flag                    | none                                 | none                             | `flag`                    | `flag`             |

New tokens for All out:

| Token                                           | Value                           |
| ----------------------------------------------- | ------------------------------- |
| `--poster-wall-sky`, `--poster-wall-glow`       | `#ff8a6b`                       |
| `--poster-wall-ink`                             | `#2d0b05`                       |
| `--poster-wall-ground-1`, `-2`, `-3`            | `#8f2412`, `#5b140a`, `#360a06` |
| `--poster-wall-road`, `--poster-wall-flag`      | `#ffe27a`                       |
| `--poster-wall-snow-far`, `--poster-wall-shade` | `#ffe3d6`, `#b93519`            |

The peaks use those last two, `paper`, and `fitness-track-1`, `-2`, `-3` and `fitness-ground-1`.

Measured: ink on its sky at least 7.8:1, white on `ground-3` at least 6.3:1. White on ink, for the
pressed sport button, is at least 13.7:1.

The answer area uses `--color-surface`, `--color-text-strong`, `--color-muted`, `--color-border` and
`--color-surface-sunken`. Its Start button is `--color-library-ink` with `--color-library-on-ink`:
`#14212b` and `#ffffff` in light schemes, swapped in dark ones. Add those two to `base.css`, and the
dark values to the shared dark block in `schemes.css`.

## 7. Phases

Each phase leaves the app working. Tests come with the code they test. Sizes: S is up to about three
files, M up to about eight.

### Phase 1: good names and drawings in the index

Riskiest first: every later phase shows these names.
Verified when: `npm run workouts:index` reports 4082 workouts and 0 skipped, and `reference.mjs` run
on the new index matches `expected.txt`.

#### Step 1.1: name a workout from its steps (S)

- Files: `src/lib/formats/workout-naming.ts`, `src/lib/formats/workout-naming.test.ts`
- Port `flatten`, `fold`, `describe` and `code` from `data.build.mjs`, starting from the output of
  `flattenSwf`. A `range` target counts as its midpoint. Add the swing of D12 in `wavy`: a turn counts
  only if both changes are at least 4 points.
- Acceptance:
  - The table below holds.
  - `outline` of any library workout, expanded again, gives the steps it was made from.
  - Emphasis comes in as an argument; the module never decides it.
- Verify: `npx vitest run src/lib/formats/workout-naming.test.ts`
- Blocked by: none

| ID (`library:` …)                     | Old title                  | `name`                     | `shape`, seconds, efforts |
| ------------------------------------- | -------------------------- | -------------------------- | ------------------------- |
| `sweet_spot_3x12min-3min_90pct_60min` | Sweet Spot 3x12min (60min) | 3 × 12 min                 | long, 720, 3              |
| `vo2max_12x30s-30s_115pct_30min`      | VO2max 30s/30s 12x (30min) | 12 × 30/30 s               | burst, 30, 12             |
| `tempo_3x10min_86pct_45min`           | Mixed 3x10min (45min)      | 1 × 45 min                 | long, 2700, 1             |
| `anaerobic_2x10min-6min_92pct_51min`  | Mixed 2x40s (51min)        | 2 × 10 min                 | long, 600, 2              |
| `endurance_5x1min-1min_88pct_90min`   | Endurance (90min)          | Steady + 5 × 1 min         | steady, 5400, 1           |
| `ftp_test_ramp_ladder21_200pct_35min` | FTP Test Ramp (35min)      | Ramp test                  | test, 0, 0                |
| `run-cruise-3x8min`                   | Cruise intervals 3x8 min   | Cruise intervals 3 × 8 min | long, 480, 3              |

#### Step 1.2: put the fields in the index and read them (M)

- Files: `src/lib/formats/workout-index.ts` and its test, `domain/model.ts`,
  `infrastructure/acl/workout-library.ts` and its test, test files that build a `CatalogEntry`
- Acceptance:
  - Rows follow 5.1; the workout in the category chunk carries the new `title` too, so opening it
    stores the new name.
  - 3,469 originals: 866 steady, 756 long, 511 mid, 509 burst, 402 wave, 148 short, 141 mixed,
    102 ladder, 34 test. `index.json.gz` stays under 205 KiB.
  - An index without the new fields still decodes (5.2).
- Verify: `npm run workouts:index`, then
  `node proposals/library-time-and-legs/reference.mjs static/workouts/index.json.gz | diff proposals/library-time-and-legs/expected.txt -`
  (no output means they match)
- Seam: put the round trip between `workout-naming.ts` and the parser of step 2.1 in the ACL test.
  Only an ACL may import `$lib/formats`.
- Blocked by: 1.1

#### Step 1.3: show the new titles elsewhere (S)

- Files: `ui/WorkoutDetailPage.svelte`, `e2e/coaching.spec.ts`
- Acceptance:
  - The detail page shows `entry.title` when there is an entry, else the stored name (D5).
  - The coach test expects "Endurance rolling" for `library:z2_steady_68pct_45min`. That row is a
    copy, which proves D3.
- Verify: `npx playwright test e2e/coaching.spec.ts e2e/workouts.spec.ts`
- Blocked by: 1.2

### Phase 2: choosing and searching, without a screen

Verified when: `CTX=workouts npm run test:unit:ctx` and `npm run test:agentic` pass, with coverage of
the context still at 100% of lines.

#### Step 2.1: read an outline (S)

- Files: `domain/services/outline.ts` and test; export the zone lookup from `profile.ts`
- Acceptance: nested folds and ramps expand in order; a malformed outline gives no blocks instead of
  an exception; zones equal those of `profile.ts` for rides and runs.
- Verify: `npx vitest run contexts/workouts/domain/services/outline`
- Blocked by: none

#### Step 2.2: choose (S)

- Files: `domain/services/picks.ts` and test, `domain/services/__fixtures__/library-rows.ts`
- Port `rank`, `takeTurns`, `firstOfEach` and `pickWorkouts` from `reference.mjs`. The fixture holds
  about 40 real rows, enough to prove each part of the ranking.
- Acceptance: at most 13 picks, one per name and emphasis; the room widens over 5, 10, 20, 45 and 999
  minutes until there are three; the same input always gives the same order.
- Verify: `npx vitest run contexts/workouts/domain/services/picks`
- Blocked by: none

#### Step 2.3: search (M)

- Files: `domain/services/search.ts` and test
- Port the rules of `reference.mjs` in the same order; each rule takes its words away from the next.
- Acceptance: every search line of `expected.txt` gives the same terms and unknown words; `withoutTerm`
  removes the right one of two equal words; a term also matches words in the name of a local workout.
- Verify: `npx vitest run contexts/workouts/domain/services/search`
- Blocked by: 2.2

#### Step 2.4: the page's query (S)

- Files: `application/queries/library.ts` and test, `application/dto.ts`, `src/lib/composition.ts`
  (`readLibrary` beside `listCatalog`)
- Acceptance: as in 5.3, including library unavailable, local storage failing, and one bad local row.
- Verify: `npx vitest run contexts/workouts/application/queries/library`
- Blocked by: 1.2, 2.1

### Phase 3: the page

Verified when: `npx playwright test e2e/library.spec.ts` passes and you have compared screenshots with
the prototype at 360, 768 and 1440 px wide, in one light and one dark scheme.

#### Step 3.1: an edge-to-edge page that scrolls, its colors and its font (M)

- Files: `src/routes/+layout.svelte`, `src/routes/base.css`, `src/routes/schemes.css`,
  `tests/agentic/color-schemes.test.ts`, `package.json`, `credits.json`, `THIRD-PARTY.md`,
  `vite.config.ts`
- `main.bleed` does not fit: it fixes the page to the screen height. Add `main.edge` for `/library`:
  no margins or padding, normal scrolling, room for the phone's tab bar, and a 1 rem side margin for
  the shell's own notices. Hide `Backdrop` as for `bleed`.
- Add `@fontsource-variable/rethink-sans` (OFL-1.1), as Albert Sans was added in 9760cf5, including its
  own `globPatterns` line. Correct the comment there: the library is no longer 47 KiB.
- Add the tokens of section 6. `color-schemes.test.ts` finds the `wall` palette by itself, so its count
  of posters goes from 8 to 9.
- Acceptance: the color test covers `wall` and on-ink on ink; the font is in the precache
  and loads only on `/library`; the activity page looks the same as before.
- Verify: `npm run test:agentic && npx vitest run contexts/app-shell && npm run lint`
- Note: `vite.config.ts` has a code owner. Name that in the PR.
- Blocked by: none

#### Step 3.2: the four landscapes, without the page (M)

- Files: `src/lib/ui/poster/shapes.ts` and `Shapes.svelte` (moved with `git mv`), their importers in
  `coaching/ui`, `ui/library/scenes.ts` and test
- Port `scenes.js` to typed, pure functions that return `Shape[]` with token names, like `worlds.ts`:
  `profile`, `place`, `back`, `stand`, `land`, `front`, `small`. Keep every number. `Shape` has all
  that is needed: `stroke`, `width` and `dash` for the road. `pine`, `poplar`, `circle` and `mix` exist
  already; `cloud`, `hill` and `peak` are new and stay in `scenes.ts`.
- Name the scenes after the `Feel` of step 2.2: `steady` in the prototype is `medium`, `out` is `all-out`.
- The coach page of `proposals/coach-pull-the-road` is being built at the same time and uses
  `ui/posters` too. Merge `main` just before this step, and change every import of the two moved files:
  `grep -rn "posters/shapes\|Shapes.svelte\|'./shapes'" src`.
- Acceptance:
  - Every color is a token that `base.css` defines, for all four scenes, large and small. Copy the test
    from `posters.test.ts`.
  - Easy is level from end to end. The highest point rises from Easy to Medium to Hard to All out in
    the same box. Hard and All out end at their highest point, give or take 1 px.
  - With `top` given, no road goes above it. `y` answers for shares below 0 and above 1.
  - The coach's posters look the same as before.
- Verify: `npx vitest run contexts/workouts/ui/library contexts/coaching/ui && npm run test:agentic`
- Blocked by: 2.2, 3.1

#### Step 3.3: time, effort, one workout, Start (M)

- Files: `ui/library/LibraryPage.svelte`, `RoadPicker.svelte` (landscape, time, rider, bars),
  `FeelPicker.svelte`, `WorkoutPick.svelte`, `WorkoutRow.svelte`, `WorkoutShape.svelte`, `ui/viz/outline.ts` and test, `ui/duration.ts`,
  `src/routes/library/+page.svelte`, `src/lib/ui/SportIcon.svelte`, `e2e/library.spec.ts`
- Move `SportIcon` from `analysis/ui/activities` to `src/lib/ui`, since workouts may not import another
  context's UI. It has two users: `ActivityTable.svelte` and `RideStartForm.svelte`.
- Heights in a drawing follow `lift` in `core.js`. Draw one path per zone.
- Draw at most once per frame while the slider moves. A slider move only places the rider, the bars and
  the answer; the landscape is untouched.
- For the moving road, follow the clock in `PosterScene.svelte`: one `requestAnimationFrame` loop, a
  `$state.raw` profile, and a cleanup that cancels it.
- Acceptance: the first pick for every "Picks" line of `expected.txt` is right in the browser; Start
  opens `/player` with the workout; all controls work by keyboard and are at least 44 px; dragging the
  rider with a mouse and with touch moves the time; with reduced motion the landscape changes at once.
- Verify: `npx playwright test e2e/library.spec.ts`
- Blocked by: 2.4, 3.2

#### Step 3.4: Yours, and what shows when something is missing (M)

- Files: `ui/library/YoursSheet.svelte`, `LibraryPage.svelte`, `e2e/library.spec.ts`,
  `e2e/workouts.spec.ts`, `e2e/persistence.spec.ts`, `e2e/app-shell.spec.ts`
- Acceptance: Yours lists own and basic workouts and leads to the editor; the four states of section
  6 are tested, with `page.route` for the unreadable library; "Try again" recovers without a reload.
- Verify: `npx playwright test e2e/library.spec.ts e2e/workouts.spec.ts e2e/persistence.spec.ts e2e/app-shell.spec.ts`
- Blocked by: 3.3

#### Step 3.5: Back brings you back (S)

- Files: `src/routes/library/+page.svelte`, `LibraryPage.svelte`, `e2e/library.spec.ts`
- Use SvelteKit's `snapshot` with sport, effort, minutes, place in the picks, and the search text or null.
- Acceptance: open a workout, go back, and the same choice shows; from a search the dialog opens again
  with its text; choosing Library in the navigation starts fresh.
- Verify: `npx playwright test e2e/library.spec.ts`
- Blocked by: 3.3 (the search part: 4.1)

### Phase 4: search

Verified when: the browser gives the count and first hit of `expected.txt` for every search line.

#### Step 4.1: the search dialog (M)

- Files: `ui/library/LibrarySearch.svelte`, `LibraryPage.svelte`, `e2e/library.spec.ts`
- Use a native `<dialog>` with `showModal()`, as `SheetDialog.svelte` does, over the whole screen. Create
  its content on first opening. Search over `local` and `workouts` of the chosen sport.
- Acceptance: one test runs all search lines of `expected.txt`; chips, clear, Enter, Escape and focus
  return work by keyboard; a list of 1,810 hits draws 24 rows at first.
- Verify: `npx playwright test e2e/library.spec.ts`
- Blocked by: 2.3, 3.3

### Phase 5: one library

Verified when: the full `e2e` and PWA runs pass, and a search for the removed names finds nothing.

#### Step 5.1: remove the second list (M)

- Delete `src/routes/workouts/+page.svelte`, `src/routes/workouts/[id]/+page.svelte`,
  `ui/WorkoutCatalog.svelte`, `ui/WorkoutList.svelte`, `ui/catalog-filters.ts` and its test. Keep
  `WorkoutTile.svelte`: the calendar uses it.
- Add `+page.ts` redirects, as in `src/routes/progress/+page.ts`. Do not touch the static files under
  `/workouts/*.json.gz`; they keep their address.
- `WorkoutDetailPage`: remove `backHref` and `backLabel`; Back always goes to Library.
- Move the tests of section 8.
- Acceptance: `/workouts` lands on `/library` and `/workouts/cadence` on `/workout/cadence`, also offline
  in the installed app; no unused export is left.
- Verify: `npm run check && npm run test:e2e && npm run test:e2e:pwa`
- Blocked by: 3.4, 4.1

#### Step 5.2: write it down (S)

- Files: `docs/DESIGN.md` (a section "Time and legs: the library page", like "Map and sheet", and the
  `workouts` row of the table), `src/lib/contexts/workouts/CONTEXT.md` (the `/library` and `/workouts`
  bullets, the index fields, `ReadLibrary`)
- Acceptance: both describe what is built, and the DESIGN section lists where the page differs from the
  seven rules.
- Verify: `npm run test:agentic && npm run lint`
- Blocked by: 5.1

### Phase 6: Recent

Verified when: after a simulated ride of a workout, that workout is first under Recent.

#### Step 6.1: which workouts were done lately (M)

- Files: `riding/domain/ports.ts` and `memory.ts`, `riding/application/queries/session-workout.ts`,
  `persistence/infrastructure/repositories/ride-session.idb.ts`,
  `analysis/application/queries/activity-detail.ts`, `src/lib/activity-queries.ts`, and their tests
- Ride sessions know the workout, recordings know the date. Add
  `RideSessionReader.workoutSessions(): Promise<Result<readonly { recordingId: ID; workoutId: ID }[]>>`.
  Read it with **key cursors** on the two existing indexes, `workoutId` and `recordingId`, joined on the
  session's key. Do not load the rows: they hold the steps of every second of the ride.
- Add an analysis query that gives `recordedAt` for a list of recording IDs. `readRecentWorkouts(5)` in
  `activity-queries.ts` joins both: newest first, each workout once.
- Acceptance: works without rides; imported activities are ignored; a failing read is an error, not an
  empty list.
- Verify: `npx vitest run contexts/riding contexts/persistence contexts/analysis/application/queries`
- Blocked by: none

#### Step 6.2: show them (S)

- Files: `ui/library/YoursSheet.svelte`, `LibrarySearch.svelte`, `ui/library/when.ts` and test,
  `e2e/library.spec.ts`
- Load when Yours or the search opens, not with the page. The row says "Sweet spot, yesterday": today,
  yesterday, the weekday within six days, then the date.
- Acceptance: only the chosen sport; a copy finds its row through `copies`; a workout that no longer
  exists is left out.
- Verify: `npx playwright test e2e/library.spec.ts`
- Blocked by: 4.1, 6.1

### Phase 7: Saved

Last, because it adds a database store. The page is complete without it.
Verified when: a saved workout survives a backup and restore.

#### Step 7.1: a place to keep them (M)

- Files: `persistence/migrations/workouts-002.ts`, `persistence/domain/model.ts`,
  `persistence/infrastructure/db.ts` and `database.ts`, and their tests
- Store `workouts.saved`, rows `{ id: <workout ID>, savedAt: <ms> }`. The migration only creates it, with
  `additive = true`. The highest version is 31 today, so use **32**; check that it is still free.
- Add it to `aggregateStores` and `laterBackupStores`, so older backups still restore, and to the keys of
  `recordStore`.
- Acceptance: a backup from before the change restores; a new one brings the saved list back; erase
  empties it.
- Verify: `npx vitest run contexts/persistence && npm run test:agentic`
- Note: AGENTS.md rule 4 asks for a coordinated PR for migrations.
- Blocked by: none

#### Step 7.2: save and see (M)

- Files: `workouts/domain/ports.ts` and `memory.ts`, `application/use-cases/SaveForLater.ts`,
  `infrastructure/repositories/saved.idb.ts`, `infrastructure/module.ts`, `src/lib/composition.ts`,
  `ui/WorkoutDetailPage.svelte`, `ui/library/YoursSheet.svelte`, tests, `e2e/library.spec.ts`
- A toggle button "Save" with `aria-pressed` beside "Open ride" on the detail page. Yours lists Saved
  after Recent, newest first.
- Acceptance: it survives a reload; a failed write says so and does not look saved; saving a copy shows
  its original's drawing.
- Verify: `CTX=workouts npm run test:unit:ctx && npx playwright test e2e/library.spec.ts`
- Blocked by: 3.4, 7.1

### Before handing over

Run `npm run check:prepush`. Then measure the page in the production build with Chrome's CPU throttled
6×: open it three times, drag the slider across its range, and tap through the four efforts. Report the
longest task for each. A slider move or an effort change over 50 ms is a defect. The prototype took at
most 18 ms and 25 ms, without long tasks. Opening has no hard limit; the prototype has one task of about
60 ms. Draw the landscape once at opening, not again when the observer first reports.

## 8. Existing tests that change

| Test                                                                        | Change                                                                                          |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `e2e/workouts.spec.ts` "browse and reopen a saved workout"                  | Open Tempo repeats through Library, Run, Yours.                                                 |
| same, "create a run on mobile"                                              | Create through Yours at 360 px. The list no longer shows the pace; check it on the detail page. |
| same, "library lists calibrated workouts" and "catalog renders block tiles" | Delete. `e2e/library.spec.ts` replaces them.                                                    |
| same, "workout detail", "cached workouts", "200 KB budget"                  | Start from `/library` and the first pick. Keep the budget.                                      |
| `e2e/app-shell.spec.ts` "going offline says so"                             | Should pass as it is. The shell's notice must stay visible on the edge-to-edge page.            |
| `e2e/persistence.spec.ts` "exports, confirms erasure"                       | "Cadence ladder" is now inside Yours.                                                           |
| `e2e/riding.spec.ts`, 4 × `/workouts/cadence`                               | Use `/workout/cadence`. Leave one, as the test of the redirect.                                 |
| `e2e/coaching.spec.ts` "Endurance (45min)"                                  | "Endurance rolling" (step 1.3).                                                                 |
| `e2e-pwa/shell.spec.ts`, 4 × `/workouts`                                    | Use `/library`; wait for the "Library" heading instead of "Cadence ladder".                     |
| same, "calibrated library works offline"                                    | The first pick shows offline, and its page opens.                                               |

## 9. Traps

- `src/routes/base.css` styles every `button`, `h1` and `p`. Reset background, padding, radius, width and
  letter-spacing inside the page, or the prototype's look will not come out.
- `base.css` also styles every range input. The invisible one needs its track, thumb and focus outline
  reset for both `-webkit-` and `-moz-`.
- The scenery is wide and low on a phone, narrow and tall on a desktop. Look at all four at 360 × 640,
  390 × 844 and 1440 × 900, at 20 min, 1 h 35 and 3 h +.
- `main.wrap:not(.bleed)` sets the bottom padding on phones with the same weight as `main.wrap.edge`. Put
  the new rule after it.
- No literal colors in `.svelte` or `.ts` files; `color-tokens.test.ts` fails on them. Zone colors come
  from `ui/viz/palette.ts`.
- UI imports application only; application and infrastructure import domain; only an ACL or a codec
  worker imports `$lib/formats`. `boundaries.test.ts` checks it.
- The index is generated and not in git. Run `npm run workouts:index` after every change in
  `src/lib/formats/`, or the dev server shows the old names.
- Unit tests may run before the index exists. Do not read `static/workouts/` in them; use the fixture.
  The browser tests do have the real index.
- Several sessions share this machine. If port 5173 or 4173 is taken, use another port instead of
  stopping someone else's server.

## 10. Not in this plan

- Planning a workout on a day, and "other lengths" of the same workout, both in the prototype's sheet.
- Today's planned workout on this page. Home and Coach show it.
- Better workouts: more runs, or a second look at which ladders count as a "test". 33 rides carry that
  label, and some are ordinary ladders.
- Filters or sorting next to the search.

**Always:** missing values as `--`; the prototype's look; tests with each step.
**Never:** remove or renumber a library ID; edit the source `.zwo` files; lower a coverage floor; put the
search text in a URL; add a server call.

## 11. Progress

| Phase                    | Status      | Commit |
| ------------------------ | ----------- | ------ |
| 1 Names and drawings     | not started |        |
| 2 Choosing and searching | not started |        |
| 3 The page               | not started |        |
| 4 Search                 | not started |        |
| 5 One library            | not started |        |
| 6 Recent                 | not started |        |
| 7 Saved                  | not started |        |

Update this table, and the Status line at the top, with every phase.
