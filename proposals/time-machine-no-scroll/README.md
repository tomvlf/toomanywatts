# Time machine: keep the day controls on the first screen

Status: implemented on branch `vibe/time-machine-no-scroll`. Reported from a phone: selecting the
past required scrolling down the Time machine page.

## What was wrong

At 360×640 the available `main` area was 531 px high, while the Time machine was 683 px high.
The picture had a 430 px minimum and the tabs, year hill and quick-date buttons stood below it;
the day slider and all three quick buttons were under the tab bar. At 390×844 there was still a
19 px page scroll in the earlier no-scroll audit.

The words also inherited browser and `base.css` paragraph/heading margins. Resetting those margins
removed about 69 px of unnecessary height, but the fixed picture floor still caused the problem.

## What changed

- `TimeMachinePage.svelte` and `base.css`: the page fills the available bleed area instead of growing
  past it. On a phone the picture and panel share that height; on wide screens the picture and side
  panel remain side by side. The picture yields first and owns its overflow fallback, while the tabs
  and day picker stay in the panel.
- The words' margins are reset. Short phones use compact spacing and drawing minimums so all four
  tabs fit at 360×640 without scrolling.
- Short landscape keeps the side-by-side layout but uses horizontal place chips and intrinsic-height
  panel rows, so Climbs no longer pushes the day picker into a panel scroll area.
- `e2e/time-machine.spec.ts`: new coverage checks every tab at 360×640, 390×844, 844×390 and
  1392×850, and checks that the day controls remain inside `main` at 125% text.

## Visual evidence

- Before: [before-360x640.png](before-360x640.png)
- After, 360×640: [Numbers](after-numbers-360x640.png), [Climbs](after-climbs-360x640.png),
  [Power](after-power-360x640.png), [Bottles](after-bottles-360x640.png)
- After, other sizes: [390×844](after-390x844.png), [1392×850](after-1392x850.png)
- Dark scheme: [360×640](after-dark-360x640.png), [390×844](after-dark-390x844.png),
  [1392×850](after-dark-1392x850.png)
- After, 844×390 landscape: [Numbers](landscape-numbers.png), [Climbs](landscape-climbs.png),
  [Power](landscape-power.png), [Bottles](landscape-bottles.png)

At the covered default sizes, `main`, the Time machine root, the picture and the panel all have zero
vertical overflow on every tab. At 125% text on 360×640 and 390×844, `main` and the Time machine root
still have zero overflow, all four tabs fit without horizontal scrolling, and the quick-date buttons
remain inside `main`; the illustration is the intentional internal scroll fallback when its larger
content cannot fit.

## Verification

- `npm run test:impacted` — types, lint, architecture, related unit tests and 51 browser tests passed.
- `E2E_PORT=5188 E2E_WORKERS=1 npm run test:e2e -- e2e/time-machine.spec.ts` — 16 passed.
- `CTX=analysis npm run test:unit:ctx` — 154 files and 1150 tests passed; 2 files and 3 tests skipped.
- `npm run test:agentic` — 22 files and 118 tests passed.
- `npm run build` — production build and PWA precache generation passed.
- Direct browser checks also covered run mode, missing thresholds, the empty state and short landscape.

The full `npm run check` still stops on the pre-existing
`src/lib/contexts/integrations/infrastructure/repositories/oauth-pending.local.test.ts` failure
(`reports unavailable browser storage when constructed without one`). The same failure reproduces on
the untouched main checkout under the current Node runtime; this change does not modify that code.
