# Web Design Review — Too Many Watts

Production build (`npm run build` + `vite preview` on :4173), default Sage Light scheme,
fresh profile (empty training data). Traversed all 16 routes at 1280×900, 768×1024 and
375×812 with `audit.mjs` (in-page audits + full-page screenshots), plus interaction probes
(More sheet, Customize drawer, keyboard focus) in `probe3.mjs`. Re-verified every fix against
a rebuilt bundle with `verify.mjs`. Before/after screenshots in `screenshots/`.

## Summary

| Item | Value |
|------|-------|
| Target URL | http://localhost:4173 (production build) |
| Framework | SvelteKit 5 + Vite SPA, plain CSS with token schemes (`src/routes/base.css`, `schemes.css`) |
| Tested viewports | Desktop 1280×900, tablet 768×1024, mobile 375×812 |
| Issues detected | 6 confirmed (4 fixed groups + 2 minor), 4 audit flags proven false positives |
| Issues fixed | 6 |
| Verification | lint clean, 42/42 agentic tests, 6/6 related unit tests, 56/56 e2e tests (8 specs), visual re-check |

No console errors, page errors or failed requests on any route at any viewport, before or after.

## Detected issues and fixes

### [P1] /named-climbs rendered unstyled and all 2,178 rows at once

- **Page**: `/named-climbs`
- **Issue**: The page had no styles at all — browser-default bullets and a `<dl>` stacked one
  word per line — and rendered the whole catalog (2,178 climbs) in one list: a 546,548 px tall
  document on mobile that no screenshot tool could even capture. On the low-power phones this
  app targets, thousands of rows at once is exactly what `WorkoutCatalog` avoids ("Render a page
  at a time: hundreds of rows at once is slow on low-power phones").
- **Fixed file**: `src/routes/named-climbs/+page.svelte`
- **Fix**: Card-styled list using the app's color tokens; a client-side "Filter by name" input
  (name + variant); paged rendering (`PAGE = 30`, "Show more" button) and a live count, all
  following the `WorkoutCatalog` pattern. Document height is now ~5,400 px on mobile.
- **Test updated**: `e2e/named-climbs.spec.ts` now fills the filter before clicking climbs that
  sort deep in the alphabet (Muur…, Testberg).
- **Screenshot**: `screenshots/mobile-named-climbs-viewport.png` (before) vs
  `screenshots/fixed-mobile-named-climbs.png` (after).

### [P2] /chat form rendered as one inline row

- **Page**: `/chat`
- **Issue**: `ChatPanel` had no styles; "Sport [select] Question [input] [Ask]" ran inline, and
  on mobile the "Question" label wrapped to the right of the Sport select, away from its input.
- **Fixed file**: `src/lib/contexts/ai-chat/ui/ChatPanel.svelte`
- **Fix**: Applied the app's standard `.training-fields` form pattern (labels above inputs) plus
  a scoped button rule. Matches the editor and cockpit forms.
- **Screenshot**: `screenshots/mobile-chat.png` (before) vs `screenshots/fixed-mobile-chat.png` (after).

### [P2] Collapsible sections lost their disclosure triangle in 5 components

- **Pages**: `/player` ("Thresholds"), `/coach` ("Ramp test", "Missed sessions", "Full plan",
  "Change goal or days"), chart tables ("Table (n)"), activity "Details", athlete threshold
  "History (n) / Add".
- **Issue**: `summary { display: flex }` removes the native open/closed marker in Chrome, so
  these sections looked like empty headings with no affordance. `CreditsSettings` already
  documents the repo convention: "Keep display: list-item so the open/closed marker stays
  visible" — these five missed it.
- **Fixed files**: `src/routes/player/RideStartForm.svelte`, `src/routes/coach/+page.svelte`,
  `src/lib/contexts/app-shell/ui/ChartTable.svelte`,
  `src/lib/contexts/analysis/ui/activity/CalculationNotes.svelte`,
  `src/lib/contexts/analysis/ui/ThresholdHistory.svelte`
- **Fix**: Restored `display: list-item` (default) and replaced `min-height` with `padding-block`
  (0.6rem ≈ 44 px, 0.75rem ≈ 49 px) so tap-target sizes are preserved and the marker shows.
- **Screenshot**: `screenshots/fixed-mobile-player-thresholds-open.png`,
  `screenshots/fixed-mobile-coach-more.png`.

### [P3] Inconsistent checkbox size in Settings

- **Page**: `/settings` → Map background
- **Issue**: The "OpenStreetMap tiles" checkbox was 20×20 px while every other checkbox in the
  app (e.g. Recalculate) is 24×24 px.
- **Fixed file**: `src/lib/contexts/app-shell/ui/BasemapSettings.svelte`
- **Fix**: `1.25rem` → `1.5rem`.

## Audit flags proven false (no fix needed)

- **Settings "19 empty links"**: the license links do have text (`@sveltejs/kit` etc.);
  `innerText` reads empty inside the scrollable chips container. Accessible names are fine.
- **Settings/tablet "overflow"**: the flagged links live inside `div.chips` with
  `overflow-x: auto` — the horizontally scrollable section nav, by design.
- **/library "3 canvases without label"**: the canvases are `aria-hidden="true"` decorations
  inside links that carry text names — the correct pattern.
- **Settings "Apache 2.0" link 22 px high**: deliberate — `CreditsSettings` sets
  `p a { display: inline; min-height: 0 }` for links inside a sentence (WCAG 2.5.8 inline
  exception); list links keep 48 px.
- **Settings "11 small inputs"**: 20×20 radio inputs, each inside a 309×134 px scheme card
  label — the label is the target.

## Unfixed issues

### Device-locale dates produce mixed-language screens (P2, product decision)

- **Reason not fixed**: `toLocaleDateString(undefined, …)` / `Intl.*(undefined, …)` appears in
  29 call sites across 18 files (calendar, plan, activities, home, integrations, riding). On a
  Dutch device the calendar shows "ma di wo do vr za zo" and "december 2026" inside an
  otherwise English-only app. Pinning a locale app-wide (e.g. `en-GB`, which also matches the
  DD-MM-YYYY date inputs) or introducing real i18n is a product decision and a coordinated
  change, not a design-review fix.
- **Recommended action**: decide the app's date-locale policy; if English, replace `undefined`
  with a shared constant in one pass.

### Desktop home card grid leaves an empty third column (P3, cosmetic)

- Five cards in a 3-column grid leave a gap in the second row. Left as-is; a `grid-auto-flow:
  dense` or a 6-card layout would change it if unwanted.

## Recommendations

- The named-climbs filter matches name and variant only; matching `aliases` too would help
  riders who know a climb by its local name.
- Consider a shared `summary` rule in `base.css` so future components cannot regress the
  disclosure marker (the convention is currently per-component comments).
- The audit scripts (`audit.mjs`, `verify.mjs`) are reusable for future design reviews:
  `node proposals/design-review/audit.mjs` against any running build.

## Verification evidence

- `npm run lint`: 0 errors, 0 warnings.
- `npm run test:agentic`: 42/42 passed (includes color-tokens and color-schemes contrast checks).
- `npx vitest related <8 changed files>`: 6/6 passed.
- `npx playwright test` on the 8 specs covering touched UI (named-climbs, ai-chat, settings,
  coaching, riding, activity-detail, climbs, activities): 56/56 passed.
- Visual re-verification on the rebuilt bundle: `verify.mjs` + `screenshots/fixed-*.png`.
