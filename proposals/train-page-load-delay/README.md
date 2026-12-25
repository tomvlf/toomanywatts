# Train page load delay: investigation and improvement plan

Status: options A, B and F implemented on local `main`; C, D and E not started.
Investigated 2026-03-15 on local `main`.

## What is wrong

When opening the Train page (`/player`), there is a noticeable delay before anything appears on
screen. The page shows nothing — no skeleton, no placeholder — until all data has loaded.

## Root causes

### 1. Full application composition on first `application()` call

`application` is `loadOnce(compose)` (`src/lib/composition.ts:1353`). The first call to
`application()` triggers `compose()`, which does:

```ts
const modules = import.meta.glob<{ register(c: Container): void }>('./contexts/*/module.ts');
for (const mod of await Promise.all(Object.values(modules).map((load) => load())))
	mod.register(container);
```

This dynamically imports **all 10 context modules** (ai-chat, analysis, app-shell, coaching,
devices, integrations, outdoor, persistence, riding, workouts) and their entire dependency
trees — domain, application, and infrastructure layers for each. Only after every module has
loaded and registered does `compose()` wire up the cross-context bindings and return the app
object.

For the Train page, the first `application()` call happens inside `loadShelf()` (via
`coachOverview()`), `namedWorkout()`, and the `devices()` subscription — all firing
concurrently on page mount.

### 2. Sequential awaits in `loadShelf()`

`src/routes/player/shelf.ts` — `loadShelf()` awaits each step in sequence:

1. `coachOverview()` — reads the latest plan from IndexedDB, computes today's session
   (`GetCoachOverview` does `repo.getLatest()` → `GetTodaysSession()` → `repo.get()` →
   `repo.listAudit()` — four sequential IndexedDB reads)
2. `getWorkout(firstId)` — reads workout metadata
3. `loadPlan(firstId, ftp)` — dynamically imports `$lib/activity`, loads the workout plan
4. `listCourses()` — dynamically imports `$lib/activity`, lists courses
5. `loadCourse(chosen)` — dynamically imports `$lib/activity`, loads a course profile

Steps 2–5 have no data dependencies on each other (they all depend only on step 1's
`decision`), yet they run one after another.

### 3. Heavy `$lib/activity` dynamic import

`$lib/activity` (`src/lib/activity.ts`) re-exports from three modules:

- `ride-capture.ts` — imports `composition` (circular!), `contexts/analysis`,
  `contexts/outdoor`, `contexts/riding` use cases
- `ride-facades.ts` — imports `composition`, `contexts/riding` use cases
- `activity-queries.ts` — imports `composition`, `contexts/riding`, `contexts/persistence`

The player page imports `$lib/activity` dynamically inside `loadShelf` for `loadPlan`,
`listCourses`, and `loadCourse`. The first of these triggers the full module graph load.

### 4. No incremental rendering

The player page (`src/routes/player/+page.svelte`) gates all rendering on `selected.ok` and
then on `shelf` being non-null. Until `loadShelf()` resolves, the page shows nothing — not
even the "Up next" heading or the sport radios. The `StartShelf` component only renders when
`shelf?.records` is available.

### 5. TrainSheet triggers the same composition

Clicking the Train button in the nav opens `TrainSheet.svelte`, which calls `readToday()`
(`src/routes/player/read-today.ts`). That calls `application()` → `compose()` → loads all
modules. So even just opening the Train sheet (without navigating to `/player`) pays the full
composition cost.

### 6. Background startup tasks compete for resources

After `compose()` returns, `whenIdle(startup, 5000)` schedules the analysis queue kick and
heatmap refresh, and `whenIdle(() => { inferLatest(); adaptOnOpen(); }, 5000)` schedules
missed-session checks. On a low-power phone these can contend with the page's own loading.

## Improvement options

### Option A: Render the shell immediately, fill in data progressively

**What**: Change `+page.svelte` to render the `StartShelf` chrome (heading, sport radios,
setup button) immediately with empty records, then populate records as `loadShelf()`
resolves. Show a subtle loading indicator on the shelf area only.

**Why**: The user sees *something* immediately. The perceived delay drops to near zero even
if the actual data takes just as long.

**Cost**: Low. The `StartShelf` component already handles empty `records` gracefully
(`records?.records ?? []`).

### Option B: Parallelize independent reads in `loadShelf()`

**What**: Restructure `loadShelf()` so that after `coachOverview()` resolves, the workout
metadata read, course listing, and course profile load run concurrently with
`Promise.allSettled()` instead of sequentially.

**Why**: Steps 2–5 in `loadShelf()` are independent of each other. Running them in parallel
could cut the shelf load time roughly in half.

**Cost**: Low. The function already collects errors per-record into `notices`, so
`Promise.allSettled()` fits the existing error model.

### Option C: Warm the composition on app launch

**What**: Call `application()` (fire-and-forget) from `+layout.svelte`'s `onMount`, so
composition starts during the initial page load rather than on first navigation to a page
that needs it.

**Why**: The Home page (`/`) also calls `application()`, so composition already happens on
app start for most users. But if a user lands directly on `/player` (e.g. from a bookmark or
PWA shortcut), warming in the layout ensures composition overlaps with the initial HTML/JS
load rather than starting after it.

**Cost**: Low. `loadOnce` already dedupes concurrent calls. The risk is that it pulls in all
context modules even for users who only ever visit the Home page — but the Home page already
does this today.

### Option D: Split `compose()` into per-context lazy loading

**What**: Replace the monolithic `compose()` with a system where each context module is
loaded on demand. The `application()` object would use lazy getters that `import()` the
relevant context module only when a method from that context is first called.

**Why**: The Train page only needs workouts, coaching (for `coachOverview`), and riding
contexts. It does not need ai-chat, integrations, analysis terrain, or heatmap code. Loading
only what is needed would dramatically reduce the initial JS parse and module registration
time.

**Cost**: High. This is an architectural change to the composition root. The `Container`
binding pattern (`bindWorkouts`, `bindPlanRepository`, etc.) assumes all modules register
before any cross-context wiring happens. Making this lazy requires rethinking how
cross-context dependencies are resolved.

### Option E: Reduce `$lib/activity` import weight

**What**: The player page only needs `loadWorkoutPlan`, `listCourses`, and `loadCourse` from
`$lib/activity`. These live in `ride-facades.ts`, which imports `composition` and several
riding use cases. Split these three functions into a smaller module that does not pull in
`ride-capture.ts` (which has the circular `composition` import and the heaviest dependency
tree).

**Why**: The dynamic `import('$lib/activity')` in `loadShelf` currently pulls in the entire
ride capture system (session recording, GPS, device pairing) just to load a workout plan.

**Cost**: Medium. Requires untangling the module boundaries in `src/lib/activity.ts` and its
re-exports.

### Option F: Cache `coachOverview` briefly

**What**: `coachOverview()` is called from at least three places on the Train page:
`loadShelf()`, `checkPlannedSession()`, and `readToday()` (TrainSheet). Cache the result for
a short TTL (e.g. 5 seconds) so concurrent or near-concurrent calls share one IndexedDB read.

**Why**: `GetCoachOverview` does four sequential IndexedDB reads. If the TrainSheet was just
open (calling `readToday` → `coachOverview`), navigating to `/player` triggers it again
immediately.

**Cost**: Low. A simple TTL cache wrapper around the `coachOverview` binding in
`composition.ts`.

## Recommended plan

Start with the low-cost, high-impact options and measure:

1. **Option A** (render shell immediately) — eliminates the "nothing appears" perception. Done.
2. **Option B** (parallelize `loadShelf` reads) — cuts actual load time. Done.
3. **Option F** (cache `coachOverview`) — avoids redundant IndexedDB reads. Done.
4. **Option C** (warm composition on app launch) — overlaps composition with initial load. Not started.

Options D and E are larger architectural changes. Consider them only if A–C and F do not
achieve acceptable performance, and measure with the browser devtools performance tab on a
throttled CPU (the AGENTS.md target is low-power GSM phones).

## Measurement approach

- Use Chrome DevTools Performance tab with 4x CPU throttling to simulate a low-power phone.
- Measure: time from navigation start to first meaningful paint on `/player`.
- Compare before and after each option.
- The AGENTS.md constraint is: no ride main-thread task over 50 ms. Verify that any change
  keeps individual tasks under this budget.
