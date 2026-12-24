# Too Many Watts design rules

These seven rules govern how every Too Many Watts screen is laid out, discloses detail, behaves
offline, works mid-ride, asks for permissions, draws charts and speaks. They apply to new UI and to
any existing screen a PR touches.

Scope and precedence:

- [AGENTS.md](../AGENTS.md) wins. Its platform constraints (no ride task over 50 ms, no servers or
  telemetry, local-only training data, null readings shown as `--`, typed confirmation, AA contrast,
  HTTPS Chromium only) are not restated as design options here; these rules describe how to meet
  them in the interface.
- Visual identity (logo, palette, type scale, illustration) belongs to the brand guidelines
  (`docs/brand-guidelines.md`, planned, not yet in the repository). This document does not define
  brand tokens. Colors come only from the tokens in [src/routes/base.css](../src/routes/base.css)
  (`--color-*`, `--action`), which [src/routes/schemes.css](../src/routes/schemes.css) overrides for
  each selectable color scheme. Never write a literal color in a component: add a token to
  base.css and give it a value in every scheme block that needs one. Canvas and Leaflet read tokens
  through `cssColors` and redraw on `onColorSchemeChange` ([src/lib/ui/css-color.ts](../src/lib/ui/css-color.ts)).
  `tests/agentic/color-tokens.test.ts` rejects literals and `tests/agentic/color-schemes.test.ts`
  checks AA contrast in every scheme. The home banner is a fixed dark panel in every scheme; the ride cockpit and
  climb pages follow the chosen scheme (a dark scheme suits riding at night).
- Each context's `CONTEXT.md` still says what that context must never do. These rules say what its
  screens must look and feel like.

## 1. Page anatomy

**Rule.** Every page answers one question. Its stats strip comes first, then one primary chart,
then a sortable data table holding the same data as that chart. Arrange those three blocks along a
Z-pattern: page title and stats strip across the top, the chart below, and the table or detail last.

**Why.** People scan dashboards rather than read them, so the three to five numbers that need
attention belong where the eye starts. A screen that tries to answer several questions answers none
of them well. "One or two chart types done well beat a dashboard full of metrics nobody asked for."
The table is not an extra: it is the accessible alternative to the chart (rule 6) and the fastest
way to find one exact value.

**Do**

- Pair the chart with its table the way `/climbs` pairs the elevation profile with the sortable
  climb table, and add the stats strip above it (totals such as climbs, total rise, steepest), which
  `/climbs` does not have yet.
- Keep the stats strip to three to seven values, each with its unit and, where it exists, a
  comparison (previous period, target or direction).
- Title charts with the question or the takeaway ("Where the climbs are"), not the data type
  ("Elevation chart").
- Let the table sort on every numeric column, with the sort state exposed via `aria-sort`.

**Don't**

- Put two equal-weight charts side by side and leave the reader to work out which matters.
- Offer a chart with no table, or a table that holds different data from its chart.
- Push the key numbers below the fold behind a hero image or explanatory copy.
- Draw more than four or five lines on one chart. Split the chart or let the user pick series in the
  drawer (rule 2) instead.

## 2. Progressive disclosure

**Rule.** Each page shows what most visits need. Settings, secondary metrics and optional series
live in one per-page customize drawer. Advanced features live on secondary screens. Nothing a user
needs to finish the page's main task sits more than one level deep.

**Why.** Phones give a fraction of the space, and hover does not exist on touch. Intervals.icu moved
"all the settings in one place" into a per-page customise drawer, with the page's actions on a
button a thumb can reach on phones. TMW ships that pattern on Activities and Climbs, and every
Settings panel is one.

**Do**

- Reuse the customize drawer of `ActivitiesPage` and `ClimbsPage`: a modal `<dialog>` that is a bottom sheet
  on phones and a side panel on wide screens; Escape closes it and focus returns to the opening
  button.
- Disclose detail on click or tap, never on hover alone.
- Show active filters as removable chips next to the drawer button, so a filtered view never looks
  like missing data.
- Move rarely used tools (CSV export, re-analysis, import of a single file) to a secondary screen or
  the end of the page.

**Don't**

- Scatter settings across modals, kebab menus and inline toggles on the same page.
- Hide anything critical (start, stop, save, a failure reason, a privacy disclosure) inside the drawer.
- Nest a drawer inside a drawer or a menu inside a menu.
- Remember a filter so silently that a later visit shows an apparently empty page. The explicit empty
  state must name the active filter.

## 3. Offline honesty

**Rule.** Every data surface states whether its data is current, stale, syncing or unavailable
offline, in text as well as an icon. Missing values show `--`. Nothing is faked, zero-filled or
shown as successful before it is.

**Why.** "Users of installed apps expect them to always work." TMW is installed, used in basements
with no signal and on low-power GSM phones, and its training data never leaves the device. Most
pages work fully offline; the few that do not must say so instead of hanging. A zero is a reading;
`--` is the absence of one, and confusing the two corrupts training decisions (AGENTS.md
constraint 4).

**Do**

- Label anything fetched or computed earlier with its time: "Catalog from 12 Dec, offline".
- Keep a network-only action visible but disabled, with the reason next to it: "Upload needs a
  connection".
- Show a connectivity indicator as icon plus text label, never color alone.
- Show the app shell's own offline page when a lazy route cannot load, never the browser's default
  offline page.
- Report partial results honestly: "212 imported, 3 skipped" with each reason.

**Don't**

- Render `0 W`, `0 bpm` or a flat line for a sensor that dropped out.
- Show an empty list during a failed load. Error, empty and loading are three different states.
- Show a success toast before the IndexedDB transaction or upload has committed.
- Install or activate a service-worker update mid-ride, or surprise users with a reload; prompt
  outside rides only.

## 4. Workout-time screens

**Rule.** The ride cockpit, the workout player and outdoor tracking work from one screen with
minimal taps. They have touch targets of at least 48 px, text of at least 16 px in `rem` so system
font scaling applies, and colours from the chosen scheme, AA in every scheme, so the rider picks a dark or
light scheme for the light they ride in. Each state has one
bold primary action.

**Why.** The rider is sweating, gloved, breathing hard, on a trainer in a dark pain cave or mounted
on handlebars outdoors. Touch precision is poor and attention is elsewhere. The guidance is "One
action per screen – one button, one decision, one goal" and "Big timer, current + next move only".
A Strava redesign case study enlarged its primary buttons by 42% for "cyclists' gloves, phone
mounts, and reduced touch precision". Saving taps must not cost control: "Do not automatically
advance exercises or change training targets to save taps."

**Do**

- Show elapsed or remaining time, current target, current power and the next step. Put everything
  else in the post-ride view.
- Make the single primary action (Start, Pause, Resume, Finish) the largest control, in a fixed
  thumb-reachable position, and make destructive ones (Discard) need a second step.
- Offer keyboard shortcuts for every in-ride action (Space to pause, arrows for target offset).
- Use the chosen scheme's tokens with AA contrast in every scheme, and test it outdoors in daylight.
- Condense the post-ride summary so it is fully visible without scrolling, then link to analysis.

**Don't**

- Require scrolling, a menu or a modal during an interval. Two deliberate exceptions on the ride
  cockpit, reviewed with the rider-facing design: the secondary step controls (back, skip, +1 min,
  intensity, ERG) sit in a single "More controls" disclosure below the primary actions, and each
  also has a keyboard shortcut and a controller-button mapping; and while a workout runs, the top
  status row (recording state, simulated and local-only tags, App and Devices buttons) is hidden —
  the start form marks the simulated choice and the saved activity keeps the local-only marking.
  Start, pause/resume, finish, save, discard and failure reasons never hide.
- Animate numbers, pulse backgrounds or add confetti. Respect `prefers-reduced-motion` everywhere and
  keep motion out of ride screens entirely.
- Auto-advance, auto-skip or rewrite targets on the rider's behalf.
  Steps that end when their prescribed time runs out are the workout itself, not an auto-advance.
  One deliberate exception is the **cadence bailout** in the workout player: under ERG, below 40 rpm
  for 3 s, the trainer drops to a light resistance so it cannot lock up, and ERG returns after 2 s at
  60 rpm or more. It is a safety release, not a training decision: the cockpit always says when it
  is active, it never changes the saved prescription, and without a cadence reading it stays off
  and says so.
- Take the wake lock or high-accuracy GPS without explicit opt-in.

## 5. Permissions in context

**Rule.** Bluetooth, Serial, Geolocation and notifications are requested only from a user gesture
on the screen that needs them. A plain sentence first explains why and what stays local, before the
browser picker appears. Unsupported platforms get an explicit message. Refusal leads to reduced
functionality, never a dead end.

**Why.** Browsers ask once and remember a no. Trigger prompts "only after providing an in-context
rationale to the user", and only when the feature is needed. The app shell stays usable in any
browser that can render it. Missing Bluetooth or Geolocation APIs are capability limitations at
the action that needs them, not an app-wide block.

**Do**

- Show "Connect trainer" on the cockpit with one line, e.g. "Chrome will list nearby Bluetooth
  devices. Readings stay on this phone." Clicking it opens the picker.
- Ask for GPS on explicit outdoor start, not at app launch, and say it is about once per second and
  stored only on the device.
- After a refusal or cancelled picker, explain how to retry and what still works: indoor ERG without
  GPS, manual workout without a trainer.
- Name the platform and the alternative in the unsupported message ("This browser cannot reach
  trainers. Use Chrome, Edge, Opera, Brave or Samsung Internet on Android or desktop.").

**Don't**

- Request any permission on page load, in onboarding, or from a timer.
- Hide the reason in a tooltip or a help page.
- Grey out a whole screen because one permission was refused.
- Fall back to simulated readings without marking them as simulated.

## 6. Accessible data visualization

**Rule.** Every chart meets AA: graphical elements at least 3:1 against their neighbors, text at
least 4.5:1. Meaning is never carried by color alone; patterns, direct labels and zone names carry
it too. Every chart has its data table. Legends and tooltips work from the keyboard, focus is
visible, and reduced motion is respected.

**Why.** WCAG requires "something beyond color is used to communicate meaning", and chart elements
"should all achieve a minimum 3:1 contrast ratio with their neighboring elements". Interaction
states, "like mouse hover, selection, and keyboard focus", are part of the chart's design. Power
zones are the core of TMW's charts and are color-coded by convention, so they are exactly where
color-only encoding creeps in.

**Do**

- Label zones by name and number (Z4 Threshold) in legends, tooltips and tables, as well as by color.
- Use texture, dash or direct labels to separate series. Following the workout tile's convention,
  intensity is also height.
- Make legend entries buttons that toggle series, with `aria-pressed`, as the workout profile chart
  does. Make the hover readout reachable by arrow keys on the focused chart; no chart does that yet.
- Give every canvas chart a text summary (`aria-label` or caption) stating its takeaway, plus the
  adjacent table.
- Start bar and area magnitude axes at zero. Keep live charts on capped-window Canvas 2D, and
  expose the current value as a text readout, updated no faster than once a second, not per sample.

**Don't**

- Pick zone colors without checking each against the chart background and its neighbors.
- Put information only in a tooltip.
- Animate chart transitions when `prefers-reduced-motion` is set, or animate live charts at all.
- Announce every sample through `aria-live`.

## 7. Data-first tone

**Rule.** Every screen speaks in metrics and plain sentences. Completion is acknowledged plainly with
the numbers. Advice says where it comes from. Privacy state is visible wherever data is stored or
could leave the device.

**Why.** TMW's users chose it for their training data, so the numbers come first. Trust also
depends on knowing what stays local: TMW's promise is that training, GPS and chat stay on the device unless
the user chooses an upload or an explicit AI request.

**Minimal text.** The interface explains itself through layout, labels and numbers, as the home
page does. No intro paragraphs, "how it works" sections, hints under fields or explanatory
footnotes. Labels are one to three words; status reads like `Loading…`, `Offline`, `Saved`,
`--`. Keep only text a constraint requires, as short as possible: "Not medical advice", the
disclosure before data leaves the device, typed-confirmation prompts, map attribution, and errors
(cause plus next step, shown only on failure). Methodology belongs in docs, not on screens.

**Do**

- Write "Workout complete · 1:02:14 · 48 TSS · IF 0.81" rather than "Crushed it! +50 XP".
- Label coach output as deterministic and rule-based ("Based on your last 6 weeks of load"), with a
  link to the rule, and state it is not medical advice. Label AI output as an advisor's
  opinion, and any plan change it made as AI-authored in the audit.
- Mark local-only data where it is created or shown ("Stored on this device only"), and show the
  disclosure before an upload or LLM request with exactly what will be sent.
- Write errors as cause plus next step: "Could not read the file: no timestamps. Export it again
  with timestamps."
- Feel free to add icons, emoji and other visual touches (a sport icon beside an activity title, for
  example), but treat them as a low priority. An icon may stand in for a word only when it has an
  accessible name and a tooltip with that word; otherwise keep the text.

**Don't**

- Use exclamation marks, streak pressure or guilt copy ("Don't lose your streak").
- Rank users against others or invent social comparison.
- Phrase advice as diagnosis or certainty.
- Describe local storage as "saved" in a way that implies a cloud account.

## Map and sheet: the activity page

`/activity/[id]` has its own design, chosen by the owner from ten prototypes: prototype 2, now only
in git history (`git show 57624c9:docs/prototypes/activity/p02-map-sheet.js`). The page follows that
prototype exactly. Where it and the seven rules disagree, this section wins, for this page only.

**Layout.** The route fills the page beside the app's navigation; the page itself never scrolls.
From 900 px of page width a 410 px sheet stands on the left and one line chart lies along the bottom.
Below that the sheet covers the bottom and holds the chart. It has three heights (at most 330 px,
62%, full), stepped by a tap or a key on its handle, or dragged. Without a route the workout's
skyline in zone colors, with its target dashed, takes the map's place.

**What differs from the rules above**

- Rule 1: the map comes first, then three headline numbers, then one list of the activity's own parts:
  climbs, intervals, kilometres or equal times. The sheet's lists show the same data as the drawings;
  the full sortable tables are in the "Charts and tables" dialog at the end of the sheet.
- Rule 2: there is no customize drawer on the page itself. The four route colors are direct choices
  on the map. The older drawer still belongs to the charts in "Charts and tables".
- Rule 7: "On this device only" stands in the "How this is calculated" dialog. The disclosure before
  an upload stays in the upload dialog, next to its button.
- Color and type: the page has its own palette (`--color-sheet-*` in base.css), the same in every light
  scheme, with one dark set for the dark schemes. Its typeface is Albert Sans, self-hosted and precached.
  Neither is used on another page. Zone colors stay the app's own `--color-zone-*`.

**What stays the same**

- One focus: a place on the map, a moment on the chart and a row in a list are the same selection
  (`SheetFocus`), and one readout names it. Nothing shows only on hover: the chart is a slider for the
  arrow keys, Enter marks both ends of a span, Escape lets go.
- The land around the route is drawn from the ride's own altitudes in the activity worker. It is
  the default ground and needs no request. With OpenStreetMap on (Settings), tiles take its place
  at the same fixed view, with the credit above the sheet or chart card. The land returns, with
  "Tiles unavailable", where tiles cannot load. Without altitudes the ground is one plain tint.
- "How did it feel?" saves on one tap, and the same tap again takes it back. A guess is only outlined; it
  is never stored.
- A missing value shows `--`, a missing load says why, a part of the page that cannot be read says so
  while the rest still shows.
- The moving cursor is its own layer, so sliding never redraws the map or the chart.

## Pull the road: the coach page

`/coach` has its own design, chosen by the owner from eleven prototypes: prototype 11, "Pull the
road", pinned at commit `c9fe5e4` as `docs/prototypes/coach-page/11-pull-the-road.html`, with
`core.js`, `base.css`, `art.css` and `art.js` beside it (that folder is still in the tree; the
activity page's prototype lives on only in git history). The build plan is
`proposals/coach-pull-the-road/README.md`. The page follows the prototype exactly. Where it and the
seven rules disagree, this section wins, for this page only.

**Layout.** While a plan shows, the page is full bleed: it fills the room the app's top bar, tab bar
and sidebar leave, and the road takes all of it. The road is a real vertical scroller with a sticky
stage: you pull the land towards the bike, which keeps its height, and letting go rolls to the
nearest week. Today's card sits at the bottom on phones; from 692 px of page width a 27 rem panel
stands on the right, the card on top and the week under the bike below it. The week's details open
as a sheet on narrow and stand in that panel on wide. Sheets are real `<dialog>`s with
`showModal()`: from below on narrow (at most 88dvh), from the right on wide (27 rem). Escape and a
tap beside a sheet close it, and focus returns to the control that opened it.

**What differs from the rules above**

- Rule 1: no stats strip, primary chart and sortable table. The road and today's card answer one
  question — what today asks of you — and a week's days are buttons on the road and in the week
  strip, not a table.
- Rule 2: no customize drawer. The plan's tools (change goal or days, all weeks, checks, heart rate,
  recording coverage, reset plan) live in the "Your plan" sheet behind the round button in the
  heading.
- Rule 4: this is not a workout-time screen, but its movement is capped all the same: the road
  redraws at most once per animation frame, and `prefers-reduced-motion` removes the opening ride,
  smooth scrolling, the bike's tilt and the far land's shift.
- Rule 7: minimal text and real numbers, `--` for a missing value. Colors come from the poster
  tokens (`--poster-*` in base.css), set on `.coach` for the plan's goal template, never as
  literals; type inside `.coach` runs at line-height 1.4 against the app root's 1.55.

**What stays the same**

- A missing value shows `--`; a failed read says so while the rest of the page still shows. Nothing
  is zero-filled, and no failure is shown as success.
- Keyboard: the arrow keys move the road one week (quick presses add up), Escape closes every sheet,
  and focus returns to where it was.
- Targets are at least 44 px, focus is visible, and reduced motion is respected everywhere.
- Colors stay tokens, checked for AA contrast in every scheme by `tests/agentic/color-tokens.test.ts`
  and `tests/agentic/color-schemes.test.ts`.

## The bottle: the athlete page

`/athlete` follows prototype 9 of `docs/prototypes/athlete/` ("The bottle"), chosen by the owner,
the way `/activity/[id]` follows its prototype. Where it and the seven rules disagree, this
section wins, for this page only.

**Layout.** The page answers one question: how fit, how fresh, and how that changed over the
year. The hero answers it with a bottle whose height is fitness (CTL) against the fittest of the
last twelve month-ends and whose fill is form (TSB as a share of fitness), the status in words
and the three numbers. A shelf of twelve bottles, one per month-end, is a slider (arrow keys,
Home/End, Page Up/Down, drag) that moves the hero to that month. Behind the hero a hand-drawn
scene: a road through the forest for a ride, a running track for a run. The sport switch in the
header drives the scene and the thresholds; the bottle always counts every sport's load, because
fatigue carries across sports. Beside the hero on wide screens, below it on phones, a panel of
rows opens sheets: the sport's thresholds (FTP or threshold pace, threshold heart rate, weight)
with their dated history, suggestions that only fill the form, a preview before saving, and the
training zones.

**What differs from the rules above**

- Rule 1: the hero illustration and the shelf replace the stats-strip / primary-chart /
  sortable-table arrangement. The shelf's data stands one disclosure down as a table (month,
  fitness, fatigue, form).
- Rule 2: the second level is the panel's sheets (a bottom sheet on phones, a side panel on wide
  screens), not a customize drawer; nothing sits more than one level deep.
- Rule 6: the bottle and the shelf are illustrations, not charts. The same numbers stand in the
  hero's definition list and in the shelf's table, and the slider's value text names the selected
  month and its status, so no meaning is carried by the drawing alone.

**What stays the same**

- Color: the hero world is fixed tokens (`--athlete-*` in base.css, like the goal posters);
  everything else takes the chosen scheme's tokens. The AA pairs are checked in
  `tests/agentic/color-schemes.test.ts`.
- Missing values show `--`, an empty page says "No load yet", "not medical advice" stays on the
  hero, suggestions never save by themselves, and removing a dated value asks first and
  leaves the date's other values.

## Rules by context

| Context                | Surfaces                                                                         | Rules that matter most                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| workouts               | `/workouts`, `/workouts/[id]`, `/library`, `/editor`, home                       | 1 (profile chart + calibrated stats row), 2 (progressive disclosure), 6 (zone colors with names)                                       |
| riding (via app-shell) | `/player` cockpit and workout player                                             | 4 (one screen, 48 px, no motion), 3 (`--` for dropped sensors, no update mid-ride), 5 (trainer connect)                                |
| devices                | trainer, sensor and Serial pairing in `/settings` and the cockpit                | 5 (gesture-driven picker with rationale, refusal paths), 3 (disconnects shown, never zero-filled), 7 (simulated sources marked)        |
| outdoor                | `/routes`, `/tracks/[id]`, GPS tracking, Strava import in `/settings`            | 5 (GPS on explicit start), 3 (import progress with per-entry reasons), 7 ("stored on this device only")                                |
| analysis               | `/climbs`, `/heatmap`, `/athlete` (The bottle); `/activity/[id]` (Map and sheet) | 1 (chart + table pairing as on `/climbs`, plus the stats strip), 6 (tables, contrast, keyboard legends), 3 (empty vs missing altitude) |
| coaching               | `/coach` (Pull the road), plan and session review                                | See "Pull the road: the coach page" above; 7 (real numbers, `--` for missing), 3 (failures reported, not faked)                        |
| ai-chat                | `/chat`, advisor panels                                                          | 7 (advisor label; AI writes audited), 3 (unavailable offline, stated), 5-style disclosure before any request                           |
| app-shell              | navigation, install/update, platform warning, offline shell                      | 3 (custom offline page, updates outside rides), 5 (unsupported-platform message), 4 (no wake lock without opt-in)                      |

New screens follow these rules from the start. When a PR touches an existing screen that breaks
one, it fixes the violation in the touched area or records it in the PR as follow-up.

## PR self-check

Paste this into the description of every PR that changes UI, and tick each box or explain why it
does not apply.

```markdown
### DESIGN.md self-check

- [ ] 1 Anatomy: stats strip first, one primary chart answering one question, adjacent sortable table
- [ ] 2 Disclosure: settings/secondary metrics in the page's customize drawer; nothing critical more than one level deep
- [ ] 3 Offline: stale/offline/syncing/error states shown in text; `--` for missing values; no zero-fill or premature success
- [ ] 4 Workout-time (if a ride screen): one screen, ≥48 px targets, ≥16 px rem text, scheme tokens only, one primary action, no motion
- [ ] 5 Permissions: requested from a gesture with a plain reason; refusal and unsupported paths still useful
- [ ] 6 Charts: ≥3:1 graphics / ≥4.5:1 text, not color alone, data table, keyboard legend and readout, reduced motion
- [ ] 7 Tone: metrics first, plain completion copy, local-only and disclosure states visible
- [ ] AGENTS.md constraints still met: no ride task over 50 ms, no server or telemetry
```

Accessibility and budget claims in the checklist are backed by the existing checks (`npm run check`,
the mocked browser flow under `e2e/` for UI changes) and by manual keyboard and reduced-motion passes.

## Sources

Progressive disclosure and dashboards:

- https://pixxen.com/blog/progressive-disclosure-saas/
- https://www.aufaitux.com/blog/dashboard-design-principles/
- https://www.designstudiouiux.com/blog/data-visualization-ux-best-practices

PWA and offline:

- https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Best_practices
- https://web.dev/articles/pwa-checklist
- https://blog.michaelsam94.com/pwa-offline-first-ui-patterns

Workout-time UX:

- https://sticklight.com/learn/how-to-build-workout-tracker-app
- https://www.zfort.com/blog/How-to-Design-a-Fitness-App-UX-UI-Best-Practices-for-Engagement-and-Retention
- https://github.com/justinahn711/weight-training-app/issues/134
- https://github.com/Chris4496/workoutTracker

Accessible charts:

- https://www.smashingmagazine.com/2022/07/accessibility-first-approach-chart-visual-design/
- https://www.smashingmagazine.com/2024/02/accessibility-standards-empower-better-chart-visual-design/
- https://m3.material.io/blog/data-visualization-accessibility

Activity and ride screens:

- https://stevenmerickson.com/strava.html
- https://dribbble.com/shots/23496803
- https://dribbble.com/shots/13830647
- https://www.behance.net/gallery/170731587
- https://forum.intervals.icu/t/intervals-icu-news-2026-09-23/132557
- https://www.cyclingnews.com/features/zwift-vs-mywhoosh-vs-rouvy-which-is-the-indoor-training-app-for-you
