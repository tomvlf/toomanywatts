# Athlete page (`/athlete`) — redesign research and 10 prototypes

Status: **design proposal**. Researched and prototyped on 2026-12-23 (internet research plus
the in-repo prototype rounds in `docs/prototypes/`). No production code was changed.
Per the request for this round, the app's own design rules in `docs/DESIGN.md` (including the
Sage Light default) were deliberately set aside; the prototypes explore fresh directions.
Anything chosen from here still has to be reconciled with those rules before implementation.
Hard constraints were kept: missing values render as `--`, output is labelled rule-based and
not medical advice, and no streaks, badges or social comparison appear anywhere.

## Current round: ten pilots, built to the reference bar

After review, the first ten prototypes below were set aside: they were built inside the app's
own design system (app tokens + app shell nav) and plotted charts in cards, while the reference
bar — **`docs/prototypes/settings` and `docs/prototypes/coach-wizard` only** — draws hand-coded
SVG illustrated scenes with floating spot pills, each prototype with its own color world and
Google font. All ten pilots below were built from scratch to that bar, standalone (no app
tokens, no app shell nav), sharing only `prototypes/pilot-base.css`, `prototypes/pilot-world.js`
(SVG scene primitives) and `prototypes/shared/data.js` (one invented athlete, every number
computed once so all ten agree).

| # | File | Direction | One-line idea |
| --- | --- | --- | --- |
| A | `pilot-a-season-climb.html` | The season as a climb | Fitness (CTL) as the front hill of a sunset landscape: Hermite outline, depth bands, a road along the curve with poplars, phase marks from the data, dotted road to the goal flag; range chips morph the scene (rAF, reduced-motion safe). |
| B | `pilot-b-the-rider.html` | The rider | Hand-drawn cyclist facing the goal flag; spot pills anchored via `getScreenCTM` sit on what they describe (fitness on the jersey, form at the helmet, thresholds on the crank, goal at the flag) and collapse to icon circles on phones. |
| C | `pilot-c-postcard.html` | Postcard | Form status as weather on a flippable postcard: 8 hand-drawn skies keyed to training status; the back carries the numbers (`--` for missing); weather chips preview other statuses. |
| D | `pilot-d-cockpit.html` | Cockpit | Dark instrument panel: three analog gauges (270° sweep, band arcs, needle animation), strip chart with range chips, annunciator lights for data health. |
| E | `pilot-e-morning-letter.html` | Morning letter | Editorial briefing in Spectral serif on cream paper: line-art sunrise, drop cap, kicker, 2×2 facts grid; the page reads as a dated note from the coach. |
| F | `pilot-f-checkup.html` | Checkup | Settings-style checkup: "3 of 5 checks need attention" summary, five expandable rows with lamp icons and evidence panels. |
| G | `pilot-g-seven-hills.html` | Seven hills | Last 7 days as seven mini landscapes (hill height = load, moon + zzz on rest days); tapping a day opens a detail panel with ride/run split bars. |
| H | `pilot-h-then-now-next.html` | Then / Now / Next | Threshold cards per sport: THEN (previous), NOW (in effect), NEXT (dashed suggestion, explicitly not saved); CTL slope chart over 3 months. |
| I | `pilot-i-tabs.html` | Tabs | Ride / Run / Load / Goal tabs, each with its own accent color and an illustrated scene band; zones bars, PMC chart, weekly bars with suggested-range band; arrow-key tab support. |
| J | `pilot-j-one-question.html` | One question | 3-step check-in (form match? thresholds fresh? on track?): progress dots, big option cards, Next disabled until answered, recap at the end. |

**`prototypes/pilots.html`** — review gallery showing all ten live in bezel phone frames.

All ten keep the hard rules (`--` for missing values, "not medical advice", no streaks/badges,
suggestions never saved without review). Every pilot was screenshotted with Playwright and
visually inspected during the build; the verified shots are in `prototypes/shots/pilot-*.png`.
**The ten prototypes below are the earlier, superseded round, kept for reference.**

Data note: `shared/data.js` originally aligned weekdays with `i % 7`, which put rest days on
Sundays and contradicted the lamp texts; fixed to `(i + 6) % 7` so runs land on Wednesdays and
rest on Mondays/Fridays. Current sample numbers: form **46.5 / 57.8 / −11.3** ("Building").

*(First round — superseded by the pilots above.)*
**Styles** come from the two most recent in-repo prototype kits, as requested:

- `docs/prototypes/coach-wizard/base.css` — Figtree, tint chips, full-width primary buttons,
  bottom sheets, sticky footers, progress tracks, 44 px+ touch targets.
- `docs/prototypes/settings/shared/` — the app's **real color tokens** (copied from
  `src/routes/base.css` and `schemes.css` into `prototypes/shared/tokens.css`, all nine
  schemes), the dark sidebar / phone tab-bar shell, stroke icons (`kit.js`), tiles, tabs and
  switches (`kit.css`).

`prototypes/shared/kit.css` merges both; each prototype adds only its own layout. The gallery
(`prototypes/index.html`) shows all ten live in phone frames with a color-scheme switcher that
postMessages the scheme into every frame, the same pattern as the settings gallery.

## What the page must show (from the current implementation)

`src/routes/athlete/+page.svelte` renders: a sport switch (Ride/Run/…); "Fitness, fatigue and
form" as three gauges (CTL/TSB/ATL with band colors and status words, as-of date, "not medical
advice"); `ThresholdSummary` (per-sport thresholds in effect — FTP, threshold HR, threshold
pace — with age, origin, 90-day change, and suggestions from recent efforts that only fill a
form); `TrainingZones` (per-sport power/HR/pace zone sets); `ThresholdHistory` (record/remove
dated entries, pace/HR estimates, preview); and the PMC chart over time with a range switch
(6 wk – all) per load method. Data available: daily PMC series per method (`ctl/atl/tsb/load`,
left-out activities), `latestForm`, `formGauges`, `classifyTrainingStatus` (detrained …
peaking), threshold overviews with 90-day changes and suggestions, zone sets, history entries.

The prototypes use one invented athlete (`prototypes/shared/data.js`), the same sample person
as the coach prototypes: Sam Rider, form **46.5 / 57.8 / −11.3** ("Building"), FTP 262 W
(ramp test, +21 W in 90 days), threshold pace 4:52 /km, run history only 4 weeks old (low
confidence), one activity without a load score left out, a 168 km gran fondo in 120 days.
Every number on screen is computed in `data.js`, so all ten prototypes agree.

## 1. What other apps do (internet research, 2026-12-23)

| Source | Finding | Consequence |
| --- | --- | --- |
| Strava profile page (support.strava.com/articles/15402175) | Calendar widget with week-by-week activity overview by type; personal stats per sport: averages of the last 4 weeks, year totals, all-time totals; trophies. | Per-sport totals/averages and a week strip are the familiar "athlete identity" patterns; social comparison and trophies stay out (app constraint). |
| TrainingPeaks Athlete Home Performance Insights (help.trainingpeaks.com/hc/en-us/articles/41077784209165) | CTL ramp-rate bands in words ("Going hard ≥ 9", "Productive 5–8"), TSB "Fresh 5–29"; PMC with blue CTL, red ATL, yellow TSB; dashboard shows planned vs actual load. | Named bands in words, not color alone; planned-vs-done comparison (weekly load vs suggested range). |
| Intervals.icu fitness page (forum.intervals.icu/t/17702, intervals.icu/features/fitness-chart) | Fitness chart auto-ranges; per-sport buttons add charts with filters; settings saved in sets; multiple load models (power/HR/pace/RPE); status language "fitter, fatigued, or about the same, and why". | Per-sport chart buttons; status + why matches our `classifyTrainingStatus`; multiple load methods. |
| Garmin Connect (garmin.com technology pages: Training Status, Training Load, Training Load Focus) | Training Status as a named state from acute vs chronic load and load ratio; acute-load graph with the optimal range shaded green; Training Load Focus = 4-week distribution (low aerobic / high aerobic / anaerobic) as colored bars with targets. | Status as a named state; optimal-range shading on load charts; distribution bar for zone mix. |
| Xert (baronbiosys.com glossary "Training Status and Form", zendesk getting-started) | Training status 0–5 stars = accumulated load, star color = form; Freshness Feedback buttons let the athlete override today's form; fitness signature (LTP/FTP/HIE/PP). | Athlete-reported feedback adjusting today; the "signature" is our thresholds. |
| TrainerRoad Career page (trainerroad.com/blog/progression-levels, support article 4404665021595) | Career screen: next workout, Progression Levels 1–10 in seven zones (endurance…sprint), FTP/weight/W-per-kg snapshot. | Identity header with snapshot numbers; per-zone ability small multiples (p06). |
| WHOOP app (925studios.co design breakdown; eidosdesign substack review) | Strict three-tier progressive disclosure; first screen = three numbers (Recovery %, Strain 0–21, Sleep) with status colors that have jobs; each tile is a doorway to a week-over-week trend; plain-language coach note. | Hero = three numbers + plain note (p01); tiles as doorways (p05). |
| COROS Training Hub (coros.com/stories, support.coros.com article 4412383468180) | Customizable athlete dashboard; 12-week bar graph of weekly load sortable by load/distance/time; EvoLab suggested weekly load range shaded on the graph. | Weekly load bars with a suggested-range band (all chart prototypes). |
| PMC practice (roadmancycling.com blog; patreon.com/posts/140717713; hardn.app blog) | The PMC is a rearview mirror for 8–12 week trends and a taper timer; race-day TSB target +5…+25; 3-week build + 1 recovery week pattern is visible; TSB alone is not a daily decision tool. | Range switch, fresh-window shading (+5…+25), goal flag on the chart (p02, p08). |
| 2026 fitness UI trends (canvasbuilder.co; colorarchive.org dark-mode guide) | Near-black (not pure black) base, one electric accent, zone hues lightened 15–20 % on dark surfaces, high contrast on key data; dark-mode-first is the defining look. | p07 Night cockpit (built on the app's real "volt" scheme with lightened zone hues). |
| ui-ux-pro-max skill (local design intelligence) | Data-dense dashboard and bento styles; 44 px touch targets, 4.5:1 contrast, visible focus, reduced motion, tabular numerals, legends above charts, progressive disclosure, mobile-first, bottom nav ≤ 5. | Applied to all ten prototypes (see guidelines below). |
| frontend-design skill | One deliberate hero; typography carries personality; avoid generic tells (cream+serif+terracotta, ALL-CAPS eyebrows, middle-dot meta strings); restraint — one memorable element per page. | Each prototype spends its boldness in one place (ribbon, gauges, letter, tiles, dark cockpit…). |

Design guidelines applied to all ten prototypes: one clear hero before detail; progressive
disclosure instead of one long scroll; legends above charts; tabular numerals; ≥ 44 px touch
targets; visible focus; reduced-motion-safe; missing values as `--`; no streaks, badges or
social comparison; named bands in words plus shape, never color alone; plain-language status
with "not medical advice"; the app shell (dark sidebar on desktop, five-item tab bar on
phones) so each prototype reads as a real page, not a floating mockup.

## 2. The ten prototypes

Open `prototypes/index.html` (gallery with live phone frames and a scheme switcher) or each
file directly; phone-size the window (390 px). Screenshots (390×844, plus desktop shots of
p09 and the gallery) are in `prototypes/shots/`; regenerate with `node prototypes/shots.mjs`
while a static server hosts the folder (see the script header).

| # | File | Direction | One-line idea |
| --- | --- | --- | --- |
| p01 | `p01-today-first.html` | Today first | Form as three numbers + plain status note; sport chips; tabs (Overview/Thresholds/Zones/History); record sheet. |
| p02 | `p02-season-ribbon.html` | Season ribbon | Full-width PMC with fresh window shaded + goal flag; 26-week load ribbon (recovery weeks outlined); gauges and cards below. |
| p03 | `p03-instrument-panel.html` | Instrument panel | Three dial gauges hero; annunciator lamps for data health (shape + color + word); range faders; threshold readouts. |
| p04 | `p04-morning-letter.html` | Morning letter | The page as a dated note: numbers inline, rules as footnotes; tables as an accordion appendix. |
| p05 | `p05-bento.html` | Bento | Tile dashboard; every tile is a doorway that opens a detail sheet (WHOOP pattern). |
| p06 | `p06-career-card.html` | Career card | Identity header (name, sports, goal, snapshot) + one card per sport with threshold, trend, evidence lamp, zones, suggestion. |
| p07 | `p07-night-cockpit.html` | Night cockpit | Dark "volt" scheme, glowing PMC, lightened zone hues, big tabular numerals; defaults to volt, scheme switcher still works. |
| p08 | `p08-chart-first.html` | Scope | Full-bleed PMC hero with range chips, fresh window + goal flag; numbers as a scrollable chip strip; tabs below. |
| p09 | `p09-split-rail.html` | Atlas | Sticky left rail (mini gauges, sport switch, primary action, data health) + section-nav column; folds to a top summary on phones. |
| p10 | `p10-one-pager.html` | One-pager | Single calm column: hero numbers, note, chart, weekly load, then accordions (thresholds, zones, history, record). |

Ideas borrowed from the earlier in-repo rounds: coach prototypes 1–4 (Clear desk tabs, Season
ribbon, Morning letter, Instrument panel lamps), the activity-detail prototypes' directions
(bento, dark cockpit, chart-first, split rail, one-pager) and their shared-data pattern, and
the settings prototypes' shell, tokens, icons and gallery mechanics.

## 3. Recommendation

- **Primary: p01 Today first** for phones — the day's form as three numbers with a plain
  status note is what WHOOP, Garmin and Xert all lead with; tabs keep the page from becoming
  the current wall of stacked sections; the record action lives in one sticky primary button
  and a bottom sheet.
- **Borrow from p02**: the season ribbon — the PMC with the fresh window shaded and the goal
  flagged is the single most informative picture on the page, and the 26-week ribbon gives the
  season a shape people know from TrainingPeaks and Intervals.icu.
- **Borrow from p03**: the annunciator lamps — data health (limited run history, activities
  left out, unknown checks) shown as shape + color + word. The biggest trust gain on the page
  and cheap: the data already exists.
- **Borrow from p05**: tiles as doorways — progressive disclosure so new data gets a new tile
  instead of lengthening the page.
- **Borrow from p10**: accordions for thresholds/zones/history and the record form, reached
  from the sticky action.
- **Keep from the current page**: the sport switch, "not medical advice", missing values as
  `--`, threshold suggestions that only fill a form, and the range switch.
- **Avoid**: p04's letter as the whole page (warm but slow for scanning numbers), and p07 as a
  default theme (it needs an AA contrast pass before it could ship; fine as a scheme option).

## 4. Open questions for the owner

1. Should the page keep the app-wide scheme (as these prototypes do via tokens) or get its own
   palette like the activity page's "Map and sheet" section allows?
2. Which three headline numbers are the defaults (fitness/fatigue/form here), and can the
   athlete reorder them (Apple Fitness pattern)?
3. Do thresholds and zones live in tabs (p01), accordions (p10) or tiles (p05)?
4. Is the data-health lamp panel (p03) in scope for the first implementation?
5. Dark theme (p07): a scheme option or a separate decision?
6. Fonts: the prototypes load Figtree/Spectral from Google Fonts; production is offline-first
   with a strict CSP, so any chosen face must be self-hosted and precached (same caveat as the
   coach prototypes).

## Repository references

- `src/routes/athlete/+page.svelte` — the current page.
- `src/lib/contexts/analysis/ui/form-gauges.ts` — PMC ranges, `classifyTrainingStatus`, gauge
  math (START 135 / SWEEP 270) and band definitions reused in `data.js`.
- `src/lib/contexts/analysis/application/queries/progress.ts` — `PmcSeries`, `latestForm`.
- `docs/prototypes/coach-wizard/` — sample athlete and style kit (reference bar).
- `docs/prototypes/settings/shared/` — tokens, kit, icons, gallery pattern.
- `proposals/activity-detail-redesign/` — the sibling proposal whose structure this follows.
