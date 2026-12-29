# Time machine: full-width artwork without page scrolling

Status: implemented on branch `vibe/time-machine-full-width`. This follows the earlier
`time-machine-no-scroll` change after a phone check found a remaining height range with scrolling and
side bands around the comparison picture.

## What was wrong

The compact styles stopped at a 700 px viewport-height media query, but the larger default artwork
and panel still needed more room above roughly 780 px. At 360×740 the artwork could have a 377 px
visible box against a 434 px intrinsic viewBox. The SVG's default `xMidYMid meet` scaled it to fit
that height, leaving side bands, while the artwork scrolled inside itself. Rounded `clientHeight`
measurements could also add a 1 px scroll when the words and view were measured separately.

## What changed

- The Time machine root is now a size container. Compact spacing follows its actual available height
  with `@container time (max-height: 43rem)`, rather than relying only on the viewport-height
  breakpoint.
- `src/lib/ui/height.ts` observes fractional element heights with `ResizeObserver`. The words and
  all four views use those measurements, so their sum matches the artwork instead of accumulating
  rounding error.
- Numbers, Climbs, Power and Bottles keep the SVG box at its intrinsic content height. Its CSS scale
  and viewBox scale now match, including during the enlarged-text overflow fallback; the picture no
  longer shrinks sideways to make room for other layers.
- `e2e/time-machine.spec.ts` covers 360×740 and 360×800 as well as the earlier sizes. It checks zero
  page/artwork overflow at normal text and matching SVG/viewBox dimensions at normal and enlarged
  text.

## Visual evidence

- After, 360×740: [Numbers](after-360x740.png)
- Dark scheme, 360×740: [Numbers](after-dark-360x740.png)

At the covered default sizes, `main`, the Time machine root and the artwork have zero vertical
overflow on every tab, and the quick-date buttons remain inside `main`. At 125% text on 360×640 and
390×844, the page still has zero overflow and the controls remain reachable; only the artwork retains
its intentional internal scroll fallback when enlarged content cannot fit.

## Verification

- `npm run test:impacted` — types, lint, architecture, 145 related unit tests and 46 browser tests
  passed.
- `E2E_PORT=5188 E2E_WORKERS=1 npm run test:e2e -- e2e/time-machine.spec.ts` — 16 passed.
- Full unit run excluding the known unrelated OAuth test — 558 files and 3888 tests passed; 3 files
  and 4 tests skipped.
- `npm run lint` — 0 errors and 0 warnings.
- `npm run test:agentic` — 22 files and 118 tests passed.
- `npm run build` — production build and PWA precache generation passed (216 entries).
- Direct browser checks covered phone, landscape, desktop, dark mode and 125% text.

The full `npm run check` still stops on the pre-existing
`src/lib/contexts/integrations/infrastructure/repositories/oauth-pending.local.test.ts` failure
(`reports unavailable browser storage when constructed without one`). The same failure reproduces on
the untouched main checkout under the current Node runtime; this change does not modify that code.
