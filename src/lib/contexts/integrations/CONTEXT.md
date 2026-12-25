# integrations

## Glossary, subdomains, aggregates and invariants

IntervalsConnection: the athlete ID Intervals.icu returned for a key, plus that key (BYOK). The key
lives in this browser's localStorage only: never in IndexedDB, backups, URLs, logs or caches. It is
sent only to `https://intervals.icu` (`INTERVALS_ORIGIN`, also in the CSP `connect-src`) in the
Authorization header (Basic, user `API_KEY`), with cookies omitted. Erase clears it; Disconnect
removes it and keeps imported history.

ExternalId: `toomanywatts:<local activity id>`. Uploads carry it, so a repeat upload updates the
remote activity instead of duplicating it, and an import skips activities that started here.

Saving a key is the athlete's consent to sync with Intervals.icu both ways in the background
(owner decision 2026-12-19; the Connect form says so before the key is saved). Besides the
athlete's own actions (connect, upload a ride, import history, refresh planned workouts and
thresholds), SyncIntervals runs the same operations by itself. Without a key nothing is sent;
Disconnect or Erase stops it. Nothing runs during a ride. Failures (offline, refused key, rate limit,
malformed reply) are reported, never retried silently or shown as success. Remote data is
untrusted input: it passes an ACL that drops malformed rows and keeps missing values null.

Upload: one stored ride or run the athlete chose on its activity page. The FIT file holds the
recorded seconds plus, per second, the latest GPS point at most 2 s older (never interpolated);
it is encoded in a codec worker. Simulated rides and other sports are refused. Intervals.icu
de-duplicates by file hash (HTTP 200 = already had it, 201 = new); the UploadLedger notes the
upload only after that answer, per activity and athlete, in localStorage beside the link.

ImportHistory: from a day the athlete picks, in 31-day windows (`GET /athlete/{id}/activities`
with `oldest`/`newest`), oldest first, one generated FIT (`/activity/{id}/fit-file`, gunzipped
when needed) at a time through Outdoor's activity import, which detects duplicates by start and
sport. All files of one run share one Outdoor import run (`openImportSession`), closed however
the run ends, so analysis holds and FTP is estimated once per history import, not per file. Activities with our external ID, Strava stubs, non-ride/run types and manual entries are
skipped with a reason. ImportState (`athleteId`, `from`, `next`, `seen` IDs) is saved after every
activity in localStorage, so a stop, ride, closed tab or failure resumes without refetching; a
finished import rechecks the last 7 days next time. The first failed request stops the run.

PlannedWorkout: a WORKOUT event from the athlete's Intervals.icu calendar. Fetched only when the
athlete presses Refresh on the Calendar (last 7 days to 56 days ahead), kept in localStorage as
one PlannedCalendar copy with its fetch time, and shown read-only on the Calendar page: gray
outline bars on the month grid and the day's card, plus one line with the copy's fetch time and
the Refresh button (`ui/IntervalsCalendarBar.svelte`) — at the bottom of the card of a day that
has such a workout, and under the grid on desktop or when no day of the shown month has one.
The coach never reads, merges or changes them; this app never writes to the Intervals.icu calendar.

ImportThresholds: on request, cycling FTP (sport settings whose `types` include Ride) is saved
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

ImportPastWeights: the wellness `weight` of the last ten years, one request a year, once per
connection (`tmw.intervals.weights` holds the athlete ID and when they connected; connecting again
fetches them again). Kept are the first weighing, a changed weight at least a week after the last one
kept, and the newest, each on its own day, in one batch through Analysis's RecordPastWeights: a day that has
a weight keeps it, and no activity is analyzed again. Nothing is saved before every year is in. It
runs only within SyncIntervals; ImportThresholds keeps the current weight up to date.

SyncIntervals (background, with a saved key): runs when the app is idle after start, when the
device is back online, every 15 minutes while open (a run is due once an hour, 5 minutes after a
failure) and right after connecting. It skips during a ride, a local import or offline. In order:
ImportHistory from the saved import's first day (the last 7 days if none), RefreshPlannedWorkouts,
ImportThresholds, ImportWellness, ImportPastWeights, then UploadActivity for every activity recorded here (it has a Riding session;
imports have none) since the key was saved that the UploadLedger lacks for this athlete. A ride
that starts ends the run before its next request. The first failure ends the run and is kept in
SyncStatus (localStorage `tmw.intervals.sync`) for Settings; a refused key stops syncing until
the athlete connects again.

- Events: IntervalsConnected IntervalsDisconnected IntervalsActivityUploaded
  IntervalsHistoryImported IntervalsPlannedRefreshed IntervalsSynced
- Use cases (including planned): ConnectIntervals DisconnectIntervals UploadActivity ImportHistory
  RefreshPlannedWorkouts ImportThresholds ImportWellness ImportPastWeights SyncIntervals
- Ports: IntervalsGateway ConnectionStore UploadLedger UploadSourceReader FitEncoder MorningReadings
  ImportStateStore ActivityImporter PlannedStore RideThresholds RideInProgress Clock
  SyncStatusStore UploadCandidates PastWeights WeightImportStore

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers or telemetry, no request
without a saved key or during a ride, and no upload of an activity that was not recorded here. Never send the key to another origin,
put it in a backup or show it back in full. Planned workouts from Intervals.icu are read-only:
never push plans or change the coach's plan from them. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Batch IndexedDB writes, parse large files in codec workers and keep
imports resumable. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=integrations npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`. Tests never
reach the network: use the in-memory gateway fake.
