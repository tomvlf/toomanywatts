# Too Many Watts design rules

"The look" says what a Too Many Watts page looks like. "Getting around" says where a page goes in the
menu and what Back does. The seven rules after them say how a page is laid out, discloses detail,
behaves offline, works mid-ride, asks for permissions, draws charts and speaks. Every new page follows
all three. So does a page that is redesigned. A small change to a page that still has the older look
follows "Getting around" and the seven rules and leaves its layout alone: a page is redesigned whole or
not at all.

Scope and precedence:

- [AGENTS.md](../AGENTS.md) wins. Its platform constraints (no ride task over 50 ms, no servers or
  telemetry, local-only training data, null readings shown as `--`, typed confirmation, AA contrast,
  HTTPS Chromium only) are not restated as design options here; these rules describe how to meet
  them in the interface.
- Colors come only from the tokens in [src/routes/base.css](../src/routes/base.css), which
  [src/routes/schemes.css](../src/routes/schemes.css) overrides for each selectable color scheme.
  Never write a literal color in a component: add a token to base.css. The one exception is
  `src/lib/ui/art/`, the copied drawings, which hold their own literal colors; everything that
  places them on a page still takes its colors from tokens. A surface token gets a value in
  every scheme block that needs one; a picture's tokens are fixed ("Color" below). Canvas and Leaflet
  read tokens through `cssColors` and redraw on `onColorSchemeChange`
  ([src/lib/ui/css-color.ts](../src/lib/ui/css-color.ts)). `tests/agentic/color-tokens.test.ts` rejects
  literals and `tests/agentic/color-schemes.test.ts` checks AA contrast in every scheme.
- There are no brand guidelines yet; the logo stays as it is.
- Each context's `CONTEXT.md` still says what that context must never do. These rules say what its
  screens must look and feel like.

## The look

Seven pages, each chosen by the owner from ten or more prototypes, set the look. Open them before you
design a new page. In January 2027 the owner had the pictures of Coach, Athlete, Home, Time machine and
Library redrawn; the previews named in the table show that look (open their `index.html`). The goal cards,
the season hill, the records of the Train page, the pool page, Routes and the empty pages followed in the
same style.

| Page         | Its question                | Its picture                                                                         | What you move            | See                                                                                                                                                                 |
| ------------ | --------------------------- | ----------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coach        | What does today ask of me?  | The season as a road, or open water, up to the goal, one stop per week              | Pull the road            | `docs/prototypes/coach-page/11-pull-the-road.html`, drawn as in `docs/prototypes/road-and-athlete/` and `docs/prototypes/water-road/`; built in `coaching/ui/road/` |
| Calendar     | What does this month ask?   | One month, every day a bar: taller is longer, color the effort, solid done          | Choose a day, drag a bar | `docs/prototypes/calendar/1-month-and-day.html`; built in `coaching/ui/calendar/`                                                                                   |
| Ride cockpit | What do I do now?           | The ride wound round a record, now under the needle                                 | Intensity, the buttons   | `docs/prototypes/ride/index.html#record--workout`; plan in `proposals/ride-record-cockpit`                                                                          |
| Athlete      | What can my body do today?  | You on the scales in a room, dressed for the sport, your three thresholds as labels | Open a label's sheet     | `docs/prototypes/time-machine/a1-your-body.html`, drawn as in `docs/prototypes/road-and-athlete/`; built in `analysis/ui/athlete/`                                  |
| Home         | What is there for me today? | Today as one landscape: the workout as mountains, you in the effort of the day      | Choose a day             | `docs/prototypes/home/16-your-rider-2.html`, drawn as in `docs/prototypes/home-time-library/`; built in `app-shell/ui/home/`                                        |
| Time machine | Am I better than I was?     | You today next to you on another day                                                | Slide through the year   | `docs/prototypes/time-machine/`, drawn as in `docs/prototypes/home-time-library/`; built in `analysis/ui/time-machine/`                                             |
| Library      | What fits my time and legs? | A road through the land of the effort, a stone for every hour                       | Slide yourself along it  | `docs/prototypes/home-time-library/`; built in `workouts/ui/library/`                                                                                               |

What they share: **one picture that is the data, a few large words and numbers, one obvious button,
and everything else one tap away.** Copy that recipe, not their drawings. A new page gets a picture of
its own, from the world of riding and running, that answers its own question.

Pages that are not about training data (settings, chat, privacy, an editor) need no picture. They take the
type, shapes, color and movement below, and the seven rules.

### Start here

1. Write the page's question in one sentence. Two questions make two pages, or a page and a sheet.
2. Find the picture in which the answer can be seen before anything is read, and say what each part of
   it stands for ("height is fitness, fill is form"). If a part stands for nothing, it is scenery and
   stays quiet. If the picture needs a legend, look for another one.
3. Choose the one thing the rider moves (a week, a month, a length, a place) and let it move the
   picture itself, not a control beside it.
4. Give the answer in one to three words, then at most three numbers.
5. Choose the one button. Put everything else in rows that open sheets.

### Layout

- **Edge to edge.** The page is full bleed: call `setBleed(true)` from `app-shell/ui/bleed.svelte.ts` in
  the route, and `setBleed(false)` on leaving. The page's root then needs
  `flex: 1; min-height: 0; margin-inline: 0`. No page margin, no width cap, no box around the picture.
- **Phone.** The picture takes at least the upper half, with the title and the round tools on it.
  Today's card, the rows or the controls sit at the bottom, where the thumb is. The first screen answers
  the question without scrolling at 390 x 844 and still shows the button at 360 x 640.
- **Wide**, from 43.25 rem of page width (a window of about 930 px): the picture takes all the room on the
  left, a panel of 24 to 27 rem stands on the right at full height and scrolls by itself. The words and
  numbers on the picture grow with it. Never a phone column in the middle of a wide screen.
- **On its side** (at most 480 px high): picture left, controls right.
- Use container queries on the page's root, because the navigation takes room from the window. A
  container query restyles what is inside the container, never the container itself, so the element that
  changes its grid is a child of the root.
- Side padding is 1.25 rem on phones and 1.5 to 2 rem on wide. Space separates things first, a hairline
  (`--color-border`) second, a box last. No cards in cards, no grid of equal tiles.

### Type

Figtree with tabular figures, set once on `:root` in base.css, and few sizes with large steps between them.
No component sets a typeface; a canvas reads it with `getComputedStyle(canvas).fontFamily`. A prototype's own
typeface stays in the prototype.

| Role                        | Phone                        | Wide                   | Weight  |
| --------------------------- | ---------------------------- | ---------------------- | ------- |
| The answer, or the title    | 2 to 2.75 rem, line height 1 | 3.4 to 4.5 rem         | 750-800 |
| The live number of a ride   | `min(17cqw, 9cqh)`           | `min(14cqw, 25cqh)`    | 700     |
| Numbers beside the answer   | 1.75 rem                     | 3 rem                  | 700     |
| Name on a card, sheet title | 1.5 to 1.75 rem              | the same               | 700-750 |
| Value in a row              | 1.1875 rem                   | the same               | 700     |
| Text and labels             | 1 to 1.125 rem               | up to 1.375 rem on art | 400-600 |

- Large text is set tight: letter spacing -0.02 to -0.04 em. The unit is smaller than its number (about
  half) and stands right after it.
- Emphasis is size and weight. No capitals for headings, no small gray label above every number, and
  nothing under 0.875 rem.
- A page title is visible only when it says something the navigation does not: the goal ("Gran fondo"),
  the moment ("Today"), the state ("Training well"). Otherwise the `h1` is `.visually-hidden`.

### Shapes

| Part          | Form                                                                                                                                                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main button   | `.go` in base.css, one per screen: a pill of 54 px, full width in a card or panel, `--action` on a surface, `.on-art` (paper) on a picture. One or two words, an icon only if it is known. Starting is always "Start". In a ride: a circle of 80 to 92 px. |
| Second button | `.go.quiet`: the same size, a soft fill; on a picture a 2 px inset line. Never two filled buttons side by side.                                                                                                                                            |
| Round tool    | A circle of 44 px (48 px in a ride) with one icon and an accessible name. On the picture: paper, or half-transparent paper.                                                                                                                                |
| Switch        | Two or three icons or words in one pill, the chosen one filled with ink. Real radio buttons underneath.                                                                                                                                                    |
| Card          | Radius 26 px, `--color-surface`, `0 10px 30px var(--color-lift)`. Only for what floats over a picture.                                                                                                                                                     |
| Row           | At least 60 px, full width: icon, name, value, chevron. A hairline between rows, no box around them. The whole row is the button.                                                                                                                          |
| Sheet         | `src/lib/ui/Sheet.svelte`, a `<dialog>`: radius 24 px, from below on phones (at most 92 dvh), from the right at full height on wide (30 rem). See rule 2.                                                                                                  |
| Pill on art   | A short fact on the picture (a week, a time), filled with the darkest ground, paper text.                                                                                                                                                                  |
| Icon          | One line, round ends, 2 to 2.4 px at 24 px, `currentColor`. No emoji as an icon.                                                                                                                                                                           |

Only what floats has a shadow. No borders round cards, no gradients as decoration, no glass, no glow.

### Color

- **One frame, many pictures.** The picture is the page's own; everything around it is the app's: the typeface,
  the surfaces, the buttons, the chosen item and the sheets. `tests/agentic/one-frame.test.ts` keeps it so.
- The picture has one strong sky or ground color and the tones of one family, from light and far to dark and
  near, plus one small loud accent (a flag, the drink). Two pages next to each other in the navigation do not
  share a picture.
- **The picture is the same in every scheme.** Its tokens stand once in base.css, `--poster-*` for
  landscapes or `--<page>-*`, and not in schemes.css. Everything on a surface (cards, rows, sheets) takes the
  chosen scheme's `--color-*`, so it follows dark schemes. A page has no surface, ink or accent tokens of its own;
  only colors that carry data (zones, grades, chart lines, the map's land) may stand beside the scheme's.
- **The main button is `--action`** on a surface and paper on a picture. **What is chosen is ink**:
  `background: var(--color-text); color: var(--color-surface)`, for a tab, a sport, a day and a filter alike.
- **Ink on art is one color**, checked against every tone it can stand on. Add each pair to
  `color-schemes.test.ts`: 4.5:1 for text, 3:1 for marks. Where text cannot keep that, give it a pill.
- Zone and grade colors keep their meaning and are used for nothing else. Zones are one set, `--color-zone-*`;
  pages that are dark in every scheme use its lighter twin, `--night-zone-*`. Sweet spot has a name, no color.
- The ride cockpit and the heatmap are the exceptions: the whole screen, controls too, has one dark palette in every scheme,
  because it is read at a glance in a dark room or in the sun.

### One ride

The same ride looks and reads the same wherever it stands. `tests/agentic/one-ride.test.ts` keeps the
formats, the effort names and the zone colors in one place.

- **Dates, durations and numbers** come from `shared-kernel/format.ts` ("4 Feb 2027", "1 h 15", "1,305"), clocks,
  paces and distances from `shared-kernel/units.ts`. Never `toLocaleString` or an own `Intl` format. A date a
  person reads is in words; `2027-02-04` is only for values.
- **Effort** is Easy, Medium, Hard or All out, from `shared-kernel/effort.ts`. Sweet spot is Hard.
- **Effort colors** are `--color-effort-*`: easy blue, long dark blue, hard orange.
- **A workout** is drawn by `lib/ui/effort/EffortShape.svelte`: time across, effort up, each step in its zone's color.
- **A workout's title** is the library's ("Sweet spot 2 × 20 min"), which `get(id)` returns. Never show the name in
  its file or its ID.

### The picture

- **Painted land.** Landscapes have one light, soft shadows, and real things in them: trees, fields, houses,
  boats. Depth comes from overlapping layers and paler distance. No outlines round everything and no photos.
  Keep what the owner asked for: water is open water with buoys, never a road; you are alone on your road; the
  land goes on behind a finish, so nobody seems to fall off.
- **You are a 3D figure**, the man or the woman of the Athlete page, with real proportions, a visible friendly
  face and a relaxed pose. The figures are made ahead of time from a model in `docs/prototypes/figures-3d/`
  (`node bake.mjs <figure>`) and stand as picture files in `src/lib/ui/art/figures/`. Only the files of the
  chosen person are kept for offline use, so a new figure needs a file for both and a name that
  `figure-files.ts` knows.
- **A worker paints the land** (`scene.worker.ts`, `painter.worker.ts`); the page only copies its layers on one
  canvas. So moving something never paints land, and no task is over 50 ms. Until the land is there, or when
  it cannot be painted, the page shows the plain colors of that land with its words and controls.
- **A page without anything to show gets a picture too**: `EmptyLand.svelte` with one of the lands of
  `empty-lands.js`. It says what will come (a road lights up, you meet yourself in a month) and keeps you clear
  of the words. Never a grey icon in an empty box.
- Only the hero of the public welcome page still uses the flat drawings (`welcome.js`).
- **The data draws it.** Every meaningful size, height, fill and position comes from a real value. A missing
  value leaves that part out or empty and shows `--`; it never gets a plausible shape.
- Scenery behind small or repeated parts is quiet: nothing busy behind the bottles or the figure.
- SVG for a still picture with up to a few hundred paths. Canvas 2D for anything that redraws during a
  ride or has a point per sample.
- The picture is `aria-hidden`; the words, the numbers and the slider beside it say the same (rule 6).

### Movement

- The picture answers the hand directly: it follows the finger, then settles on the nearest step. Under it
  lies a real control, a scroller, an `<input type="range">` or a `role="slider"`, so arrow keys, Home and End
  work and the value is spoken.
- One change is one move of 0.25 to 0.45 s, easing out. At most one opening movement per visit, and it never
  delays the content or a tap. Nothing loops, pulses or moves by itself.
- With `prefers-reduced-motion` every change is instant. During a ride rule 4 decides.

### Signs that it went wrong

- It opens with a row of equal number tiles, or with a card per topic.
- The picture could be removed and nobody would miss an answer.
- It has the coach's hills or the athlete's figure with other data in it.
- There is a sentence on the page that explains the page.
- Two buttons compete, or the button is below the first phone screen.
- It is a centered column on a desktop.

Before you show it, photograph it at 390 x 844, 360 x 640 and 1392 x 850, in a light and a dark scheme, with full,
little and no data, and lay it beside the three pages above.

## Getting around

**Rule.** Five tabs lead to every page, one tap opens a tab, and Back always returns to where the rider was.
Every screen shows which tab it belongs to.

**Why.** People use a menu they can see far more than a hidden one, and they expect Back to undo their last
step: close the sheet, or return to the same place in the list. A page that loses the place or marks no
tab makes them start again from Home.

**The menu.** It is defined once, in `src/lib/contexts/app-shell/ui/nav.ts`, and takes three forms:

| Window         | Form                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------- |
| Under 700 px   | A bar at the bottom: Home, Coach, the big round Train button, Activities, Athlete           |
| 700 to 1099 px | The same five in a narrow rail on the left, also on a phone on its side                     |
| From 1100 px   | A sidebar that links every page directly, with no Train button and no switch above the page |

- Coach, Activities and Athlete hold several pages. Below 1100 px a switch above the page leads to the others
  (`PageSwitch.svelte`), with a round button for a page that is used less (Chat, Settings).
- Train opens a sheet: today's session if there is one, Free ride, Library, Routes.
- During a ride the menu is gone (`setRideFocus`, rule 4).

**Where a new screen goes**

1. If it answers the same question as an existing page, it is a sheet or a row there (rule 2), not a page.
2. If a rider opens it for its own sake, it is a page in the tab it is closest to. Add it to `PAGES` and to that
   tab in `NAV_GROUPS`, with an icon in `NavIcon.svelte`. That puts it in the switch and the sidebar.
3. If it shows one thing from a list (a ride, a climb, a workout), it is a detail page. Keep it out of the menu.
   Its tab stays marked when its address starts with that of the list (`/climbs/[id]`); otherwise add the address to
   `BELONGS`.
4. Every page gets a name in `page-titles.ts`. Its test fails when a route has none.

**Do**

- Give a detail page `src/lib/ui/BackButton.svelte`, top left, with the page it belongs to as `href`: that is where
  it goes when the rider came from outside the app. Nothing else on the page leads back.
- Let the layout handle Back in sheets. It closes any open modal `<dialog>` before it leaves the page. Only a dialog
  that the address opens (`/settings#devices`) carries `data-in-address`.
- Return a list exactly as it was. The layout restores the scroll position; filters, sort order and the number of
  rows shown go into a `snapshot` (see `ActivitiesPage.svelte`).
- Replace the address instead of adding to the history when the rider changes a view or steps to the next item
  (`goto` with `replace: true`, `data-sveltekit-replacestate` on a link). One Back then leaves.
- Use one name for a page in the menu, the browser title and links to it. Every menu item has its name in
  words. A round button has an icon only, so it needs an `aria-label`.
- Use real links for pages and buttons for actions, so a page can open in a new tab.
- Link a thing to the things it belongs to, both ways: an activity to its planned workout, its week and its climbs
  (`SheetLinks.svelte`), a climb's attempts and a road on the heatmap to their activities, a done workout in the
  calendar to its activity. A thing with nothing to link to shows no row.
- Keep a place on the map the rider looked at in memory only, never in a `snapshot`: the browser stores those
  (see `HeatmapPage.svelte`).
- Keep fixed and sticky parts clear of the menu: use `--sidebar-width` and `--switch-height` from base.css.

**Don't**

- Add a sixth tab, a More tab, a hamburger menu, tabs the rider can arrange, or a bar that hides on scroll.
- Build a second menu inside a page, or a switch within the switch.
- Put the name of a ride, climb or place in a page title, or a search text in the address. Browsers can sync
  their history (AGENTS.md, constraint 1).
- Leave a page without a fixed way in. A link in a list or card that can be empty does not count.

Changing the tabs themselves is the owner's decision. The owner chose this menu from four clickable
prototypes (`docs/prototypes/navigation/`, number 3).

## 1. Page anatomy

**Rule.** Every page answers one question, with one picture. The answer stands in words and at most
three numbers on or beside it. One button does what most visits come for. The numbers behind the picture
are one tap away, as rows, a sheet or a sortable table.

**Why.** People scan a screen rather than read it, so the answer belongs where the eye starts. A
screen that tries to answer several questions answers none of them well, and a picture is read faster
than a row of figures. The table is not an extra: it is the accessible alternative to the picture
(rule 6) and the fastest way to find one exact value.

**Do**

- Say the answer first, in plain words ("Training well", "Hard ride", "Interval 4 of 7"), then the
  numbers, each with its unit or label.
- Order the page: picture with the answer, the one button or card, the rows, the table last.
- Let a table sort on every numeric column, with the sort state exposed via `aria-sort`, and hold the same
  data as the picture or chart it belongs to.
- Where exploring data is the page's whole purpose (an activity, a comparison), let the map or chart be the
  picture: large, edge to edge, with the list beside or below it.

**Don't**

- Open with a stats strip, a dashboard of tiles or two charts of equal weight.
- Offer a picture or chart with no list or table behind it, or one that holds different data.
- Push the answer or the button below the first screen.
- Draw more than four or five lines on one chart. Split it or let the user pick series.

Pages with the older look (`/workout/[id]`, `/editor`, `/privacy`, `/climbs/[id]` and others) keep their layout
until they are redesigned. New pages do not copy it.

## 2. Progressive disclosure

**Rule.** Each page shows what most visits need. Everything else is a row, a round button or a part of the
picture that opens a sheet. Nothing a user needs to finish the page's main task sits more than one level
deep. Advanced features live on secondary screens.

**Why.** Phones give a fraction of the space, and hover does not exist on touch. A row that shows its value
("FTP 255 W") already answers most visits; the sheet behind it is for changing it.

**Do**

- Use a real `<dialog>` with `showModal()`: from below on phones, from the right on wide screens. The title takes
  the focus; a close button, Escape and a tap beside it close it; a drag that starts inside does not (only the coach's week can be pulled down, `pull`); focus
  returns to the opening control. `src/lib/ui/Sheet.svelte` does all of this and is the only one: `large` for
  tables and search, `night` for the ride. Only the ride's full-screen live map is a `<dialog>` of its own.
- Put the page's own tools behind one round button in its heading ("Your plan" on Coach).
- On wide screens, show in the side panel what a phone keeps in the first sheet.
- Disclose detail on click or tap, never on hover alone.
- Keep filters in the sheet that searches, where the list shows what they do (Activities, Climbs). A filter that
  still works after its sheet closes stays visible on the page, so a filtered view never looks like missing data.
- Move rarely used tools (CSV export, re-analysis, import of a single file) to a secondary screen or
  the end of the page.

**Don't**

- Scatter settings across modals, kebab menus and inline toggles on the same page.
- Hide anything critical (start, stop, save, a failure reason, a privacy disclosure) in a sheet.
- Open a sheet from a sheet, or a menu inside a menu.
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
font scaling applies, and one dark palette in every scheme, AA throughout. Each state has one
bold primary action. The owner chose the Record cockpit for these screens (`proposals/ride-record-cockpit`);
`/player` follows it — see "The record: the ride cockpit" below.

**Why.** The rider is sweating, gloved, breathing hard, on a trainer in a dark pain cave or mounted
on handlebars outdoors. Touch precision is poor and attention is elsewhere. The guidance is "One
action per screen – one button, one decision, one goal" and "Big timer, current + next move only".
A Strava redesign case study enlarged its primary buttons by 42% for "cyclists' gloves, phone
mounts, and reduced touch precision". Saving taps must not cost control: "Do not automatically
advance exercises or change training targets to save taps."

**Do**

- Show elapsed or remaining time, current target, current power and the next step. Put everything
  else in the post-ride view.
- Make the number the rider steers by the largest thing on the screen, and show how far it is from the
  target in form as well as color and words ("34 W under").
- Let the picture give way first when room is short; the numbers and the main button never shrink below their
  minimum, and nothing scrolls.
- Make the single primary action (Start, Pause, Resume, Finish) the largest control, in a fixed
  thumb-reachable position, and make destructive ones (Discard) need a second step.
- Offer keyboard shortcuts for every in-ride action (Space to pause, arrows for target offset).
- Check AA contrast in the palette, and test it outdoors in daylight.
- Condense the post-ride summary so it is fully visible without scrolling, then link to analysis.

**Don't**

- Require scrolling, a menu or a modal during an interval. On the record the secondary step
  controls (back, skip, +1 min) stand beside Pause with the intensity or resistance slider below
  them, and each also has a keyboard shortcut and a controller-button mapping; the sensors and
  options sheet opens only from the start shelf or the pause panel, never over a running
  interval. Start, pause/resume, finish, save, discard and failure reasons never hide.
- Animate numbers, pulse backgrounds or add confetti. The only movement allowed on a ride screen is a
  reading that moves because it changed, such as the Record's label growing against its target ring. It
  stops when the reading is steady, and `prefers-reduced-motion` makes it jump.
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
it too. Every chart, and every picture that shows data, has its data table or list. Legends and tooltips
work from the keyboard, focus is visible, and reduced motion is respected.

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
  table.
- Treat a picture that shows data as an illustration: hide it from screen readers, put the same facts in the
  text beside it, and give what moves it a value text that names the moment and the answer ("March:
  Training well").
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
- Let an icon stand in for a word only when it is known (play, pause, close, ride, run) or has a tooltip with
  that word, and always give it an accessible name. Otherwise keep the text.

**Don't**

- Use exclamation marks, streak pressure or guilt copy ("Don't lose your streak").
- Rank users against others or invent social comparison.
- Phrase advice as diagnosis or certainty.
- Describe local storage as "saved" in a way that implies a cloud account.

## Map and sheet: the activity page

`/activity/[id]` has its own design, chosen by the owner from ten prototypes: prototype 2, now only
in git history (`git show 57624c9:docs/prototypes/activity/p02-map-sheet.js`). The page follows that
prototype exactly, inside the shared frame (see Color). Where it and the rest of this document disagree, this section wins, for this page only.

**Layout.** The route fills the page beside the app's navigation; the page itself never scrolls.
From 900 px of page width a 410 px sheet stands on the left and one line chart lies along the bottom.
Below that the sheet covers the bottom and holds the chart. It has three heights (at most 330 px,
62%, full), stepped by a tap or a key on its handle, or dragged. Without a route the workout's
skyline in zone colors, with its target dashed, takes the map's place.

**What differs from the rules above**

- The look: the sheet stands on the left on wide screens, and the picture is a map, with a chart along the
  bottom.
- Rule 1: the map comes first, then the headline stats — the key numbers at a glance, the way
  Strava leads with them: distance, time, speed or pace, climbing, and power or heart rate on a
  route; time, power, normalized power and load indoors. Each row of the activity's own parts
  (climbs, intervals, kilometres or equal times) carries a proportional bar in its channel's color,
  sized against the largest value in the list, so the list reads at a glance like Strava's splits.
  The sheet's lists show the same data as the drawings; the full sortable tables are in the
  "Charts and tables" dialog at the end of the sheet.
- Rule 2: the four route colors are direct choices on the map. A customize drawer still belongs to the
  charts in "Charts and tables".
- Rule 7: "On this device only" stands in the "How this is calculated" dialog. The disclosure before
  an upload stays in the upload dialog, next to its button.
- Color: `--color-sheet-*` in base.css holds only the map's land and the chart lines, the same in every light
  scheme, with one dark set for the dark schemes. Surfaces, text and buttons are the scheme's.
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
- Start is a compact 44 px action beside Delete, not a full-width button. Delete opens a confirmation
  sheet; only its explicit Delete activity button removes local data and recalculates Coach.
- A missing value shows `--`, a missing load says why, a part of the page that cannot be read says so
  while the rest still shows.
- The moving cursor is its own layer, so sliding never redraws the map or the chart.

## Pull the road: the coach page

`/coach` has its own design, chosen by the owner from eleven prototypes: prototype 11, "Pull the
road", pinned at commit `c9fe5e4` as `docs/prototypes/coach-page/11-pull-the-road.html`, with
`core.js`, `base.css`, `art.css` and `art.js` beside it (that folder is still in the tree; the
activity page's prototype lives on only in git history). The build plan is
`proposals/coach-pull-the-road/README.md`. The page follows the prototype exactly, inside the shared frame (see Color). Where it and the
rest of this document disagree, this section wins, for this page only.

**Layout.** While a plan shows, the page is full bleed: it fills the room the app's tab bar
and sidebar leave, and the road takes all of it. The road is a real vertical scroller with a sticky
stage: you pull the land towards the bike, which keeps its height, and letting go rolls to the
nearest week. Today's card sits at the bottom on phones; from 692 px of page width a 27 rem panel
stands on the right, the card on top and the week under the bike below it. The week's details open
as a sheet on narrow and stand in that panel on wide. Sheets are real `<dialog>`s with
`showModal()`: from below on narrow (at most 88dvh), from the right on wide (27 rem). Escape and a
tap beside a sheet close it, and focus returns to the control that opened it. On narrow the card's last
button names the week under the bike and opens it, and so does a swipe up on the card. Pulled down more
than 110 px from its top, the week's sheet closes.

The land is painted ahead in parts and copied for each step (`coach-land.js`, `coach-water.js`,
`coach-pool.js`), and you ride, run, swim or row as you pull. In swimming and rowing the small buoys lead
the way and the weeks are the large numbered ones; the 1,500 m is an outdoor pool.

**What differs from the rules above**

- Rule 1: a week's days are buttons on the road and in the week strip, not a table.
- Rule 2: the plan's tools (change goal or days, all weeks, checks, heart rate, recording coverage, reset
  plan) live in the "Your plan" sheet behind the round button in the heading.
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

## Your body: the athlete page

`/athlete` follows prototype A1 of `docs/prototypes/time-machine/` ("Your body"), chosen by the
owner; the build plan is `proposals/your-body-and-sunny-side/README.md`. Where it and the rest of
this document disagree, this section wins, for this page only.

**Layout.** The page answers one question: what can the athlete's body do today, and nothing about
the past. The picture fills the art: you on the scales in a room, dressed for the sport (the helmet under
your arm for a ride, a running cap, a swimming cap with goggles, an oar), the land of the sport in the
window and a cat that looks up. With it stands the day's form in words at the top left ("Today", the status word and its line). The sport switch and the figure switch (woman or man, kept on the
device) stand in the picture's top right. Three labels on the figure are the buttons: threshold
heart rate with the measured resting and highest heart rate under it, FTP or threshold pace (with
watts per kg when both are known), and weight. Each label's value opens the threshold sheet;
a suggestion shows as a mark on the label, and tapping the mark saves it in one tap, as the
sheet's Use and Save would. Below the picture on a phone and beside it on a wide screen,
one zones table shows seven rows with watts or the sport's pace unit (min/km, or min/100 m for
swimming) and heart rate together, and "Not medical advice" under it. Swimming has no authored pace
zone table, so those cells stay `--` rather than borrowing the running zones. The same goes for rowing:
no usable source for its zones was found, so both columns show `--`.

**What differs from the rules above**

- Rule 6: the figure is an illustration, hidden from screen readers; everything it says is in the
  labels, which are real buttons with accessible names, and the zones table behind it.
- The figure's colors are fixed tokens (`--body-*` in base.css, one palette per figure, like the
  goal posters); the labels are white with the figure's ink in every scheme.

**What stays the same**

- Missing values show `--` on their own; an empty page says "No load yet"; a suggestion saves
  only on the tap of its mark, never by itself, and removing a dated value asks first and
  leaves the date's other values.
- The bottle and its scene live on the Bottles tab of the Time machine; the Home tile and the
  activity's "Fitness and form" link lead there.

## Sunny side: the Time machine

`/time-machine` follows prototype 1 of `docs/prototypes/time-machine/` ("Sunny side"), chosen by
the owner; the build plan is `proposals/your-body-and-sunny-side/README.md`. Where it and the rest
of this document disagree, this section wins, for this page only.

**Layout.** The page answers one question: am I better than I was? The picture stands first with
the answer in words (a line, big words, a line under); the panel under it on a phone and to its
right on a wide screen holds four tabs: **Numbers** (a road, or buoys, between the sunny side of today and
the dusk of the other day, the better value large), **Climbs** or **Races** (a mountain with hairpins or the
last metres to the flag, with both of you in it; the faster one is ahead), **Power** or **Pace** (today's line
as a hill, time across and output up, both logarithmic; you slide sideways along it to a duration, what you
gained lies as a strip on top, and the gap between both values is the big number) and **Bottles** (today's and
the other day's bottle on a wall in the land of the sport). Below the tabs: the places on Climbs and Races,
the year as an orange hill of fitness with a dot for the other day, and Year ago, Best and
Month ago. On a phone the picture and panel share the available height: compact spacing follows the
page's actual height, the tabs, year and quick days stay on the first screen, and the picture yields
and scrolls inside itself only when its larger content cannot fit. On a tall picture the hill and the
mountain get more sky, not a steeper slope. Names with a value never lie on each other. Short landscape keeps
the side panel but uses compact horizontal place chips. The words say who wins on every tab.

**What differs from the rules above**

- The look: the picture stands left on wide screens with a 26 rem panel on the right; there is no
  main button. The page only looks back.
- Movement: a race of 1.4 s after choosing a tab, place, sport or quick button, none while
  dragging and none with reduced motion. A drag moves the day; the words update on release.
- Rule 6: the pictures are illustrations and hidden from screen readers. The numbers are a table,
  the words are a live region that does not announce every step of a drag, and the sliders speak
  their value.

**What stays the same**

- Color: the names, the year and its line have fixed tokens (`--time-*`, with their AA pairs in
  `tests/agentic/color-schemes.test.ts`). Each land brings the color of its words and its sky; `pictures.test.ts`
  checks that those can be read. The panels take the scheme's own.
- Climb times are estimates and say so. So does Power, unless both days have a best effort of exactly
  that duration. Their method and every constant are in
  `docs/coach-evidence.md`. Nothing on this page feeds the coach, a plan or a target.
- A value the app does not know on a day shows `--` and the hill has a gap there: a later
  threshold is never used for an earlier day. A day before the first known weight borrows today's,
  and says so ("with today's weight", "W per today's kg"). What today lacks is one link away, on
  Athlete.

## At the pool: the card beside the water

`/pool/[id]` follows `docs/prototypes/home/19-at-the-pool.html`: the whole swim in large letters, one
lane for each step. You swim in the lane that is next; "Next" or a tap moves on, and the page keeps your
place for that day. It records nothing. The menu is hidden, the screen stays on only after a tap on the
sun, and "Type it in" opens the same sheet as the activities page, with the distance already in it.

**A sport shows once it is yours.** Coach offers every sport to everybody. Athlete, Time machine,
Library, Activities, the editor and the calendar show swimming and rowing (`onceUsed` in `sports.ts`)
only when there is an activity, a threshold or a plan in them (`offeredSports`, `shownSports`). Train
offers only what can be recorded: never a swim, and a row once somebody rows.

## Blocks and rail: the activities page

`/activities` follows prototype 11 of `docs/prototypes/activities/` ("Blocks and rail"), chosen by
the owner, with the owner's later list-first revision described below. The full plan lives in
`proposals/activities-blocks-and-rail/README.md`. Where it and the rest of this document disagree,
this section wins, for this page only.

**Typing a swim in.** A phone cannot record in the water, so somebody who swims gets a round "+" beside
the switch. It opens the sheet "Your swim" (`TypedSwimSheet.svelte`, also on Home and at the pool) with
when, distance, time and how hard. Nothing is filled in that the app does not know. Without a threshold
pace the load stays `--`. A matching watch import on the same local day and within 20% of its distance
replaces the typed swim and keeps its plan link and its effort.

**Layout.** The page opens on **List**: everything you ever did as a scrollable list with month
headings, without a diagram or a week total. An explicit **List / Month / Year** switch chooses the
screen. Month and Year show every activity as a block on a canvas, as tall as it was long, above the
same list; a rail along the right edge takes you to any month. One `day` decides everything: the
chart, the list position and the rail agree on the same day. A month has one button per day. Its
single real activity opens directly, several open the day sheet, and an empty day is disabled. On
narrow screens the month scrolls horizontally to keep day targets usable and the selected day in
view. The Numbers heatmap uses the same real-activity filter; a day with none opens an explicit
empty day sheet.

**What differs from the rules above**

- Rule 1: List is the default and needs no picture. In Month and Year the picture (blocks on canvas)
  is the data, and the list behind it carries every activity with its numbers.
- Rule 2: no customize drawer. Search, filters, sort and column choice live in the Search sheet;
  the Numbers sheet holds the period's totals, the split by kind and, for a year, the month list
  and heatmap.
- Color: the sports have their own colors (`--color-activities-*` in base.css, with a dark set in
  schemes.css): they name a sport, never an effort. The AA pairs are checked in
  `tests/agentic/color-schemes.test.ts`.

**What stays the same**

- Missing values show `--`; a partial total carries a `+` and is read out as "at least".
- Simulated activities are labelled and never counted in totals, drawn as blocks or shown in day sheets.
- Undated activities sit at the end of the list under "No date".
- Letters, buttons, dates, numbers and sheets are the app's (`Sheet.svelte`, `format.ts`).
- The page is full bleed (base.css `main.bleed`), keyboard operable, and respects reduced motion.
- Back from an activity returns to the same period and place in the list; Back closes a sheet.

## Map and list: the climbs page

`/climbs` follows prototype 2 of `docs/prototypes/climbs/` ("Map and list"), chosen by the owner from ten. The plan is
`proposals/climbs-map-and-list/README.md`. Where it and the rest of this document disagree, this section wins, for
this page only.

**Layout.** The page answers one question: which climbs are here, and which have I ridden? One full-bleed map holds
every climb of the catalog and the athlete's own hills; a hill in both is one climb. The list holds the climbs in the
free part of the map and says how many are ridden. On phones it lies over the map from below, in three heights,
dragged or stepped by its button. From 900 px of page width it is a column of 23 rem on the left. On top stand search
and the places: the areas the athlete rides in come first, and the map opens on the first of them. Tapping a dot, a
road or a row opens the climb's sheet: the hill as a slider, its numbers, a name if it has none, and every time up it.
A catalog climb not ridden yet has "Want to ride" instead; climbs on that list come first under "To ride".

**What differs from the rules above**

- The look: there is no main button. The page is for looking around, and every row is a way on.
- Rule 1: the list follows the map instead of sorting by columns. "All climbs", behind the search button, holds the
  whole list with search, three tabs and an order.
- Color: the map has its own `--color-climbs-*` in base.css, with a dark set in schemes.css. Coral is ridden, white is
  not yet. The steepness of a hill uses the app's `--color-grade-*`. Surfaces, text and buttons are the scheme's.
- The map keeps every climb but not every name: with little room a climb is a speck, then a dot, then a dot with its
  road and its name. Ridden climbs always get a full dot. From far away areas have names and climbs have none.

**What stays the same**

- The list, its rows and the sheets are the way for keyboard and screen reader; the canvas repeats them.
- Land, rivers and towns come from the app itself, so the map works offline and asks nobody. With OpenStreetMap on
  (Settings), tiles take their place.
- A height read from a height grid says "about"; one measured on the athlete's ride replaces it. A climb without
  heights shows its road from above, and an unknown number is `--`. No hill shape is invented.
- Every sheet is a step for Back. Leaving for an activity and coming back returns the same map, place and list. The
  place looked at stays in memory only: never stored, never in the address.
- "All numbers" opens the climb's own page, `/climbs/[id]` or `/named-climbs/[id]`. `/named-climbs` leads here.

## Chat: the talk page

`/chat` follows prototype 1 of `docs/prototypes/ai/` ("Chat"), chosen by the owner from five. Where it and the rest of
this document disagree, this section wins, for this page only.

**Layout.** One thread and one box. An empty chat asks "What's on your mind?" and offers questions that fit the plan and
the last ride. An answer starts with one large sentence; the rest is plain text. A suggested change is a card with the
week as bars before and after, and two buttons: change the plan, or no. From 43 rem of page width the athlete's week
stands beside the thread and shows the suggestion while it is open.

**What differs from the rules above**

- The look: the page has a picture only when a plan is there to draw. The text column stops at 40 rem, for reading.

**What stays the same**

- Nothing is saved before the button, and the card says so by still having buttons. After it: "Changed" with Undo.
- The card's words, numbers and warnings are the app's own. The model's words are the answer, always plain text.
- The line under the box says what Mistral gets and opens the disclosure. "Used ..." opens what was sent for that answer.
- Without a key, without a connection and during a ride there is no box, but one line that says why.

## The record: the ride cockpit

`/player` follows prototype 7 of `docs/prototypes/ride/` ("Record"), chosen by the owner, the way
`/activity/[id]` follows its prototype. Where it and the rest of this document disagree, this
section wins, for this page only.

**Layout.** The start screen offers the records on a shelf — a free ride, a ride outside, the
planned workout, the unsaved rides and up to five recent ones — each with its own Start button,
beside Ride and Run radios and the app's own navigation. One button opens the sensors and options
sheet: simulator, virtual shifting, sound cues, keep screen on, the trainer connection, FTP and
the other thresholds, the course with its GPX import, body weight, and the manual control and
target. Started, the ride fills the screen: the record — a canvas disc with the workout's steps
or the course's road around its rim, the ridden track outside — the reading against its target
ring in the middle, the title and its line, the large figure, the figures row (cadence, heart, to
go, gear or speed), the step buttons beside Pause and the slider. Pause opens the panel over the
lower half with Resume, Finish and a two-tap Discard; Finish opens the finish screen with the
ridden record, Save ride and Discard. Saving opens the activity page.

**Rowing on the record.** The large number is watts. Beside it stand the split (`/500 m`, from the speed the
machine or the GPS measured, never worked out from watts), the strokes per minute and the heart rate; a
workout adds the time to go, and four figures stand in two rows of two. The app never sets a rowing
machine: there is no ERG note, switch or resistance slider, only the intensity of the workout.

**What differs from the rules above**

- The look: the app's own navigation stays on the start screen, and the record's breakpoints are
  container queries with the prototype's numbers, not window ones.
- Rule 4: the disc steps once a second instead of gliding, which is under 1 px; the sheet holds
  more rows than the prototype, with one Connect button for every device and "Trainer holds the
  target" only during a workout.
- Wording: "Interval" for "Rung", "Normalized power" for "Weighted power", "on target" without
  "efforts"; the note line and every row the prototype does not draw follow the app's words.
- Outside: no road ahead, minutes instead of terrain, plain ground instead of contour land, and a
  Map button that asks for tiles only when it opens.
- After the last step the ride goes on until the rider finishes, so the cool-down is not thrown
  away; the disc keeps today's zone limits, and an extended ramp holds its end value.
- The finish screen lists the steps only for workouts, and saving opens the activity page instead
  of a "Saved on this device" note. Text is at least 16 px.

**What stays the same**

- Touch targets of at least 48 px, one bold primary action per state, AA contrast in every scheme,
  and `--` for every missing reading, never a zero or a guess.
- Only the reading moves; `prefers-reduced-motion` makes it jump. Keyboard shortcuts for every
  in-ride action, visible focus that returns after the sheet closes, and destructive actions that
  need a second tap.
- No update activates during a ride, no AI request leaves during one, and the wake lock and
  high-accuracy GPS stay opt-in.

## Month and day: the calendar page

`/calendar` follows prototype 1, "Month and day", of `docs/prototypes/calendar/`
(`1-month-and-day.html`), chosen by the owner from ten; how it was built and checked is recorded in
`proposals/calendar-month-and-day/HAND-OVER.md`. Where it and the rest of this document disagree,
this section wins, for this page only.

**Layout.** The page answers one question: what does this month ask of me? One month as a grid of
days, and every day is a bar: taller is longer, the color is the effort, solid is done and pale is
still to come, with an edge in its own color so done and planned differ in form too. The chosen day
stands on a card under the grid, beside it from 900 px of page width, with its items, their
workout shapes and the day's actions: Start when the coach offers today's session, and Move, Skip,
Put back, Remove, Unlink or Add per item and day. Above the grid stand the month's name, the round
previous and next buttons, Today, the week line ("This week: 55 min of 3 h 15") and the goal flag
with the days left. A planned bar moves by dragging it (a mouse pulls, a finger holds) or in the
Move sheet; a changed bar glides to its new day in 0.32 s.

**What differs from the rules above**

- The look: the picture is a month grid rather than one illustration. Its bars carry data, so their
  effort colors (`--color-calendar-easy`, `-long`, `-hard`, `-other`) stand beside the scheme's
  surfaces, as data colors may; everything around the grid is the app's frame.
- Rule 1: the list behind the picture — the chosen day's items — stands on the first screen as the
  card, not one tap away, and there is no sortable table; the grid's day buttons are the accessible
  alternative.
- Rule 2: the day's actions stand on the card, each under its own item, instead of rows that open
  sheets; only Move and Add open a sheet, and a bar can be dragged on the picture itself.
- Rule 6: the grid is one tab stop and the arrow keys move between days; every day button speaks
  its whole day in one sentence, and the card is a section with an `aria-label`, not a live region,
  so a day is never read twice.
- Movement: a changed bar glides with a view transition, and with reduced motion it is drawn in
  place. While a glide runs, dragging is refused, because the transition owns the input.

**What stays the same**

- The frame: one typeface, `.go` for the main button, `Sheet.svelte` for the sheets, the scheme's
  own surfaces — and full bleed (`setBleed`) with container queries on the page's root, targets of
  at least 44 px, visible focus, and AA contrast in every scheme; the bars' pairs are checked in
  `tests/agentic/color-schemes.test.ts`.
- A missing value shows `--`; a failure to read or save says so in an alert and never simulates
  success. Every change carries a message with Undo, survives a reload, and is still there after
  the coach recalculates the plan.
- Intervals.icu's workouts are plain gray outlines, read-only and never counted in a sum. Opening
  the page asks Intervals.icu nothing — the copy on the device answers — and only the Refresh
  button fetches again; offline it is off, and a failure shows as an alert.
- No explaining text on the page.

## Rules by context

| Context                | Surfaces                                                                                                                                                                      | Rules that matter most                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| workouts               | `/workouts`, `/workouts/[id]`, `/workout/[id]`, `/pool/[id]`, `/library`, `/editor`                                                                                           | the look, 1 (the workout's shape is the picture), 2 (search and saved workouts in sheets), 6 (zone colors with names)                                                                         |
| riding (via app-shell) | `/player` (The record)                                                                                                                                                        | See "The record: the ride cockpit" above; 4 (one screen, 48 px, only the reading moves), 3 (`--` for dropped sensors, no update mid-ride), 5 (trainer connect)                                |
| devices                | trainer, sensor and Serial pairing in `/settings` and the cockpit                                                                                                             | 5 (gesture-driven picker with rationale, refusal paths), 3 (disconnects shown, never zero-filled), 7 (simulated sources marked)                                                               |
| outdoor                | `/routes`, `/tracks/[id]`, GPS tracking, Strava import in `/settings`                                                                                                         | 5 (GPS on explicit start), 3 (import progress with per-entry reasons), 7 ("stored on this device only")                                                                                       |
| analysis               | `/activities` (Blocks and rail), `/climbs` (Map and list), `/heatmap` (Watch it grow), `/athlete` (Your body), `/time-machine` (Sunny side); `/activity/[id]` (Map and sheet) | the look, 1 (map, chart or illustration as the picture, its table behind it), 6 (tables, contrast, keyboard legends), 3 (empty vs missing altitude)                                           |
| coaching               | `/coach` (Pull the road), `/calendar` (Month and day), plan and session review                                                                                                | See "Pull the road: the coach page" and "Month and day: the calendar page" above; 7 (real numbers, `--` for missing), 3 (failures reported, not faked)                                        |
| ai-chat                | `/chat` (Chat)                                                                                                                                                                | See \"Chat: the talk page\" above; 7 (AI writes audited, only after the button), 3 (unavailable offline, stated), 5-style disclosure before any request                                       |
| app-shell              | home (Tiles), navigation, install/update, platform warning, offline shell                                                                                                     | Getting around, the look with Home's exception, 3 (each home tile fails alone; custom offline page, updates outside rides), 5 (unsupported-platform message), 4 (no wake lock without opt-in) |

New screens follow the look and the rules from the start. When a PR touches an existing screen that breaks
one of the rules 2 to 7, it fixes the violation in the touched area or records it in the PR as follow-up.
The look and rule 1 wait for that page's redesign.

## PR self-check

Paste this into the description of every PR that changes UI, and tick each box or explain why it
does not apply.

```markdown
### DESIGN.md self-check

- [ ] Look (new or redesigned page): one picture drawn by the data, edge to edge, own picture in the shared frame, one main button; compared with Coach, Ride and Athlete at 390 x 844, 360 x 640 and 1392 x 850, light and dark
- [ ] Getting around (new page, link or sheet): in a tab or marked under one (`nav.ts`), has a page title; Back closes the sheet, then returns to the same place; checked at 390, 844 and 1392 px wide
- [ ] 1 Anatomy: one question, answered in words and at most three numbers on the first screen; list or table with the same data behind it
- [ ] 2 Disclosure: the rest in rows and sheets (filters in the search sheet); nothing critical more than one level deep
- [ ] 3 Offline: stale/offline/syncing/error states shown in text; `--` for missing values; no zero-fill or premature success
- [ ] 4 Workout-time (if a ride screen): one screen, ≥48 px targets, ≥16 px rem text, the ride palette, one primary action, only a changing reading moves
- [ ] 5 Permissions: requested from a gesture with a plain reason; refusal and unsupported paths still useful
- [ ] 6 Charts: ≥3:1 graphics / ≥4.5:1 text, not color alone, data table, keyboard legend and readout, reduced motion
- [ ] 7 Tone: metrics first, plain completion copy, local-only and disclosure states visible
- [ ] AGENTS.md constraints still met: no ride task over 50 ms, no server or telemetry
```

Accessibility and budget claims in the checklist are backed by the existing checks (`npm run check`,
the mocked browser flow under `e2e/` for UI changes) and by manual keyboard and reduced-motion passes.

## Sources

Navigation:

- https://www.nngroup.com/articles/hamburger-menus/
- https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns
- https://developer.apple.com/design/human-interface-guidelines/tab-bars.md
- https://baymard.com/blog/back-button-expectations
- https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html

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
