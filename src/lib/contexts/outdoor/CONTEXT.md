# outdoor

## Glossary, subdomains, aggregates and invariants

Track: segments of smoothed ~1 Hz points with status recording|paused|saved; auto-pause after
five seconds below the sport's m/s limit, a 30 s GPS gap or a pause resets the dwell and the filters.
Route: name, sport and segments of nullable altitude/time points, imported via the GPX ACL.

Track and Route carry a sport ID (legacy omission means ride; stored rows upgrade on read).
Tracks and routes are stored polyline-encoded with measured sidecars; every earlier row
generation decodes transparently and corrupt rows never block storage. TrackLinesReader
serves map overviews (the analysis heatmap): every track's stored polylines and fix count,
read four rows per page and never decoded, so the consumer decodes off the main thread; a
legacy decoded row is encoded on read. TrackStartReader serves every track's start time from
the `identity` index keys alone, never a row (named-climb pass dates); a track missing from
the index has no entry and is read whole by the caller. Start one tracking
accumulator per session. The stream supplies timestamped GeoFixes; the
worker drops kinematically impossible fixes (spikes), marks a persistent displacement as a
teleport split instead of bridging it, downsamples bursts to ~1 Hz and never assumes missing
altitude. Grade is rise/run over measured 10-30 m spans. One accumulator (`segmentRollup`) totals
live and stored segments: steps under 0.5 m/s are stops, and only rises of 2 m or more count as
ascent. Imported tracks have no stored grade; readTrackGrades fits it over 50 m either side. LocationGateway starts and stops one
~1 Hz watch; high accuracy only while navigating or recording a ride outside. Watch failures carry the browser's message
for the rider and a reason (refused|unavailable|timeout) the adapter maps from the error code,
never from the wording or locale. A permission refusal before the first fix
ends the tracking session (watch released, nothing stored, reported via onRefused); timeouts
and unavailable positions keep it waiting, and a refusal after fixes keeps the track savable. A Strava ZIP is read from the chosen file in parts, only its directory and the activity files, so its size and its photos do not matter (no ZIP64: under 4 GB and 65,535 files). GPX and Strava ZIP imports run in a codec
worker and reject corrupt or ambiguous archives instead of returning an empty path.

A Strava bulk export (or one FIT/GPX/TCX file) is a user-chosen upload decoded fully local:
the strava codec worker turns each activities.csv row into a stored-ready activity or an
honest skip/failure, including compressed GPX/TCX entries. GPS segments split at position
gaps; GPX and TCX points without timestamps fail rather than invent times; single files
default to ride like legacy records. GPX and TCX heart rate, cadence and power readings
become samples when measured, with null grade and one sample per strictly
increasing second; their speed is null for a ride and worked out from the path (about 5 s to
either side) for a run, which needs a pace for its load; a GPX route import keeps positions only. Each imported activity carries
its 20-minute best power (whole seconds only, like the power curve; null without 20 minutes),
and ImportFinished lists every stored activity with it, so analysis can estimate thresholds
before its queue resumes. Strava localizes the
archive by athlete locale, so the manifest resolves structurally: known header aliases first,
then language-independent value shapes and the wide GDPR generation's fixed column order;
localized type labels map through an alias table, and the machine activity file's own sport
wins over the manifest label. An activity keeps its title from the manifest's name column,
else a GPX name, else the source's (an Intervals.icu activity name); a duplicate stored
without a title takes the title found (re-importing an archive names older imports), and a
titled one is never renamed. The kind (road, mtb, gravel, ebike, indoor, trail) comes the
same way from the manifest type, else the FIT sub-sport, else the source's type, and only fills a
missing kind. The import use case detects duplicates by (startedAt, sport),
read from recording summaries and from the tracks' `identity` index keys (`outdoor-002`), never
from track points; a track without a start time or sport has no import identity. Starts one
second apart count as the same (`activityIdentities`). The store looks again inside its own
transaction when rows were added since, and `saveAll` returns the IDs it left out. A session opened
with `leaveDeleted` (the Intervals.icu import) also skips what was deleted on this device; files the
athlete picks always import. Imports
stream with backpressure so memory stays flat on low-power phones: the archive is transferred
(not copied) to the worker, only files the manifest names are inflated, one at a time, and
entries cross in batches (20 entries or 100k samples plus points, whichever comes first).
The worker decodes the next batch only after the main thread acknowledges the last one,
as its storage starts. Each batch commits in one transaction through the atomic
ImportedActivityStore (persistence implements it); a failed batch is retried one activity
at a time so every failure keeps its own reason. Counts and per-entry reasons are reported;
TrackSaved per stored track feeds the terrain pipeline like a recorded ride. Progress: the
worker posts decode progress (rows decoded or refused, of all manifest rows; first and last
always, else at most every 200 ms), surfaced as ImportDecoding until the first batch is
stored; then ImportStarted (manifest rows) and ImportProgress count the stored entries. If
decoding stops mid-archive, stored batches stay, ImportFinished still follows (the analysis
queue resumes on it) and the error says how many were stored; a re-import skips them.
OpenImportSession groups several sources (the Intervals.icu history, file by file) into one
run: one ImportStarted, cumulative ImportProgress, duplicates checked across its files, and
one ImportFinished with every effort on close. ImportStravaArchive is a run of one source.

GetRouteProfile resamples a stored route onto a 10 m grid for an indoor course ride: distance
counts every point and the gap between segments, altitude is interpolated along the distance
between measured points (held before the first and after the last), smoothed over a centred 50 m
window, and grade is the centred slope in percent. A route with fewer than two measured altitudes
is refused; flat ground is never assumed.

- Events: TrackStarted TrackSegmentBuffered TrackPaused TrackResumed TrackSaved RouteImported ImportDecoding ImportStarted ImportProgress ImportFinished
- Use cases: CheckLocation ImportGpxRoute ImportStravaArchive OpenImportSession PlanRoute StartOutdoorTracking RecordTrackPoint PauseTracking ResumeTracking SaveTrack ListTracks GetTrack RenameRoute RemoveRoute; queries: ListRoutes ListRouteSummaries GetRoute GetRouteProfile readTrackTotals displayPath liveDisplayPath (a growing track is downsampled again only every 60 new points; between passes new points are appended)
- Ports: LocationGateway TrackProcessor TrackRepository TrackLinesReader TrackStartReader RouteRepository RouteImporter StravaImporter ImportedActivityStore
- UI: track detail with totals; the Routes page (`ui/routes/RoutesPage.svelte`: pick, name, remove and ride a
  route or a part of it; drawn from `ListRouteSummaries`, 201 heights a route, read two routes at a time);
  `RoutePicker`, the same routes as a list for the coach's goal; `GpxRouteImport`, which stores a chosen GPX
  file as a route on the player start form, the Routes page and that list; and the
  cockpit's live MapPane (lazy Leaflet, blank offline basemap, no external tiles). The cockpit
  holds/resumes GPS without persisting a paused row and saves the track atomically with its
  recording through the persistence rules.

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. The app shell remains usable without Geolocation; report it at outdoor start and keep indoor recording usable. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=outdoor npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.
