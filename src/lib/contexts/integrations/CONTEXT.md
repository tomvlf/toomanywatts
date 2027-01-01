# integrations

## Glossary, subdomains, aggregates and invariants

IntervalsConnection: the athlete ID Intervals.icu returned, plus the credential — a union of a
pasted API key (BYOK, Basic auth) or an OAuth access token (Bearer; phases 1–2). The credential
lives in this browser's localStorage only: never in IndexedDB, backups, URLs, logs or caches. It is
sent only to `https://intervals.icu` (`INTERVALS_ORIGIN`, also in the CSP `connect-src`) in the
Authorization header, with cookies omitted. Erase clears it; Disconnect removes it and keeps
imported history, and for OAuth also revokes the token server-side best effort.

ExternalId: `toomanywatts:<local activity id>`. Uploads carry it, so a repeat upload updates the
remote activity instead of duplicating it, and an import skips an activity
that started here only while it is still stored here or was deleted here: after a restore or on a
second device, the athlete's own rides come back from Intervals.icu too.

Saving a key is the athlete's consent to sync with Intervals.icu both ways in the background
(owner decision 2026-12-19; the Connect form says so before the key is saved). Besides the
athlete's own actions (connect, upload a ride, import history, refresh planned workouts and
thresholds), SyncIntervals runs the same operations by itself. Without a key nothing is sent;
Disconnect or Erase stops it. Nothing runs during a ride. Failures (offline, refused key, rate limit,
malformed reply) are reported, never shown as success. Transient network failures — the browser
offline, or no answer at all — are retried after a 3 s / 10 s / 30 s backoff before the same
honest error returns (owner decision D8, 2026-12-31), so a brief connection drop does not stop a
long import; timeouts (which already waited a full minute) and server answers are not retried. One
server answer is the exception: a 429 carrying a `Retry-After` header is waited out as the server
asks, at most twice with each wait capped at a minute, so a long import rides out the rolling rate
limit instead of stopping on it (owner decision 2026-12-31, sync efficiency). Remote data is
untrusted input: it passes an ACL that drops malformed rows and keeps missing values null.

OAuth connections additionally spend from a daily request budget (owner decision D6, phase 2b,
`proposals/intervals-oauth-connect/`): the gateway counts every request per local day (default
1,000 — raised from 80 on 2026-12-31 now that the owner's OAuth app is approved, still far under
the server's own limits), honors
`X-RateLimit-Remaining` (which can only lower the local count) and `Retry-After`, and refuses
requests without network I/O once the budget is spent. An exhausted budget fails the run with an
honest message and defers SyncIntervals until next local midnight; the message appears in the
Settings sync-status alert (`role="alert"`), which needed no UI change. API-key connections keep
their per-key limits and are not budgeted. Owner decision D7 (2026-12-31, revised the same
day) lets a catch-up import surpass the budget until a run has explicitly reached today
(`ImportState.initial = false`): while the import is still catching up — the field is absent
or true — its activity-list, FIT-file and connect-probe requests neither spend from nor are
refused by the budget, so connecting pulls the whole history instead of crawling at 80
requests a day. States saved before D7 carry no field and count as still catching up, so an
import already running when D7 shipped resumes at full speed without reconnecting; the first
run that reaches today writes false and every request is budgeted again from then on. The
server's own limits (429, `Retry-After`) still apply to exempt requests and are reported
honestly. Erase clears the budget like every other `tmw.intervals.*` key,
and backups never touch web storage.

OAuth connect (phases 1–2): BeginOAuthConnect starts the PKCE flow (state and verifier kept in
sessionStorage through PendingOAuthStore, public client config read through OAuthConfigSource) and
CompleteOAuthConnect exchanges the code through OAuthExchange, then stores the credential union.
A successful OAuth connect also seeds the history import at the athlete's oldest activity day
(one wide list request through IntervalsGateway.oldestActivityDay; a launch-year fallback when
the probe fails), marked `initial` so the catch-up may surpass the daily budget (D7), and the
module kicks a forced sync at once, so connecting pulls the whole
history instead of only the last week — the callback page loads fresh, so the background
triggers may not be listening yet. The Settings button stays hidden when the deployment has no
route; conversely, when OAuth is possible the pasted-key option stays hidden (owner decision
2026-12-31) — the connect form offers the OAuth button alone, and the key form is the fallback
only for deployments without a route. Existing key connections keep working; disconnecting one
leaves the OAuth-only form. The optional same-origin exchange route (phase 3, `worker/index.ts` on Cloudflare,
activated with `INTERVALS_CLIENT_ID` set on the production version) forwards the code
server-to-server; without it or without `INTERVALS_CLIENT_ID` every route call answers 404, the
button stays hidden and BYOK works unchanged. DisconnectIntervals revokes an OAuth token
server-side best effort and always clears locally. Invariants unchanged: localStorage only, never
in backups, erase clears every `tmw.intervals.*` key, and AI surfaces never receive credentials
(`withoutKey` in ai-chat strips them from connection reads).

Upload: one stored ride or run the athlete chose on its activity page. The FIT file holds the
recorded seconds plus, per second, the latest GPS point at most 2 s older (never interpolated);
it is encoded in a codec worker. Simulated rides and other sports are refused. Intervals.icu
de-duplicates by file hash (HTTP 200 = already had it, 201 = new); the UploadLedger notes the
upload only after that answer, per activity and athlete, in localStorage beside the link.

ImportHistory: from a day the athlete picks, in 90-day windows (`GET /athlete/{id}/activities`
with `oldest`/`newest` and `limit=200`), oldest first, activity files through Outdoor's activity
import, which detects duplicates by start and sport. When several files are pending, one bulk
request (`POST /athlete/{id}/download-fit-files`, ids comma-separated like every array parameter
here) carries a ZIP of up to 50 generated FIT files, unpacked in a codec worker
(`fit-zip.codec.worker.ts`) and matched to activities by the id in each entry name; a single
pending file, a failed request or archive, or an activity the archive leaves out (the API docs
say Strava-sourced activities are not included) is fetched one at a time (`/activity/{id}/fit-file`,
gunzipped when needed), so the import never depends on the bulk optimization (owner decision
2026-12-31). A list reply of 50 rows or more looks truncated by a server row cap, so the window
halves (never below 7 days) and is re-listed; no activity is silently missed (owner decision
2026-12-31, sync efficiency). All files of one run share one Outdoor import run (`openImportSession`), closed however
the run ends, so analysis holds and FTP is estimated once per history import, not per file. Activities with our external ID, Strava stubs, non-ride/run types and manual entries are
skipped with a reason. ImportState (`athleteId`, `from`, `next`, `seen` IDs, plus `initial`
marking a catch-up that has not reached today — absent counts as catching up, false as finished)
is saved after every
activity in localStorage, so a stop, ride, closed tab or failure resumes without refetching; a
finished import starts 7 days before its last day next time. The notes only say what was looked at:
`LocalActivities` (ACL over Persistence and Outdoor) says what is stored or was deleted here, and an
activity with the same start second and sport (`activityIdentity`, ±1 s) is not downloaded again. A
state written under older `IMPORT_RULES` lists the whole history once more. A restore or erase
forgets the progress (`ForgetImports`). The first failed request stops this import, unless
a transient network failure is still inside the gateway's retry backoff (D8). The Settings panel
follows the saved range and the sync status live (5 s polling), marks a finished import up to date
and explains that the import runs while the app is open (en/fr/nl words). The import also shows as
a progress bar from the first day to today — the filled part is what is imported, with the months
in words beside it (`importMonths` in application/queries/history.ts, `ImportProgressBar.svelte`) —
and the Settings status panel mirrors the same status as rows: the connected athlete, the last
sync and its error, the plan sync, and the import range with the same bar (`IntervalsStatus.svelte`,
followed live the same way).

PlannedWorkout: a WORKOUT event from the athlete's Intervals.icu calendar. Fetched on the
Calendar's Refresh (last 7 days to 56 days ahead, always fresh) and by the background sync, which
reuses the stored copy while it is younger than 6 hours instead of spending a request every run
(owner decision 2026-12-31, sync efficiency), kept in localStorage as
one PlannedCalendar copy with its fetch time, and shown read-only on the Calendar page: gray
outline bars on the month grid and the day's card, plus one line with the copy's fetch time and
the Refresh button (`ui/IntervalsCalendarBar.svelte`) — at the bottom of the card of a day that
has such a workout, and under the grid on desktop or when no day of the shown month has one.
Events carrying TMW's `toomanywatts:plan:` external ID prefix are the coach's own synced sessions:
`SyncPlanToIntervals` creates, updates and deletes those, and the read-only display filters them out
(the coach's calendar already draws them). Every other event stays read-only: the coach never reads,
merges or changes them, and the app never writes to them. Owner decision 2026-12-28 allowed writing
the marked events.

SyncPlanToIntervals: pushes the coach's plan — every session still `planned` and dated today or
later, ride and run only — as WORKOUT events upserted in one bulk request by external ID
`toomanywatts:plan:<planId>:session:<sessionId>`. A ZWO file (percent steps) or ERG file (absolute
watts) is attached when the workout's steps can be encoded; otherwise the event goes without a file
and the reason is reported. One NOTE-category manifest event per plan
(`toomanywatts:plan:<planId>:manifest`) carries the full plan JSON in its description: a session's
workout file replaces its description on the Intervals side, and a description-only update wipes
the parsed workout steps (verified against the real API), so the import payload cannot ride on the
session events. It then deletes marked remote events the plan no longer pushes — stale sessions and
stale manifests alike, listed in both categories — in one bulk request (`PUT
/athlete/{id}/events/bulk-delete`, numeric ids only, so API-key connections work too), at most 20
per run; events without the prefix are
never touched. Sessions whose workout cannot be read locally are **deferred**: their remote events
stay desired (a local read failure never deletes remote data), the manifest is not rewritten
without them, and the marker stays `unfinished` so the next run retries. The calendar holds one
plan: when sessions from today on belong to a plan this device did not put there (PLAN_ELSEWHERE,
a plan made on another device), the push stops before it writes anything, the sync status says so,
and Settings offers "Replace it with this plan" (`replace`). To use the other plan instead, reset
the coach here and import. With no local plan but a marker for the account, a reset cleans the
marked events off the calendar (capped per run), except a plan from another device, and clears the
marker once clean; the reset dialog warns about this. PlanSyncState (localStorage
`tmw.intervals.planSync`: athlete, plan ID, revision, time, event days) skips an unchanged
revision; while stale events remain or sessions are deferred its `unfinished` lists the plans of
this device that may still have events there, so a capped or failed delete is retried.

ImportPlanFromIntervals: on a fresh instance, scans today-370 to today+370 for NOTE-category
manifest events (`toomanywatts:plan:<planId>:manifest`) — the wide back-window matters because the
manifest dates from its last push and an unchanged plan is never re-pushed — parses the plan JSON
in their descriptions, imports the most recently **generated** plan (generation time, never revision
numbers compared across plans) through Coaching's ImportPlan command (weeks re-derived as 7-day
microcycles with targets equal to the scheduled sums, evidence missing, confidence low, original
plan and session IDs kept), and refuses during a ride, without a key, or when a local plan exists.
Damaged manifests and older plans are reported, never silently dropped. A successful import writes
PlanSyncState for the imported revision, so the next background sync does not push until the local
plan changes — a fresh instance never rewrites or wipes the copy it just imported.

ImportThresholds: on request — the Settings Update button forces a fresh read; a background run
reuses the saved FTP marker while it is younger than 6 hours but still reads the newest weight
every run, because weight changes daily and drives watts per kilo (owner decision 2026-12-31, sync
efficiency) — cycling FTP (sport settings whose `types` include Ride) is saved
as of today and the newest weighing of the last 90 days (wellness `weight`) as of its day, both
as dated ride entries through Analysis's RecordThresholdEntry (its range checks and
ThresholdsChanged apply). Days are clamped to today's UTC day, which Analysis requires. A value
already in effect is not saved again; an existing entry on that day keeps its pace and HR.

ImportWellness: `GET /athlete/{id}/wellness` with `restingHR`, `hrv` (rMSSD, ms), `sleepSecs` and
`sleepScore`, from the last 60 days on the first run and from the newest stored day after that,
into Analysis's morning readings through its RecordMorningReadings (its ranges, change
detection and MorningReadingsRecorded apply). The subjective fields (soreness, fatigue, stress,
mood) are never requested: Intervals.icu documents no scale for them. It runs only within
SyncIntervals; a failure is the sync's to report, never retried silently.

ImportPastWeights: the wellness `weight` of the last ten years in one range request, once per
connection (`tmw.intervals.weights` holds the athlete ID and when they connected; connecting again
fetches them again). Kept are the first weighing, a changed weight at least a week after the last one
kept, and the newest, each on its own day, in one batch through Analysis's RecordPastWeights: a day that has
a weight keeps it, and no activity is analyzed again. Nothing is saved before every year is in. It
runs only within SyncIntervals; ImportThresholds keeps the current weight up to date.

One import at a time over all tabs: the shared-kernel `ImportLock` (a Web Lock). Background sync only
tries (`attempt`) and leaves its turn when it is taken. What the athlete starts by hand (file import,
history import, restore) asks a running background import to stop and waits (`takeOver`); a restore
is refused when it does not stop in time. Take the import lock before the storage lock, never after.

SyncIntervals (background, with a saved key): runs when the app is idle after start, when the
device is back online, every 15 minutes while open (a run is due once an hour, 5 minutes after a
failure) and right after connecting. The shell starts these triggers on every page at app start,
and the idle-after-start and back-online triggers sync at once while the saved import is still
catching up (owner decision D8), so an import interrupted by a closed tab resumes by itself on the
next open; catch-up requests are budget-exempt (D7), so those extra runs spend no budget. It skips during a ride, offline, or while any tab
holds the import lock. In order:
ImportHistory from the saved import's first day (the last 7 days if none), SyncPlanToIntervals
(pushes the coach's plan, see above), RefreshPlannedWorkouts,
ImportThresholds, ImportWellness, ImportPastWeights, then UploadActivity for every activity recorded here (it has a Riding session;
imports have none) since the key was saved that the UploadLedger lacks for this athlete. A ride
that starts ends the run before its next request; the gateway itself also refuses every request
during a ride. A failing step does not stop the steps after it, except a failure that holds for
every request (offline, unreachable, timed out, rate limit, refused key, ride). The first failure is kept in
SyncStatus (localStorage `tmw.intervals.sync`) for Settings, and a run with a failure does not count
as the last good sync; a refused key stops syncing until
the athlete connects again.

- Events: IntervalsConnected IntervalsDisconnected IntervalsActivityUploaded
  IntervalsHistoryImported IntervalsPlannedRefreshed IntervalsSynced IntervalsPlanSynced
  IntervalsPlanImported
- Use cases (including planned): ConnectIntervals DisconnectIntervals BeginOAuthConnect
  CompleteOAuthConnect UploadActivity ImportHistory RefreshPlannedWorkouts ImportThresholds
  ImportWellness ImportPastWeights SyncIntervals SyncPlanToIntervals ImportPlanFromIntervals
  ForgetImports
- Ports: IntervalsGateway ConnectionStore UploadLedger UploadSourceReader FitEncoder MorningReadings
  ImportStateStore LocalActivities ActivityImporter PlannedStore RideThresholds RideInProgress Clock
  SyncStatusStore SyncBudgetStore UploadCandidates PastWeights WeightImportStore PlanSource
  WorkoutExportSource PlanImporter PlanSyncStore OAuthConfigSource OAuthExchange OAuthPkce
  PendingOAuthStore

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers or telemetry, no request
without a saved key or during a ride, and no upload of an activity that was not recorded here. Never send the key to another origin,
put it in a backup or show it back in full. Only calendar events carrying TMW's `toomanywatts:plan:`
external ID prefix may be written; every other Intervals.icu event stays read-only and is never
modified or deleted. Importing a plan never overwrites an existing local plan. Null readings show
`--`, never fake success.

Never exceed 50 ms ride tasks. Batch IndexedDB writes, parse large files in codec workers and keep
imports resumable. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=integrations npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`. Tests never
reach the network: use the in-memory gateway fake.
