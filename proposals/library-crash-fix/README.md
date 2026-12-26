# Fix the Library page (and guard Coach)

Status: built. Investigated 2026-12-24 on local `main` 229b5f0.

## What is wrong

| #   | Problem                                                                                                            | Evidence                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 1   | **Library crashes on open**: "Something went wrong, Internal Error". `/workouts` redirects there, so it fails too. | Reproduced in dev and in the production build on port 4173. Error: `effect_update_depth_exceeded`.        |
| 2   | **The three basic workouts never show** in Yours or Search. Hidden behind problem 1.                               | They are stored with sport `Ride`/`Run`; the page compares with `ride`/`run`.                             |
| 3   | **Coach could not load while a merge was open** on 2026-12-24, about 07:30 to 07:31.                               | `RoadScene.svelte` and `SeasonHill.svelte` held conflict markers. Replaying them gives a 500 on `/coach`. |

### 1. The crash

In `src/lib/contexts/workouts/ui/library/LibraryPage.svelte`, an `$effect` calls `measure()`.
`measure()` writes `box`, `heights` and `placed`, then reads them again. The effect therefore depends
on what it writes and restarts itself until Svelte stops it.

It arrived with 846bb20 and reached `main` with merge c9656c8. Type checks and unit tests cannot see
it, and there is no browser test for the new page.

### 2. The missing workouts

`fromLocal` in `application/queries/library.ts` passes `workout.sport` on unchanged. The old list
went through `describeWorkout`, which looks the sport up in the registry. Workouts made in the editor
store `ride`/`run` and are not affected; any older one saved with the old labels is.

### 3. Coach

The conflicts are resolved in `main`, and Coach works there: without a plan, with a saved plan, on
desktop and phone width, in dev and production, and after visiting the crashed Library. No code
change is planned. That the merge is what the owner saw is the likely explanation, not a proven one:
their own saved plan was not tested.

## Steps

### Step 1: stop the crash

- File: `ui/library/LibraryPage.svelte`
- Run the measurement with `untrack(measure)`, keeping `feel` as the effect's only dependency.
  `RoadScene.svelte` does the same for its resize effect.
- Tried in a scratch copy: the page opens without errors at 1280 and 390 px; time, effort, Another,
  Search and Start work.

### Step 2: show the basic workouts

- File: `application/queries/library.ts`, new `library.test.ts`
- Convert the sport with `getSport` in `fromLocal`, as `describeWorkout` does.
- Tried in a scratch copy with `sportId`: Yours lists Cadence ladder and Steady endurance.
- Tests: the three built-ins come back as `ride`, `ride`, `run`; an unknown sport skips only that
  row; an unavailable library still returns local workouts.

### Step 3: a browser test that would have caught both

- New `e2e/library.spec.ts`: opens without page errors, moving the time and changing the effort
  changes the workout, Search finds one, Yours lists "Cadence ladder", Start opens the ride page,
  and `/workouts` lands on Library.
- Must fail before steps 1 and 2 and pass after them.

### Step 4: update the tests that describe the old pages

- `e2e/workouts.spec.ts`: at least 4 of its 7 tests fail (the run was cut off before the rest). Follow section 8 of
  `proposals/library-time-and-legs/README.md`.
- `e2e-pwa/shell.spec.ts` and `e2e/persistence.spec.ts`: same section, not run yet; they were written for
  the old list.
- `e2e/coaching.spec.ts`, "Coach links to Athlete": the link works, but the test looks for a region
  the new Athlete page no longer has. Point it at the new page's FTP.

### Step 5: verify and rebuild

- `npm run check`, then the library, workouts, coaching, coach-road, persistence and PWA browser tests.
- Rebuild, restart the preview, and open Library and Coach in the owner's own browser.
- If Coach still fails there, record the exact message before changing anything.

## Order and ownership

Another session is still committing Library work to `main`, and its deletion of the four old list
files is uncommitted. Let it finish or stop first; both would edit `LibraryPage.svelte`. Then do steps
1 to 3 as one commit and step 4 as the next.

## Not in this fix

The new Library is also unfinished against `proposals/library-time-and-legs/README.md`. These do not
crash anything and belong to that plan:

- White title, time and buttons are hard to read on the light Easy and Medium scenery.
- On desktop the four effort pictures are cropped to plain color.
- Not edge to edge; emoji rider; plain rows without workout drawings.
- Saved workouts use localStorage, so backups leave them out. The plan asked for a database store.
- Tests are missing for the outline, picks, search and scenes.
