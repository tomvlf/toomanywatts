# app-shell

## Glossary, subdomains, aggregates and invariants

Shell: the app remains usable in every browser where the static shell works. Check capabilities only for the feature being used: Bluetooth, Serial and Geolocation report unavailable or denied states and keep indoor, simulator and manual fallbacks usable. Navigation is one set of groups (`NAV_GROUPS` in `nav.ts`) in two forms, of which one shows, so each link exists once at any width. Below 1100px: five tabs (Home, Coach, Train, Activities, Athlete), a bar at the bottom of a phone and a rail on the left from 700px. The large Train button opens a sheet (`TrainSheet.svelte`: today's session, a free ride, the Library, Routes); the pages of the other tabs stand in a switch above the page (`PageSwitch.svelte`), with Settings behind Athlete and Privacy behind Settings. From 1100px: a sidebar that links every page. A new page joins a group, never a sixth tab (rules: "Getting around" in docs/DESIGN.md). A page outside the nav marks the page it belongs to (`BELONGS`). Prompt for updates outside rides only. Lazy Leaflet and dependency-free Canvas 2D.

A native Android shell (Capacitor: `capacitor.config.ts`, `android/`) wraps the same
static build as an additional target. `isNative()`
(`infrastructure/gateways/platform.ts`) detects the Capacitor global the shell injects
into the WebView, without importing the native runtime into the web bundle, so the
licenses build is unchanged until a native plugin is actually used. The Android scheme
is HTTPS, so the WebView is a secure context and the meta CSP's `connect-src 'self'`
keeps matching. The service worker stays unregistered on a native shell: updates ship
with the app, never mid-ride.

Back, in the layout for every page: it closes an open sheet before it leaves the page
(`closeSheetOnBack`; a dialog the address opens carries `data-in-address` and is left to the router),
and on a page whose list loads late it scrolls to the old place once the page is high enough
(`late-scroll.ts`). `page-titles.ts` names every route, tested against the route tree; a title never
says whose data a page shows, because browsers can sync their history.

The cockpit starts with ride and requests GPS only on explicit outdoor start. Connected devices
and simulated readings are separate sources. Simulations are marked in history. Use the registry
for units, control choices and metric visibility. Progress answers one question, how load
changed over time: a fitness, fatigue and form strip, then one PMC per load method, kept
separate. It lists no activities; Activities does. The last
selection lives in memory, not in a query string or service worker cache. Settings hosts the
Strava import flow: a chosen archive or activity file runs through Outdoor's import use case in
the codec worker, with a two-step progress bar (reading files, then saving activities: count,
measured activities per second and a rounded time left, redrawn at most every 250 ms),
honest per-entry reasons and a link to the imported
activity history; nothing leaves the device.

Home: five tiles that are each another page's own picture with that page's data: today (the
Library's landscape for the effort), the week (Coach's strip), form (the Time machine's Bottles
tab), the goal (its
poster) and the last activity (the activity page's route). `application/queries/home.ts` decides,
purely, what they say; `ui/home/HomeTiles.svelte` is the grid only, and the route composes. Today
follows the coach's card, so Home never offers a session the coach holds back. Home saves only
the coach's check of the day for a goal plan, makes no request and draws no map tiles. Every tile fails alone: `--` in the tile, the cause above the
grid, and an unreadable plan is never shown as a free day. Buttons pass what they carry to
`/player`, `/library` and `/coach` in page state, never in the URL.

Welcome page: `/welcome` (`static/welcome.html`, files in `static/welcome-assets`) tells a new
visitor what the app is, without loading the app. It is plain HTML and CSS under the same CSP, not a
route, and stays out of the precache. The build puts `scripts/first-visit.mjs` in the app's bootstrap,
which sends the first visit to `/` there once (`tmw.welcome` in localStorage) and nobody who has
anything of the app on the device. The service worker lets `/welcome` through to the network. The pictures are the
app itself with sample data: `docs/welcome/README.md` says how to take them again.

Basemap: maps draw on the offline grid unless the athlete turns on OpenStreetMap tiles in
Settings, after the disclosure of what the tile host learns. The choice is a closed provider
list in the domain, each host matched by the CSP img-src in scripts/finalize.mjs, and it lives
in localStorage, outside backups and cleared by erase. Routes read it with basemapTiles() and pass
the tiles to MapPane and to Analysis maps as a TileLayerDto prop. Tiles send only the app origin
as Referer and are fetched with CORS. The service worker keeps viewed tiles in `tmw-tiles-v1`
(cache first, refreshed after 30 days when online, at most 1,000, oldest dropped first) so maps
work offline; it never prefetches areas. ChooseBasemap deletes that cache through the TileCache
port when tiles are turned off, and the local erase deletes every cache.

Color scheme: ten closed choices, "system" (the default: Sage light on a light device, Slate
night on a dark one) and nine palettes, stored in localStorage like the basemap: outside backups and
cleared by erase. The layout applies it as data-color-scheme on the root before the first render
and follows device switches while "system" is chosen; schemes.css does the rest. The Settings panel
and the ride cockpit stay dark in every scheme. Each scheme also draws one faint inline-SVG sport motif behind the
page (Backdrop), hidden on the ride screen, in forced-colors mode and in print.

Settings page: one route drawn as a map of the athlete's data. Comes in: remembered devices with
their switch, files, permissions. Stays on this device: the activity count, then storage,
analysis, snapshots, bike weight, color scheme, status, licenses and, last and apart, erase. Goes out:
Intervals.icu, Chat, map tiles, backups and the climbs CSV. Every card shows its live
state in words, also a failure reason, and a line to the middle: solid when data may flow, dashed
when not. The line repeats the words, so it is hidden from assistive technology. A card opens its
panel and nothing else: a connection that sends data can only be turned on inside its panel, next
to the disclosure of what leaves. The one control on the map is a device's switch, which reopens
it without a prompt when the browser still permits it and with the browser's picker otherwise.

Settings panels: each is a modal dialog, a bottom sheet on phones and a side panel from 700 px,
addressed by the fragment (`/settings#devices`), so Back closes it and other pages can link to
it. A panel mounts its control when it opens; import, Intervals.icu, backups and erase stay
mounted after closing because their work goes on. Each embedded control keeps its own save and
its own typed confirmation; there is no global Save. The page re-reads a card's value after its
panel changed something. The map, cards, panel and value texts live in `src/lib/ui/settings`;
context components are embedded as they are. A setting with no real choice or no user is cut
rather than shown disabled.

Updates: `register` tells the layout when a new version waits, handing it the one way to apply
it. The tab reloads only once that version controls it, and only after its own request. A
waiting version refuses to take over while any tab holds the ride cockpit (`UPDATE_REFUSED`);
the layout then says to close the cockpit, and the request and its reload are dropped. Every
other tab hears that its version was replaced (a controller change after the first install):
it says "Reload to finish the update", drops its stale Apply update, and loads its next page
whole, because its route code may be gone from the device. It never reloads on its own.

Status (`/settings#status`, the former App panel): the app's own state, in live rows. The
Version row names the build this install runs (`__TMW_BUILD__` in vite.config.ts: commit and
build day, `--` when the build could not know), so two installs can be compared — an old
service worker keeps serving the build it installed, and nothing else makes that visible.
Installed, Works offline and Update come from `app-status.ts`, which only reads the browser
and never installs, updates or reloads. The named-climb catalog row (analysis context,
`NamedClimbStatus.svelte`) shows which catalog this install holds: its version and climb count,
or the honest error when it is unavailable offline; a silent catalog skew is what left the
same hill named on one install and unnamed on another.

Opening a page: once installed, the service worker answers navigations with its own precached
HTML, so a weak signal never delays a page; the server is asked only for files the app does not
hold. The installed version therefore stays until the athlete applies the update.

Failures: `pwa:error` is only for offline support (registration, precache, update). Background
work after a committed change (analysis, FTP estimates, coaching checks) reports
`BackgroundTaskFailed` instead; the layout lists up to three distinct causes, says the saved data
is kept, and lets the athlete dismiss them. They wait while the cockpit is open.

Licenses & credits: credits.json in the domain is the one list of the app's license, the data it
ships or fetches (OpenStreetMap, Domestique workouts), ported sources and every npm package in a
shipped bundle (client, codec workers, service worker). Settings shows it; `npm run licenses`
writes static/licenses.txt from it with each full license text, and the service worker precaches
that file so it opens offline. The build fails when a bundled package is not listed or a listed one
no longer ships, and a test fails when licenses.txt is stale.

- Events: BackgroundTaskFailed
- Use cases (including planned): CheckPlatform RegisterPwa ChooseBasemap ChooseColorScheme
- Queries: readBasemap readColorScheme readCredits
- Ports: ClockPort BasemapPreferenceStore ColorSchemePreferenceStore TileCache

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. Never hide the whole app for a missing capability; report unsupported Bluetooth or GPS at the action that needs it. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=app-shell npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.
