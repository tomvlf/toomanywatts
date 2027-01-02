# App UX review — 2027-01-02

Status: read-only review; no application source was changed and nothing was committed or pushed.
Reviewed commit: `dbac24d3` on `platform/app-ux-review`, in the isolated `tmw-app-ux-review` worktree.
`origin/main` was two commits ahead (`9b153ba4`, PR #113); those commits only change a Coach
training-days note and its test and are not covered by this review. The main checkout stayed clean.

Question: where does the app's current UX conflict with its own design rules, accessibility needs,
or data-honesty constraints, and what should be improved first?

Raw evidence: [main measurements](measurements.json), [targeted measurements](targeted.json),
[keyboard and focus](keyboard.json), [screenshots](shots/), [accessibility-tree snapshots](ax/).
Probes: [review.spec.ts](review.spec.ts), [targeted.spec.ts](targeted.spec.ts), [audit.ts](audit.ts).

## Verdict

The visual system is coherent and several important basics work well: the sampled dark and desktop
layouts are readable, normal keyboard tab stops have visible focus, sheets return focus, reduced-motion
sheet CSS works, and sampled missing sensor readings use `--`. The main problems are not cosmetic.

The highest-impact findings are:

1. **Some failure paths present invented or healthy-looking information instead of an honest unknown.**
   Home can draw placeholder workout hills after a failed read; Settings can show a healthy Intervals.icu
   wire when sync status could not be read.
2. **AI Settings can transmit the API key on opening the panel or leaving the key field, without an
   explicit model-list action.** The destination is the approved Mistral origin; the problem is the
   automatic trigger and the disclosure's description of the request.
3. **Two ride states remove controls the design says must remain available.** Landscape hides the only
   touch intensity/resistance/slope slider and shrinks Pause to 72 px; after the prescribed steps, only
   Finish remains and Space no longer pauses.
4. **200% text causes systemic loss of content and function** across shared navigation and multiple pages.
5. **The library workout player mislabels ramp phases.** The browser trace shows six warm-up pieces followed
   by `Interval 1 of 6` for a workout whose source prescribes three intervals.

Evidence labels below are deliberate: **Browser** means reproduced in Chromium with a capture or
measurement; **Source** means the code path was verified but the state was not triggered in the browser;
**Suggestion** means a design improvement rather than a confirmed defect.

## P0 — data honesty and consent

### 1. Home can invent a workout shape and hide the read failure — Source

`plannedWorkoutReader()` converts a failed workout read to `{ title: null, blocks: null }`
(`src/lib/planned-workout.ts:29-34`). Home then:

- adds today's workout with a hard-coded `60` minutes (`src/routes/+page.svelte:214`);
- substitutes `0.56`/`0.6` effort hills when steps are unknown
  (`src/lib/contexts/app-shell/ui/home/day-view.ts:63-68`,
  `src/lib/contexts/app-shell/ui/home/hills.ts:226`,
  `src/routes/+page.svelte:504-508`);
- discards hill/athlete failures with `.catch(() => {})` (`src/routes/+page.svelte:263`) and ignores
  threshold-read failures in `readAthlete()` (`:225-233`).

The hard-coded hour affects the fallback hill when the profile is unavailable; successful profiles use
their actual steps. Nevertheless, an unreadable workout can look like a real moderate-intensity or
one-hour session, with no error or `--`. That conflicts with AGENTS.md constraint 4 and DESIGN's
“The data draws it” and offline-honesty rules (`docs/DESIGN.md:154-155`, `:309-323`).

**Recommendation:** preserve the error and `null` through the view model. Omit the unknown shape, show
`--` plus the cause and a retry/next step, and use the actual session or workout duration. Never use a
plausible effort value as a substitute for a failed read. Add a failed-profile browser test that asserts
both the honest text and the absence of a fabricated hill.

### 2. Settings can show healthy two-way sync when sync status is unknown — Source

A failed `syncStatus()` becomes `sync = null` (`src/routes/settings/+page.svelte:222-226`).
`intervalsCard()` then maps a connected account with null sync to `{ on: true, text: "…both ways" }`
(`src/lib/ui/settings/live-values.ts:131-140`), and `FlowCard` draws that as a solid wire
(`src/lib/ui/settings/FlowCard.svelte:35-40`).

**Recommendation:** keep the failed `Result`, render an explicit unknown/problem state with cause and
retry, and draw the healthy solid wire only when current status is known healthy. Test connected +
failed status separately from connected + healthy and disconnected states.

### 3. AI Settings fetches models automatically with the key — Source; no request executed in this review

Opening AI Settings with a saved connection calls `fetchModels()` (`AiSettings.svelte:67-75`), and
leaving a typed key field calls it on blur (`:180-188`). `ListAiModels` reads the raw or saved key
(`src/lib/contexts/ai-chat/application/use-cases/ListAiModels.ts:27-36`), and the real catalog requests
`/models` with that key (`src/lib/contexts/ai-chat/infrastructure/gateways/mistral.ts:269-274`).

The origin is approved. The UX/consent problem is that merely opening the panel or blurring the field
can send the credential without a deliberate **List models** action. The general disclosure describes
question/chat/attachment contents, not this automatic key-only request and its triggers
(`src/lib/contexts/ai-chat/ui/messages/en.ts:38-44`).

**Recommendation:** remove automatic and blur fetching. Require an explicit **List models** or
**Connect** action, show a separate disclosure saying that only the key goes to
`api.mistral.ai/models`, and put failures beside that action. Add a network-spy test proving that opening
the panel and blurring the field send nothing.

## P1 — ride function, training meaning, and accessibility

### 4. Landscape ride removes the only touch difficulty control and undersizes Pause — Browser

At `844×390`, the targeted probe measured:

- `.vol` computed `display: none`; the intensity slider has a 0×0 box and is absent from the AX tree;
- Pause/main button **72×72 px**, below the project's 80–92 px ride-main-button rule;
- Back/Skip 56×56 px and +1 min 60×48 px.

Evidence: [landscape capture](shots/targeted-landscape-workout.png),
[AX tree](ax/targeted-landscape-workout.yml), [measurements](targeted.json).
The cause is the short-container rule at `LiveRecord.svelte:928-976`: `.vol { display: none; }` and
`.deck .main` becomes `4.5rem`. Workout intensity/resistance and course slope use this slider; without
virtual shifting, slope has no other touch difficulty control. This conflicts with
`docs/DESIGN.md:71`, `:104`, and `:360-372`.

**Recommendation:** let the disc yield first, keep the slider visible, and keep the main button at least
80 px. Add landscape tests for workout, free-ride resistance, and course slope—not only canvas/title/Pause
visibility. The existing ride spec checks 48 px buttons only at the default viewport
(`e2e/ride-record.spec.ts:349-361`).

### 5. After the last step, Pause and keyboard pause disappear while the ride continues — Browser + Source

The probe skipped through all 21 displayed steps. At `Workout done`:

- the only button was **Finish**, 92×92 px;
- there was no Pause button and no slider;
- pressing Space left `pausedVisible: false` and the same Finish-only screen.

Evidence: [done capture after Space](shots/targeted-workout-done-after-space.png),
[AX tree](ax/targeted-workout-done-after-space.yml), [full transition trace](targeted.json).
`LiveRecord.svelte:387-388` returns early when `view.done`; `live-view.ts:315-330` replaces the large
Pause action with Finish and removes the other buttons; `ride-session.svelte.ts:412` also leaves a running
workout to its own keyboard handler. DESIGN says the ride continues after the last step and that
pause/resume/finish and Space must remain available (`docs/DESIGN.md:360-372`, `:802-803`).

**Recommendation:** keep Pause beside Finish and make Space pause in the done state, or explicitly change
the design if this exception is intended. Update the done-state unit expectation at
`live-view.test.ts:429-442` and add a post-done keyboard/browser test.

### 6. Library ramps lose their phase and produce misleading interval labels — Browser + Source

For `sweet_spot_3x12min-3min_90pct_60min`, the source ZWO prescribes a 9-minute warm-up, **3 ×**
12-minute intervals with 3-minute recoveries, and a 6-minute cool-down. Ramps become one-minute steps,
so the browser trace has 21 active steps: six titled `Warm-up`, then `Interval 1 of 6` through
`Interval 6 of 6` with `Easy` recoveries, then seven titled `Cool-down`, followed by `Workout done`.
The targeted trace is in [targeted.json](targeted.json).

Ramps are deliberately split into 60-second constant ERG steps
(`src/lib/contexts/workouts/infrastructure/acl/swf.ts:12`, `:65-73`), but the executable/profile path
drops the original warm-up/main/cool-down phase (`src/lib/contexts/workouts/domain/services/profile.ts:512-553`).
`stepRoles()` then infers roles from effort. In this trace, the last three one-minute warm-up pieces are
called intervals 1–3, the three real main-set intervals become 4–6, and the final recovery plus the six
real cool-down pieces produce seven `Cool-down` titles.

**Recommendation:** preserve section/phase metadata through conversion and profiling. The 60-second ERG
expansion can remain an implementation detail, but labels should say which warm-up/cool-down piece is
active and number only the real main-set intervals. Add a ramp-workout test covering both targets and names.

### 7. At 200% text, shared navigation and multiple pages lose content and function — Browser

At a verified 32 px root font on `360×640`:

- **Home:** `73 days` overlaps `Very tired`, `This week` overlaps `Change`, and the week summary degrades
  to `1 h of 4`. [Capture](shots/text200-360x640-home.png).
- **Settings:** document horizontal overflow **63 px**, vertical overflow **3839 px**; values run off the
  right edge. [Capture](shots/text200-360x640-settings.png).
- **Calendar:** main vertical overflow **445 px** and horizontal overflow **24 px**; `Calend` and `73 day`
  are clipped and Start is not on the first screen. [Capture](shots/text200-360x640-calendar.png).
- **Coach:** main vertical overflow **168 px**; Gran fondo overlaps Week 7 and primary content falls below
  the fold. [Capture](shots/text200-360x640-coach.png).
- **Athlete:** document Y overflow **576 px**, main Y overflow **1106 px**; the first screen shows the form
  header/sport controls while the figure, thresholds, and editing controls are below it.
  [Capture](shots/text200-360x640-athlete.png).
- **Activities:** switch labels and values truncate (`Li…`, `M…`, `2…`) and titles break as `Ri de R…`.
  [Capture](shots/text200-360x640-activities.png).
- **Time machine:** tabs and headline clip. [Capture](shots/text200-360x640-time-machine.png).
- **Player:** the play button overlaps the workout title and the artwork disappears.
  [Capture](shots/text200-360x640-player.png).

Bottom-nav labels use `min(0.75rem, max(12px, 4vw))` (`AppNav.svelte:131-138`): 12 px normally and only
14.4 px at a 32 px root, where the project's `0.875rem` minimum is 28 px. `PageSwitch` intentionally uses
horizontal scrolling with no scrollbar (`PageSwitch.svelte:72-83`), but clipped selected tabs have no clear
scroll affordance. Settings also needs wrapping/`minmax(0, 1fr)` and compact large-text spacing, not just
a wider viewport.

**Recommendation:** build dedicated large-text layouts for shared nav, switches, cards, and artwork;
remove px-capped font formulas; allow wrapping and compact spacing; make any horizontal scroller visibly
discoverable. Add root-20/root-32 browser tests for overflow, clipping, overlap, and primary-action access
in English, French, and Dutch. This is a WCAG 1.4.4-scale issue, not cosmetic polish. The already
documented Calendar 125% small-phone fallback in `proposals/no-scroll-screens` is not reflagged here.

### 8. Home's accessible alternative omits workout facts and misnames the selected day — Source

`DayPicture.svelte:154-156` hard-codes the region label to `m.day_today`, even after another day is
selected. Hill labels and the computed target are inside `aria-hidden="true"` (`:202-206`), the target is
omitted entirely on low pictures (`:114-115`), and the drawings are hidden by `Drawing.svelte:31-36`.

**Recommendation:** label the region from the selected date and render a day-specific visually-hidden
summary/list containing the same steps, labels, and target at every size. Add an AX test for a non-today
selection and a short viewport. This is needed for DESIGN's accessible-data-visualization rule
(`docs/DESIGN.md:417-439`).

### 9. Touch-target measurements need systematic cleanup — Browser + Source

- The year heatmap measured **365/365 day cells at about 4.14×4.14 px** at `390×844`; every cell is under
  both 24 and 44 px. [Capture](shots/targeted-year-heatmap.png), [measurements](targeted.json).
  Nearest-day tapping within 24 px, roving arrow keys, and list alternatives exist
  (`YearHeatmap.svelte:64-99`), so this is **not** reported as an automatic WCAG failure. It is still
  extremely difficult to target deliberately.
- Calendar's goal flag measured **81.8×20 px** and its day-card link **118×34 px**. `DayCard.svelte:360-363`
  explicitly uses `display: inline; min-height: 0`.
- Athlete's missing-FTP button measured **24×45.6 px**.
- Home week buttons are about **40 px wide at 360 px**, versus 44.28 px at 390 px.

**Recommendation:** make the year overview scroll horizontally with larger cells or provide an explicit
larger day selector while preserving the year overview. Bring other primary controls to the project's
44 px normal/48 px ride minimum, or document and test a genuine inline/equivalent-target exception.

### 10. Coach can replace the whole usable page with one error line — Source

At `src/routes/coach/+page.svelte:773-774`, `overview && dayError` renders only a bare `role="alert"`
paragraph, even when `overview.decision.session` loaded. Today/Start/retry disappear, contrary to DESIGN's
requirement that a failed read say so while the rest of the page still shows.

**Recommendation:** render `TodayCard` from `overview.decision`, attach the error as its note, and offer
retry through `loadDay`. Add a partial-failure browser test.

## P2 — responsive layout, navigation, feedback, and motion

### 11. Portrait-tablet layouts are selected by width alone — Browser + Source

At `768×1024`, Home's hills become extreme/tall with a tiny rider, while Athlete and Time machine place
tall narrow art beside mostly empty panels. Calendar's stacked layout remains balanced and desktop
`1392×850` looks good.

Evidence: [Home](shots/season-768x1024-home.png),
[Athlete](shots/season-768x1024-athlete.png),
[Time machine](shots/season-768x1024-time-machine.png),
[Calendar comparison](shots/season-768x1024-calendar.png).
`HomeFrame.svelte:20-37`, `:125-135`, `AthletePanel.svelte:401`, and `TimeMachinePage.svelte:763` use the
same width-only `43.25rem` split.

**Recommendation:** add height/aspect-ratio-aware container queries; retain stacked layouts on portrait
tablets or cap artwork aspect ratio. Do not globally replace the layouts that already work.

Related source-only counterexamples: Home has no height-based side-by-side rule at `640×360`
(`HomeFrame.svelte:72-135` versus `docs/DESIGN.md:71`), and the shared Sheet switches to a side panel only
at 900 px (`Sheet.svelte:245-258`) although Settings requires one from 700 px
(`src/lib/contexts/app-shell/CONTEXT.md:76-77`).

### 12. Home delays Start and can let a pending navigation win — Source

`src/routes/+page.svelte:357-404` awaits 480 ms before `goto()` and has no cancellation check. A second
navigation during that wait can be overwritten by the pending `/player` navigation. `DayPicture.svelte`
also uses 720 ms day transitions and a 1000 ms opening timer (`:69-70`, `:136-137`), with 0.72/0.95 s
animations (`:442-469`), beyond DESIGN's 0.25–0.45 s and no-tap-delay rules (`:166-167`).

**Recommendation:** navigate immediately or cancel pending navigation on unmount/another navigation; keep
animation independent of navigation and within the project duration. Test Start followed immediately by a
different navigation.

### 13. Several navigation and keyboard behaviors need correction — Source unless noted

- Home renders page destinations as buttons and calls `goto()` (`src/routes/+page.svelte:391-396`,
  `:438-449`, `:522-553`), so they lack real-link behavior. Train anchors unconditionally
  `preventDefault()` (`TrainSheet.svelte:54-57`, `:84-96`), including modified clicks. Use anchors and
  intercept only unmodified primary clicks when page state must be passed.
- `WeekLands.svelte:89-97` handles only ArrowLeft/ArrowRight, not Home/End, despite DESIGN's real-control
  keyboard rule (`:162-165`). Add first/last-day selection, focus, and tests.
- `BackButton.svelte:18-23` calls `history.back()` whenever `navigation.canGoBack` is true, without proving
  the previous entry is in-app. External-entry impact is conditional and was not browser-reproduced; use
  known in-app history or the parent `href` otherwise.
- **Browser + Source:** sheet headings receive programmatic focus but have `outline: none`
  (`Sheet.svelte:52-57`, `:207-208`); `keyboard.json` records `outline: "none 3px …"` for both Train and
  Color scheme. `main.wrap:focus` is also removed at `base.css:594-595`. Keep the required focus target but
  provide a visible indicator. Focus **return** after closing works and is listed under positives.

### 14. Loading, disabled, undo, and stacked-sheet feedback is inconsistent — Browser + Source

- Calendar hides its not-ready loading text with `.visually-hidden`
  (`CalendarPage.svelte:217-219`); Library has only `aria-busy` and an empty `.waiting`
  (`LibraryPage.svelte:167-169`). Add visible `role="status"` text.
- Free-ride −/+ can look enabled before a target exists. `stepTarget()` returns null for a null target
  (`cockpit.ts:35-47`) and `RideSession.step()` returns without feedback
  (`ride-session.svelte.ts:384-387`). Disable/hide the buttons until a target exists or make the first tap
  establish one with feedback.
- **Browser:** blocked Chat starters are disabled but have `opacity: 1`, 60 px rows, muted text, and icons
  still in the action color (`rgb(71, 102, 69)`), so they look tappable. [Capture](shots/targeted-chat-blocked.png),
  [measurements](targeted.json). Hide them until connected or make the unavailable state and next action
  unmistakable (`ChatPage.svelte:252`, `:575-589`).
- Coach explicitly allows sheets to stack (`src/routes/coach/+page.svelte:101`) and opens another sheet
  without closing the first (`:685`), contrary to DESIGN rule 2. Close the opener before opening the next.
- Calendar Undo expires after six seconds; extension is only `onpointerenter`/`onfocusin`
  (`CalendarPage.svelte:207`, `:358-365`), which does not help touch users. Keep it until the next action
  or provide an explicit dismiss/longer touch-friendly timeout.
- The install action has no `/player`/`rideFocus` guard in either `offer()`/`promptInstall()` or its render
  (`src/routes/+layout.svelte:76-81`, `:175-183`, `:199`), unlike adjacent update controls. Exploitation
  requires a deferred install prompt; hide and guard it during a ride.

### 15. Motion rules have specific exceptions — Source

- `StartShelf.svelte:330-335` uses `pulse 1.5s … infinite`; `ChatPage.svelte:687` uses
  `beat 0.9s … infinite alternate`. Both are inside reduced-motion `no-preference`, but still conflict
  with DESIGN's “Nothing loops, pulses or moves by itself” (`:166-167`).
- Chat always calls `thread.scrollTo({ behavior: 'smooth' })` (`ChatPage.svelte:123-132`), including when
  reduced motion is requested. Use the preference in JavaScript too, as `RoadScene.svelte:85-88`,
  `:216-220` already does with `smooth` versus `instant`.

### 16. Settings and device recovery need clearer causes and permission feedback — Source

- Settings' activity-count read ignores failure and can leave an old/null value
  (`src/routes/settings/+page.svelte:177-180`); `readAll()` has no local rejection handler (`:238-252`).
  Some row values reduce failures to generic `Can't read` (`src/lib/ui/settings/live-values.ts:35-38`),
  although card errors are preserved. Settle reads independently and show each cause plus retry.
- Connected Intervals/AI network actions are disabled offline without an adjacent reason; the explicit
  offline line appears only in the disconnected forms (`IntervalsSettings.svelte:257-270`, `:293-296`;
  `AiSettings.svelte:174-176`, `:200-203`). Add “Offline — this action needs a connection” beside each
  affected action.
- Settings reconnect calls `module.reopen()` directly (`src/routes/settings/+page.svelte:321-328`); its
  switch has no rationale or `aria-describedby` (`FlowSwitch.svelte:12-18`). Cancellation is discarded there
  and in `ConnectAnyButton.svelte:33-47`, despite existing `afterRefusal()` copy. Reuse the shared picker
  rationale and refusal help, and expose status through `aria-describedby` and a live region.

## P3 — copy, artwork, and small-system debt

### 17. Copy and unknown-state presentation can mislead — Browser + Source

- Time machine copy produces `Today or 22 Dec` and `1 of 1 numbers better`
  (`src/lib/contexts/analysis/ui/messages/en.ts:453-457`; visible in
  [the 200% capture](shots/text200-360x640-time-machine.png) and the tablet capture). Use “Today vs 22 Dec”
  and make the subject explicit in the sentence itself (today or the comparison day), with correct
  singular/plural wording, rather than relying on the adjacent headline.
- An untitled activity uses `item.name ?? item.kindLabel` (`activity-list.ts:206`), while `ActivityRow`
  uses `kindLabel` again for `more` when distance is null (`ActivityRow.svelte:43-49`), producing `Ride`
  twice. Suppress the duplicate subtitle or replace it with useful metadata.
- Unknown calendar minutes map to height 0 but receive a solid 7 px minimum stub
  (`MonthBars.svelte:108`, `:259-263`). Use no bar or a distinct unknown/dashed treatment rather than a
  plausible effort-colored shape.

### 18. Player artwork emits negative SVG radii during enlarged-text resizing — Browser + Source

At 125% text, the Player console recorded two real errors: `<circle> attribute r: Expected length,
"-2.8047058823529…"` and `"-2.6294117647058…"` (`measurements.json`, label
`text125-360x640-player`). `src/lib/ui/art/train.js:194-197` computes `r` and `hub` without a lower bound,
and `:287-290` uses `hub - 1` as a clip radius. `ShelfDisc.svelte` renders when dimensions are merely
positive, without a safe minimum.

**Recommendation:** clamp radii or skip drawing below a minimum size; add a resize/large-text test that
fails on console errors. Do not suppress the errors. The separate once-per-route inline-style CSP message
is the already documented SvelteKit route-announcer issue in `base.css` and is not counted as a new
regression here.

### 19. Small-type rules need a shared audit — Source examples; not every instance was browser-measured

Examples include Library effort buttons floored at 13 px (`TimeAndEffort.svelte:495`), fixed 13 px map
credits (`ClimbsCanvas.svelte:471`, `GrowMap.svelte:419`, `RouteMap.svelte:520`), 12/13/14 px MapSheet
labels, `YearHeatmap.svelte` at `0.6–0.8rem`, `ActivityTable.svelte` arrows at `0.75rem`,
`DayPicker.svelte` months at `0.75rem`, and `GoalWarnings.svelte`/`RoadReport.svelte` code at `0.78rem`.
These should be consolidated into the same rem-based type-scale work as finding 7; first-screen measured
evidence is distinguished from these static examples.

## What already works well

- Clean `npm ci` completed with **0 vulnerabilities**; the production build succeeded (Vite 8.4.6, PWA
  244 entries, all JS 1,205,130 bytes gzip).
- The sampled Home tab order had visible outlines; Train and Settings sheets returned focus to their
  openers; Escape closed Settings back to `/settings` (`keyboard.json`).
- Reduced-motion Train sheet measured `transitionDuration: 0s`, `animationDuration: 1e-05s`,
  `scrollBehavior: auto`, with focus inside the dialog.
- Sampled dark-mode (`slate`) screens were consistent/readable; desktop `1392×850` layouts were balanced.
- Sampled live/paused/finish ride screens showed `--` for missing distance/load/sensor values, and primary
  Start controls had accessible names including `Start Free ride` and `Start Outside`.
- Default-size Home and Calendar respected the recent no-scroll work at the sampled phone sizes. Intentional
  list/Athlete scrolling and the documented Calendar 125% fallback were not reflagged.

## Recommended implementation order

1. **Trust and consent first:** findings 1–3. Add failure-injection and network-spy tests before changing UI.
2. **Ride safety and training meaning:** findings 4–6. Restore controls, then correct phase metadata/labels.
3. **Accessibility as a shared system:** findings 7–10. Fix nav/type/target patterns once, then apply them
   across pages; add the Home text alternative and Coach partial-error state.
4. **Interaction reliability:** findings 11–16. Cover navigation races, real-link behavior, visible loading,
   offline reasons, permission recovery, reduced-motion JavaScript, and touch undo.
5. **Polish with tests:** findings 17–19. Copy, unknown stubs, artwork bounds, and the shared type scale.

## Method and scope

- Clean dependency install and production build; production preview at `http://localhost:4173`.
- Playwright Chromium, Sage Light (`sage`) unless testing dark mode; seeded coach season and simulated
  rides; locale `en-GB`, timezone UTC.
- Welcome/first-use states and 16 routes: `/`, `/coach`, `/calendar`, `/activities`, one activity,
  `/athlete`, `/time-machine`, `/chat`, `/library`, `/editor`, `/player`, `/settings`, `/climbs`,
  `/heatmap`, `/routes`, `/privacy`.
- Viewports `360×640`, `390×844`, `768×1024`, `1392×850`; targeted ride landscape `844×390`.
- Dark mode at `390×844`; 125% and 200% text at `360×640` with verified root fonts 20 and 32 px.
- Keyboard tab order, sheets/focus return, reduced-motion CSS, simulated live/paused/finish ride screens,
  and four targeted probes for landscape controls, post-workout Space, year-cell sizes, and blocked Chat
  starters.
- The main audit's **10 passed** and targeted audit's **4 passed** mean the evidence-gathering probes
  completed. They are not assertions that the UX passed.

## Limitations

- Chromium only; no real phone, low-power GSM hardware, Bluetooth trainer, GPS, or screen reader. AX
  snapshots are not a substitute for VoiceOver/TalkBack/NVDA testing.
- No real AI, Intervals.icu, Strava, or tile request was made. Source-only findings are labeled and should
  be reproduced with failure injection before implementation.
- Empty and seeded states were sampled, not every dialog, error, language, or permission combination.
  French and Dutch layouts were not browser-audited in this review.
- Full-page captures can show fixed-nav or lazy-loading artifacts. Reported visual findings rely on
  viewport captures and DOM measurements; the welcome page's below-fold blank captures were not reported
  as defects.
- PR #113 (`9b153ba4`) was not reviewed; its diff is limited to `coach-day.ts` and its test.

## Reproduce

From the review worktree:

```bash
cd "/var/home/tom/Visual Studio/tmw/tmw-app-ux-review"
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

In another shell, with the preview running:

```bash
cd "/var/home/tom/Visual Studio/tmw/tmw-app-ux-review"
REVIEW_BASE_URL=http://localhost:4173 node scripts/one-at-a-time.mjs \
  ./node_modules/.bin/playwright test \
  -c proposals/app-ux-review-2027-01-02/playwright.config.ts
REVIEW_BASE_URL=http://localhost:4173 node scripts/one-at-a-time.mjs \
  ./node_modules/.bin/playwright test \
  -c proposals/app-ux-review-2027-01-02/targeted.config.ts
```

The shared `one-at-a-time.mjs` lock is intentional; do not replace it with bare Playwright invocations.
