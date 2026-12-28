# Checks of the step 4 wiring (opened goal and the Coach road)

Evidence for the plan's step 4, made in the trial worktree `tmw-home-try` on 2026-12-28 with steps 0
and 1 applied and `kit/coach` wired in. Run the probes from a trial worktree with the app built:

- `try-coach.spec.ts` — photographs the Coach page at 390×844, 360×640 and 1392×850, before and after
  five ArrowUp presses. Run with `OUT` set to this folder:
  `OUT=<this folder> node scripts/one-at-a-time.mjs npx playwright test e2e/try-coach.spec.ts`
  (copy it to `e2e/` first; it imports `./fixtures/coach-season`).
- `try-longtasks.spec.ts` — the 6× CPU check, against the dev server. Copy to `e2e/` and run with
  `node scripts/one-at-a-time.mjs npx playwright test e2e/try-longtasks.spec.ts`.
- `try-longtasks.pwa.spec.ts` — the same check against the production build. After `npm run build`,
  copy to `e2e-pwa/` and run with
  `node scripts/one-at-a-time.mjs npx playwright test -c playwright.pwa.config.ts e2e-pwa/try-longtasks.spec.ts`.

Two traps met while writing the long-task probe, both worth knowing:

1. Chromium does not report tasks driven through `Runtime.evaluate` (what `page.evaluate` uses) as
   long tasks, and it honours `observe({ type: 'longtask' })`, not the older `entryType` form. The
   probe proves its observer works by timing two deliberate 400 ms animation frames at the end
   (an inline `<script>` would be stopped by the CSP); without that proof a zero means nothing.
2. At 6× CPU throttling a test needs a raised timeout; seeding the season alone takes seconds.

## Results, 2026-12-28

- `npm run lint` (svelte-check + ESLint): clean.
- Unit tests: all green except `oauth-pending.local.test.ts` "reports unavailable browser storage
  when constructed without one", which fails on clean `main` too in this environment (Node 26 has a
  `sessionStorage` global; the test assumes there is none). Not related to this wiring.
- `npm run test:agentic`: 117 tests, all pass (among them the drawings guard).
- `e2e/coach-road.spec.ts`: all 38 tests pass, among them *the land is drawn and follows the road,
  also after a change of size*, which fails on the first wiring (the known fault).
- Photographs: `coach-phone.png`, `coach-phone-later.png`, `coach-small.png`,
  `coach-small-later.png`, `coach-desk.png`, `coach-desk-later.png`. The hills, the road, the stones
  and the rider are drawn and follow the road at all three sizes. The "Offline support unavailable"
  message on the photographs is the dev server's certificate, not a fault (plan, "Traps" 6).
- Long tasks at 6× slower CPU, production build: moving the road (8× ArrowUp) one task of 50 ms,
  at the limit; moving after a change of size none; building the new drawing on a new size none.
  On the dev server the same moving phase showed one task of 51 ms, 1 ms over. The margin is thin:
  re-measure when building the step in, on the phone class the app targets, and keep the fallback in
  the plan (step 4) in reach.
