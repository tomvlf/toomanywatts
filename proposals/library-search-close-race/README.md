# Library search sheet: close-then-reopen race

Investigation of the intermittent `e2e/workouts.spec.ts` "library search" failure
(CI run 51625280055, `e2e (workouts)`; reproduced locally at 40-50% per batch).

## Symptom

`await field.fill('load 60')` (workouts.spec.ts:166) timed out waiting for the search
dialog's searchbox: after Escape closed the sheet, pressing Enter on the Search button
did not reopen it. Locally the same flow also failed at
`expect(opener).toBeFocused()` (line 163) under some attempted fixes.

## Root cause (confirmed with instrumented traces, see probe.mjs and zz-diag-*.spec.ts)

The page conditionally mounted the sheet (`{#if showSearch}`) and cleared the flag from
the native dialog's `close` event. Chromium runs that event a task *after* the dialog has
already closed natively (trace: native close and focus restoration at t=1098, close event
at t=1105). A reopen request landing in that gap set `showSearch = true` while it was
still true (no-op), and the stale close event then cleared it: the reopen was lost.

Two attempted fixes made things worse and were reverted:

- Remounting on every open (`{#key}`) destroyed the still-open dialog when the reopen
  landed between the `cancel` event and the native close, so the new `showModal` recorded
  BODY as the focus-return target (line 163 failures).
- Notifying close synchronously from `oncancel` destroyed the dialog in the microtask
  checkpoint between the cancel task and the native close task, before the browser
  restored focus (line 163 failures; trace showed focus dropping to BODY).

A second, separate mechanism appeared with the always-mounted design: component state
persisted across opens, so the search field still held text when Escape was pressed.
Chromium clears a non-empty `<input type="search">` on Escape *instead of* firing the
dialog's `cancel`, so the sheet stayed open (line 162 failures). Fixed by resetting
`typed`/`pages`/`recent` on every open, restoring the original fresh-per-open semantics.

## Fix

`LibraryPage.svelte` keeps both sheets mounted once the library has loaded and opens them
imperatively through `bind:this` (`searchSheet.open()`), instead of conditionally
remounting them. `LibrarySearch.svelte` / `YoursSheet.svelte`:

- export `open()`, which resets transient state, renders the content, then calls
  `showModal()` on the persistent dialog element;
- handle `cancel` with `preventDefault()` and close manually, so a reopen request that
  arrived while a close was pending (`reopen` flag) keeps the sheet open;
- ignore stale `close` events (`if (!dialog.open)`) so a close event queued before a
  reopen cannot clear the reopened sheet.

Native focus restoration is untouched: the manual `dialog.close()` runs the browser's close
algorithm synchronously, restoring focus to the opener exactly as before.

## Evidence

- Instrumented tight loop (40 open-close-reopen cycles per run): original code lost a
  reopen within 5 cycles; fixed code passed 120+ cycles with zero losses.
- The exact CI failing flow: 25/25 repeats passed after the fix (was 40-50% failures).
- `e2e/workouts.spec.ts` + `e2e/persistence.spec.ts`: 13/13 passed.
- `npm run lint` (0 errors, 2 pre-existing warnings), workouts unit tests (203),
  `npm run test:agentic` (71), full unit with coverage floors (2994) all pass.

## Files

- `probe.mjs` — standalone Playwright probe dumping focus/dialog state per step.
- `zz-diag-trace.spec.ts` — tight open-close-reopen loop with showModal/close/cancel hooks.
- `zz-diag2.spec.ts` — exact copy of the failing flow with a timeline dump on failure.
- `zz-diag-sw.spec.ts` — ruled out the dev service-worker banner as the cause.
