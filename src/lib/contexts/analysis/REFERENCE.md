# analysis — feature reference

Detail for the analysis context. The context map, core invariants and the
events/use-cases/ports lists live in [CONTEXT.md](./CONTEXT.md). Read only the
section for the feature you are changing.

- Terrain detection resamples each measured span onto a 10 m grid,
  smooths over 60 m, then keeps rises that clear the floor of 30 m over 300 m at 3%, with
  hysteresis turning points, small-dip merging and lead-in/run-out trimming before the
  verdict. A rising leg too gentle as a whole is searched for the hills inside it, so a
  climb in a long false flat is found. Every climb carries its length, rise, average grade,
  steepest 100 m/500 m/1 km stretches with positions, FIETS index and Strava-style category.
  Spans without altitude yield no climbs and that is not an error. Fixes without a position
  or altitude are never filled in: a span reads on past them when the next measured fix lies
  within 50 m of the last (a pause, a short dropout) and splits at any wider jump. It also splits where the altitude
  steps 15 m or more at over 30% across a stop of a minute or more: the altimeter was
  reset, nobody climbed it. A climb
  with at least 65% of the gain and length floors is stored `faint`: altitude noise puts a
  30 m hill above the floor on one ride and below it on the next. It counts as an ascent
  once its group holds a climb that is not faint; `measuredClimbs` hides it until then, and
  every projection reads climbs through that filter.
  Point-to-path distance is a local tangent plane at the leg start: only longitude is
  scaled by cos(latitude). Before December 2026 latitude was scaled too, so north-south
  offsets were under-measured (30 m read as ~19 m at 51°N) and matching was looser than
  30 m.
- Activity summary: performance analysis also stores `Recording.summary` (distance,
  moving time, ascent, average speed, HR and power, work) beside the performance, so the
  activity list never reads samples. Readings are time-weighted, never bridged across a
  gap over 5 s (10 s in a file that records less than once a second); distance, moving time and ascent come from the linked GPS track when it
  covered any, else from speed and grade. On a track, steps under 0.5 m/s are no moving
  time and only rises of 2 m or more count as ascent, 10 m or more when the phone recorded
  the track (its fixes carry an accuracy). Every list, total and coach query counts the
  moving time as training time, and the whole duration only when no movement was measured. Unmeasured values stay null. PERFORMANCE_VERSION
  reruns only performance jobs for it, so terrain is not analyzed again.
- Background analysis: one job per stored recording (performance) and track (terrain)
  in `analysis.jobs`. RunAnalysisQueue reconciles jobs with storage by keys only
  (new targets get a pending job, jobs of vanished targets are dropped, finished jobs
  from an older ANALYSIS_VERSION run again), then runs pending jobs strictly one at a
  time, performance before terrain, yielding between jobs. Terrain runs in track start
  order (primary keys read from the track identity index, undated tracks last), because
  a climb joins the groups of earlier rides. It holds during a ride
  (RideStarted to RideEnded) and an import (ImportStarted to ImportFinished). A failed
  job keeps its reason and retries on later runs up to 3 attempts, then stays failed
  until the athlete retries. Triggers: app idle after start, TrackSaved, SessionSaved,
  ImportFinished and ThresholdsChanged (which reruns that sport's recordings from the
  changed date on unless they carry session thresholds). Settings can recalculate on request
  (RecalculateAnalysis): every performance job, every terrain job, or both run again
  from fresh attempts, and the heatmaps can be dropped (rebuilt in the background).
  The queue holds and waits for the running job first. Recordings and tracks themselves are never changed. A cockpit save is analyzed
  while saving and carries a current analysis marker; on SessionSaved the queue adopts
  it as done, so only its track runs. Coaching is rechecked once per run, and only when
  recordings changed. Pages read stored results only: lists, load and history from
  `summaries()`, which have no curves; an estimate reads in full just the activities of its
  own window (`fullBetween`). Only the CSV export reads every stored climb path. A backlog stays cheap per job:
  the performance and terrain workers are each kept across consecutive jobs and closed
  after 15 s idle (a crash closes them; the next job starts a new one). The terrain
  worker holds the known climbs (path, gain and group only): before each job only climb IDs are
  read and only unseen climbs cross, in chunks of 50, so a job never re-reads or
  re-copies the whole history; a new worker gets the full set once. Matching indexes the
  path on a grid so each point checks only nearby legs, and drops a candidate as
  soon as it can no longer reach the asked coverage, with results identical to a full scan.
- Recording rows are summaries: per-second samples live in `analysis.samples`, written
  with the recording in one transaction, so listing recordings (Progress, Coaching,
  import duplicate checks) never loads samples. Only analysis reads them, through
  RecordingSamplesReader; a legacy row still holding inline samples is read too.
  Reading the samples and posting them to the worker run as separate main-thread
  tasks. Profiled on the production build at 6x CPU throttling, a 6-hour ride (21,600
  samples) costs about 33 ms to read and 23 ms to post, with no long task; the read
  grows linearly, so a ride over roughly 9 hours would exceed 50 ms on such a device.
- AnalyzeRecording stores the performance result with its finished job in one
  transaction. Session thresholds typed in the cockpit win; otherwise the Athlete
  history in effect on the recording's date applies, else none. The recording keeps an
  analysis marker (version, time, threshold source and entry IDs). A recording without
  samples keeps its stored summary and is only marked analyzed.
- A dated Athlete entry may also carry an optional body weight (30–250 kg). Body weight
  is not sport-specific: `readBodyWeight` returns the newest weighed entry of any sport in
  effect, or null. The simulated trainer uses it plus a stated 9 kg bike for road speed;
  without a weight, simulated speed stays null. Weight never changes load.
  `RecordPastWeights` adds weights of earlier days from a connected service in one transaction:
  a day with a weight keeps it, and WeightsChanged replaces ThresholdsChanged, so nothing
  is analyzed again.
- Climbs are counted by their own path, never by the ridden route they lie on.
  Each new climb joins all stored or earlier same-ride groups it matches: the shorter
  path, resampled every 20 m, must lie at least 80% covered inside the longer one within
  30 m, and the longer path must also reach 80% (the mutual rule). When the two share an
  end within 100 m, 50% of the longer path is enough if the climbs are comparable in gain:
  at the same top the smaller gain is at least 50% of the larger, at the same foot alone,
  or when either is faint, at least 70%. A flat lead-in or run-out one ride's detection
  kept leaves the gain alone; a skipped wall or a turn-off halfway does not. A climb
  bridging stored groups merges them. Otherwise it starts its own group. Without a shared
  end a longer climb never matches a short one inside it, nor a crossing or parallel road.
  The values are calibrated on one athlete's nine years of rides by
  `climbs.archive.test.ts` (opt-in through `TMW_STRAVA_ARCHIVE`), which follows every
  detected hill's road through every ride, without altitude, and compares: ascents missed
  fell from 41 to 14 and ascents listed as another climb from 49 to 23, of about 865.
  What is left is mostly a short hill inside a much longer climb, and hills at the 30 m
  floor. "Times climbed" is the number of ascents in the group
  (hill repeats in one ride each count) and the best time is the fastest ascent's own
  first-to-last-fix time, among ascents at least 80% as long as the representative one, so
  joining partway up is no record; the activity page compares times by the same share.
  Before December 2026 climbs carried the link of their whole ride, so every climb on an
  often-ridden route showed that route's ride count; `analysis-009` (v21) made all tracks rerun,
  and `analysis-016` (v33) does so again for the rules above.
  Grouping runs in the terrain worker, which holds the stored climbs (ID, track, group,
  path, gain) prepared once, synced by key; the analyzed track's own climbs
  are forgotten after its job so its new rows are sent again. The main thread never
  reads every climb per job: a first version did, and cost 18-80 ms per ride on a
  desktop CPU with 300-3,000 stored climbs, freezing phones during the rebuild.
- AnalyzeTrackTerrain runs as the terrain job of a saved track (a track still being
  recorded waits), replacing that track's climb rows;
  stored results back the read-only climb, history and CSV projections
  exposed to the pages, AI and Coaching alike. Its idempotence keeps a rerun from ever
  double-counting a ride.
- Climb pages consume read-only projections only: `GetClimbs` lists one entry per climb group, filtered and sorted (a
  hill ridden on many rides is listed once, with the group's times climbed and best time beside the
  representative ascent's stats); riding's course picker uses it. `GetClimb` resolves the profile, and the detail
  map draws the climb alone with its start and top; `GetClimbAttempts` aggregates measured power, speed and HR
  for each recurring ride. Missing samples and unmeasured fields stay null and never become zero. No projection
  asks an elevation service or remote provider.
- `GetClimbRideProfile` gives riding an indoor course: one stored climb of the athlete's own
  ride, from its foot to its top, resampled on the shared 10 m grid (`shared-kernel/elevation-profile`).
  Distance accrues only between consecutive fixes. It is refused when the climb, its track or two
  measured altitudes are missing. `GetCatalogClimbRideProfile` does the same for a climb of the catalog that the
  athlete never rode, from its published or satellite heights; without heights it is refused.
  `GetActivityRideProfile` gives the road of a whole activity, without the fixes of its pauses, and stores nothing.
- The `/climbs` page reads the climb atlas (`application/queries/climb-atlas.ts`, `app.climbAtlas`): `GetClimbAtlas`
  joins every catalog climb with the athlete's groups (`domain/terrain/atlas.ts`), so a hill the catalog knows is one
  climb and a hill it does not know is listed as the athlete's own. Each climb gets a riding area
  (`domain/terrain/areas.ts`); areas ridden in come first. It reads the climb outlines once and no track.
  `GetClimbTimes` lists the times up one climb with the activity of each, late joins marked and never the best.
  `GetClimbHeights` reads the heights of one ascent from its own track; `GetClimbGround` gives the land.
  Without the catalog files (first visit offline) the athlete's own climbs still show, with the reason.
  `WishForClimb` keeps "Want to ride": one row per catalog climb in the backed-up store `analysis.wishes`
  (`analysis-019`, v37). A wish stays when the climb is ridden or leaves the catalog, and then no longer shows.
- The atlas files are static and same-origin: `scripts/build-climb-catalog.mjs` (`npm run climbs:index`) writes
  `static/climbs/map-*.json.gz` and `ground-*.json.gz`, named by a manifest that the build makes; the format is
  `src/lib/formats/climb-map.ts`, unpacked in `climb-atlas.codec.worker.ts`. `data/climb-heights.json` holds hill
  shapes from Copernicus EU-DEM, sampled by `scripts/sample-climb-heights.mjs` along catalog roads only, never along
  a ridden track. A shape too far from the published gain is refused, and its climb shows its road from above.
- A climb detail combines the stored elevation profile and selected climb bracket,
  exact FIETS/category/steepest-window stats and a lazy Leaflet map of the climb alone.
  Repeated rides add a sortable attempt table;
  before a second sighting it states that the climb was seen once rather than inventing
  history. Missing attempt channels remain null and display `--`.
- Named climbs use licensed same-origin catalog packs, loaded only for a track's geographic
  box or explicitly for the catalog page. The terrain worker matches ordered foot-to-top
  checkpoints and writes one backed-up attempt row per track/pass; reruns replace those rows.
  Query projections borrow catalog names onto detected climbs only for at least 50% overlap,
  the best fitting pass first,
  and never store a named-to-detected link. Search includes catalog aliases. Missing catalog
  data is an unavailable-offline state, never an empty successful catalog. A pass is dated
  from Outdoor's TrackStartReader in one read, never by decoding its track; an unknown date
  is null, shown as `--` and listed after every dated pass.
- Catalog release 2 corrects the Muur geometry/length mismatch: the upper Muur and
  Kapelmuur (355 m) and the full Brugstraat approach (1,253 m) are separate, explicitly
  labelled variants with OSM-derived road lengths. A full pass can match both variants;
  an upper-only pass never claims the full ascent. Full-climb gain and average grade
  are not copied onto the upper section. Existing completed named jobs requeue when
  `NAMED_CLIMB_CATALOG_VERSION` changes; performance and terrain jobs are unaffected.
  Matching tolerances, ordered direction and uninterrupted GPS-span rules are unchanged.
- Named-analysis release 3 fixes a false negative when a warm-up or GPS wandering stays
  inside the foot's 50 m radius: its earlier closest fix could consume the length limit
  before a subsequent complete ascent. Valid closest-fix attempts remain unchanged;
  a rejected start retries the final local approach within the same foot visit, under
  the same checkpoint-order, uninterrupted-span and distance rules. Only named jobs
  requeue, via `NAMED_CLIMB_CATALOG_VERSION`; performance and terrain do not rerun.
- The Belgian pack also ships OSM-derived uphill road variants for Oude Kwaremont,
  Paterberg, Koppenberg, Mur de Huy and La Redoute. Labels and `SOURCE.json` identify
  their actual endpoints: an approach or plateau is not silently required by a shorter
  uphill variant, and a partial variant never claims the full race-climb length or gain.
  Lengths come from connected public road geometry; no missing elevation is fabricated.
  Full public road fixtures test ascending matches, reverse rejection and GPS-gap rejection.
- Named-analysis release 4 adds licensed `Ardennes.gpx` reference tracks: 273 Belgian
  variants and 57 Luxembourg variants in their respective on-demand packs. A Garmin
  `001` duplicate is a search alias, not a second climb; all other source tracks remain
  distinct, including the longer Huy and Redoute variants beside the shorter OSM roads.
  Lengths use the complete original paths; checkpoints retain endpoints and direction
  with at most 5 m measured simplification error. These are contributor-supplied
  reference geometries, not independently verified OSM roads; sparse source legs
  remain sparse. No unverified published elevation/grade statistics are invented.
  Source checksums, CC BY 4.0 attribution and local country classification are in
  `data/climbs/SOURCE.json` and `NOTICE`. Full source fixtures cover matching, reverse
  and GPS-gap rejection, variant scope and duplicate aliases. Existing named jobs
  requeue through `NAMED_CLIMB_CATALOG_VERSION`; other analysis does not rerun.
- Named-analysis release 5 adds 211 reference variants from the further Dutch and
  Vosges collections (173 NL, 3 DE, 35 FR). Goudsberg Lunteren and the two existing
  Morbieux approaches reuse canonical entries with search aliases. The supplied south
  Morbieux reference starts beyond the mandatory foot and is not a full completion.
  Five flat/descending bridge/tunnel references are excluded at the contributor's
  request; the 70.7 km Waterloo journey is not turned into a named climb.
- Named-analysis release 6 adds 342 Black Forest, Limburg and remaining Veluwe
  reference variants (273 NL, 69 DE). The byte-identical Heerlen-Kerkrade file is
  imported once; Mont Gaia is an alias of the same Brughofweg ascent. Kakertsweg's
  descending source is reversed to preserve uphill matching, with a regression using
  its real reference elevations. Both releases use the same licensed-reference
  geometry, length and source-provenance rules as the Ardennes expansion. New roads
  and longer approaches remain separate even when another variant has the same hill
  name. Only named jobs requeue; matching tolerances and other analysis are unchanged.
  The catalog build ships `NOTICE.txt` and `SOURCE.json` beside the compressed packs,
  so static-only deployments retain data attribution and derivation details.
- Named-analysis release 7 adds Berendries (`osm:berendries`, 946 m main carriageway,
  OSM ways in `SOURCE.json`), which the athlete-export calibration required. The
  calibration (`namedClimbs.archive.test.ts`, opt-in through `TMW_STRAVA_ARCHIVE`, never
  committed data; its second test lists often ridden hills no catalog climb names) keeps radius 50 m, length 0.8-1.25 and the 10% dense-path miss share.
  At the athlete's choice, a GPS gap is bridged when the rider reappears within the
  radius (a wider jump still splits), and a ride may join at a checkpoint within the
  first 10% of a climb (at most 1 km). A late join is stored with `joinedM`, counts as
  ridden, and never as the best time; full ascents are matched first, unchanged. The
  measured evidence is in the plan's decision log. Only named jobs requeue.
- Named-analysis release 8 leaves a wait at the foot or top out of an ascent. Standing within
  15 m of an end for over 20 s used to count when the fix on setting off was the closest one
  (a 163 s Paterberg read as 290 s); a stop further down still counts. The use case offers the
  matcher only the climbs whose box a ride came near, and skips the worker without any: a pack
  covers a country, and 464 of the calibration's 523 rides pass near no named climb. Matching
  that history takes about an eighth of the time with the same passes. A detected climb takes the name
  of the pass closest to it in extent, so a full Muur is not labelled as its upper section, and
  its page shows the same group name as the overview. Only named jobs requeue.
- Named-analysis release 9 adds 194 climbs in and around Flanders, only climbs known by name.
  `data/climbs/flanders-roads.source.json` holds one record per climb: the source of the
  name, the OSM ways in riding order, foot, top, their heights in the official Flemish 1 m
  elevation model, the published figures and what proves the road (`figures`, `street` or
  `article`). It also lists the climbs left out and why. Published figures only check a road;
  shuffled between climbs, length and gain agree by chance about half the time, so the summit
  height is the check that counts. `scripts/import-flanders-climbs.mjs` rebuilds the entries
  (`--heights` rereads the heights). Checkpoints sit every 30 m, also on straights, so the
  missed share is a share of the road. Only named jobs requeue.
- Named-analysis release 10 adds 35 climbs with the same records and checks: 16 in the
  Hageland, 14 in Limburg including Voeren, and five elsewhere. Seven of them had been left
  out of release 9 for want of a proven road. Schophemerheide is another name for the
  existing Kattenrothberg. A road starts at the turn into the climb, not on a flat side road:
  riders come from either side. Hertstraat, Horenberg and Makkegem were trimmed for that.
- "Name this climb" (plan step 6.1) names a detected climb's group with the athlete's own
  name, for local hills no catalog knows. One row per group in the backed-up store
  `analysis.athleteClimbs` (`analysis-013`, v28): the name, and as path the ascent it was
  named from, resampled every 25 m from foot to top, with that ascent's ridden length.
  Renaming keeps the path. A rebuild or merge can give the group another ID; renaming and
  removing then find the name through its matched pass. The catalog port adds these entries (`source: 'athlete'`,
  `licence: null`) to the shipped packs, so the same named job matches them on every
  track with the same rules (dense path: at most 10% of checkpoints missed); naming or
  removing a name requeues only named jobs. Climb projections name a climb by a
  catalog pass first, then the athlete's name for its group, then an athlete-named pass,
  then "Climb N"; the UI offers naming only when no catalog name applies. Named-climb
  pages label such climbs "Named by you" with a measured, not published, distance and
  no third-party attribution. Names never leave the device.
- The `/activities` page lists every saved recording, newest first, and opens on that full List
  without a chart or week total. The explicit Month and Year views draw blocks from summaries only
  (`readActivityCalendar`, never samples), grouped by the device's local calendar rather than the
  UTC days of the PMC. A Month day opens its only real activity directly or a sheet when several
  exist; Year opens Month. The Numbers heatmap uses the same real-activity filter, and a day with
  none opens an explicit empty day sheet. The Numbers sheet's year heatmap shades days by load, time
  or count at fixed bounds (load 50/100/150 TSS, time 30/60/90 min, count 2/3/4), with "not measured" never
  treated as a rest day. Partial sums name how many activities lacked the value. An analyzed
  activity without load says why from its stored analysis marker only: no samples, no threshold in
  effect on its date (linking to Athlete thresholds), or thresholds without the needed measurement;
  an unanalyzed one counts as pending, never as missing. Simulated recordings are listed but never
  counted in period totals or shown in day sheets; undated recordings are listed under "No date".
  View, day and columns are kept in the URL; retired week links open List, and arrow keys move the
  selected day.
- The activity page (`/activity/[id]`) reads `readActivityDetail`, summaries only (never
  samples): the recording, its sport descriptor, measured seconds, four power bands
  derived from the stored zone minutes (Z1-Z2 up to 75% FTP, Z3 to 90%, Z4 to 105%,
  Z5+ above; Z3 and Z4 are differences of the stored cumulative fields, never stored
  themselves), the older and newer dated activity across sports for walking, and the
  calculation notes. The notes re-resolve history thresholds from only the entries the
  analysis marker names, so a later calibration never appears as used; entries removed
  since are counted, not guessed. Without stored zone minutes there are no bands, never
  four zeros. An unreadable threshold history costs the notes only, not the page. Watt
  bounds floor, because each band includes its upper bound.
- `openActivityStreams` reads one recording's samples for its page (null when it has none)
  and runs every computation over them in the activity worker (`activity.worker.ts`, a kept
  worker closed after 15 s idle). The samples cross once per activity; a request for another
  activity, or the first after the worker restarted, loads them again, and a worker holding
  another activity answers with an error rather than computing over the wrong samples. A ride
  that followed a workout passes the per-second targets and step indexes from Riding's DTO by
  value. Laps: each lap, in ride order, takes the next contiguous run of seconds in its step,
  so a step restarted with "back" maps each lap to its own time; a lap with no recorded second
  has no stats, and a ride saved before steps were kept has none for any lap. Averages count
  measured readings only; the target is the mean prescription with the intensity in effect.
  Timeline: the session clock averaged into at most 600 buckets (one per pixel of a phone
  chart), power, target, heart rate, cadence, speed (km/h) and grade (%), a bucket without a
  reading null so pauses and dropouts draw as gaps; workout steps become shaded spans. Splits,
  for activities without a workout: fixed windows of 1, 5, 10, 15, 30 or 60 minutes, the
  shortest giving at most 40 rows, with windows that recorded nothing left out.
  Measured summary: average and max power, NP (shared kernel), IF and seven Coggan zones
  of the FTP the analysis used, VI, work, heart rate, cadence and max speed, computed from
  the samples when the page opens, so nothing new is stored and no re-analysis is needed.
  Each second counts once, as for the stored zone minutes; without that FTP there are no
  zones or IF and the page shows the four stored bands.
  Athlete's watts and this page share one table (`POWER_LIMITS` in `domain/zones.ts`), whose
  limits from 75% up are those of the stored minutes.
  Ranges: spans are summarized in the worker by session-clock seconds, with NP and mean speed:
  the one selected on the page and, in one request, every row of its list. `trackOnTimeline`
  joins a saved GPS track to the timeline by time (nearest fix within 5 s or half a bucket, a GPS
  gap stays a gap) and adds position, elevation, grade, GPS speed and `progress`: metres
  travelled and climbed fix by fix, so a span's distance and climb are exact between buckets.
- The activity page is the map and sheet of `docs/DESIGN.md`. `load-activity.ts` reads samples,
  track, workout and climbs once; each part fails on its own and says so. The route is drawn on
  the Web Mercator plane (`routePlane` with `planeFrame`) over contour land that the worker makes
  from at most 171 of the ride's own altitudes, spread sideways by nearness (`land`): a picture,
  not a survey. With OpenStreetMap opted in (Settings), real tiles take the land's place at the
  same fixed view; the land returns where tiles cannot load. The
  list holds the workout's steps; else, except in pace sports, the ride's climbs beside the
  last earlier ascent (`getRideClimbs`); else kilometres (every one in pace sports, at most 12 rows
  otherwise); else equal times. A step list without sections calls the easy steps before the first
  and after the last interval warm-up and cool-down. Best efforts are the stored curve at seven
  durations, placed on the ride by the worker (`bests`). Without power, time in zones counts
  heart rate in the zones of the threshold the analysis used (`heartZones`).
- The activity detail compares the power curve with the best of the same sport's earlier
  activities in the 42 days before (`curveComparison`), simulated ones excluded; an undated
  activity, or a duration nothing earlier recorded, has no best.
- Delete activity asks for confirmation, then `DeleteActivity` removes the recording and its
  owned samples, ride session, analysis jobs and derived data in one storage transaction. A GPS
  track and its terrain rows stay while another recording references that track. The analysis
  queue finishes its current job before the delete and reconciles afterward; `ActivityDeleted`
  asks Coaching to reopen affected completions, refresh evidence and recalculate future weeks.
- `readDoubles` (Settings, Double activities) groups activities of one sport that are here twice: the
  same start within a second, or at least 80 % of the shorter one inside the other. Nothing is
  removed by itself; the athlete deletes a copy with a second tap.
- `earlierRides` keeps, of the rides riding found for the same workout, the five newest
  recorded before this one, real with real and simulated with simulated, from stored
  summaries. The page adds a "Last time" column to the laps table: the same step's average
  power on the newest earlier ride (nth lap of a step matches its nth lap there), computed
  in the activity worker from that ride's samples; a ride without per-step samples shows `--`.
- The activity page's customize drawer hides timeline lines (at least one stays) and adds
  two views computed in the worker (`distribution`): time in 25 W power bins (wider above
  1000 W, at most 40) and heart rate against power, split at the middle of the session clock.
  Heart-rate change between halves is compared only over 300 matched seconds, coasting left
  out. Choices last for the visit and show as chips. W′ balance is not shown: no W′ is stored.
- Public coaching queries expose recording ID, duration and TSS for review, plus
  timestamp, plan-session association, load zones, session-RPE and wellness
  evidence for adaptation. Missing measurements remain null. Recording coverage
  is complete only from the athlete's declared start date (`analysis.coverage`,
  one row, withdrawable); windows starting earlier stay incomplete. Wellness is
  entered only in this app, so a successful read of `analysis.wellness` is
  complete. No absence is interpreted as zero.
- Plan generation reads a per-sport, per-load-method training-history snapshot:
  dated today, weekly-averaged minutes and TSS over the four weeks ending today
  (no activity in them is zero, rest), the longest session of the 30 days ending today, the
  FTP and the threshold pace in effect on that date (Athlete
  history first, else the newest one a saved activity carried; `thresholdPaceSource`
  says entered, estimated or session) and an explicit sufficiency assessment
  (positive recent volume plus a usable calibration for that method: an FTP for
  powerTSS, a threshold pace for rTSS, which also sets `calibrated`). A cycling
  FTP never calibrates a pace sport. Simulations and undated recordings never
  contribute; missing measurements stay null and snapshot freshness stays the
  consumer's decision.
- Athlete inputs: one Hooper check-in per UTC date (sleep, fatigue, stress,
  soreness, each 1 best to 7 worst or null; at least one answer), a recording
  coverage statement (UTC date, not in the future), and session RPE on a real
  saved recording (CR-10 integer 0-10 or null; simulations rejected). Saving any
  input rechecks the latest plan through Coaching's adaptation command.
- For newly recorded cycling activities with entered FTP, the worker stores
  measured-power zone minutes: Z1-Z2 at or below 75% FTP, Z4+ above 90% and
  Z5+ above 105%. Seconds without power are not counted; the field is absent
  without FTP or power.
- For newly recorded cycling activities with entered FTP, the performance
  worker stores a compact lower bound of observed seconds above 105% FTP and
  their timestamp bounds. Missing power and gaps do not add time. Coaching
  receives the summary, not raw samples; simulations are excluded.
- Runs with a threshold pace get the same summary, measured as seconds whose
  hill-adjusted speed (the rTSS grade cost) exceeds 105% of threshold speed.
  Missing speed does not add time; without a pace the field is absent.
- The activity FTP preview reads only the saved 8- and 20-minute best mean
  power summaries from the worker. A missing duration stays null; no samples
  are rescanned. Non-cycling activities and simulations are excluded.
- `/heatmap` ("Watch it grow", proposals/heatmap-watch-it-grow) draws every road ever ridden
  and a timeline of the months it took. It opens from the heatmap overview below, on the
  area where most activities start, at the last month. A worker
  (`heatmap-grow.worker.ts`) counts the runs over each pixel up to the chosen month and
  colours the count on a logarithmic scale, new road of that month in its own colour; one
  month further only adds that month's runs. The page starts the worker while it reads and
  only puts up finished pictures; while the map moves, the last picture and the drawn land
  move along by CSS. The land is a repeating pattern that says nothing about the place.
  With OpenStreetMap on in Settings its tiles lie over the land, recoloured once each for
  the night (`ui/map/night.ts`); they are asked for after the roads show and only for a
  view that stands still, never for playing. A missing tile leaves the land.
  Activities without a date count in the last month only. No Geolocation permission; only the opt-in tile requests
  leave the device, and no heatmap data enters the precache.
- The heatmap overview (BuildHeatmapOverview, GetHeatmapOverview) is the small file the
  page opens with. Per sport and for all sports it holds every road in month order, exact to one pixel at
  zoom 12, each run marked new or known, and the kilometres of new road per month. New
  means that no earlier activity came within one cell of a zoom-20 grid (24 m at 51
  degrees north, 38 m at the equator), so two parallel roads that close are one road. New
  or known stretches under 60 m take their neighbour's label, a way back over a new road
  adds no length, and nothing is drawn or counted across 1 km without a fix. Against an
  invented rider with a known answer it finds 5 to 8% fewer kilometres. The month is the
  athlete's local month at the start. A track without a start, before 1990 or more than a
  day ahead is undated: drawn last, in no month, its own kilometres apart. It also holds
  where most activities start and go, and stops at 1,000,000 points, saying so. A
  worker (`heatmap-overview.codec.worker.ts`) decodes the stored lines and builds it, oldest
  track first; a track with a corrupt line is skipped whole. It is stored in `analysis.heatmapMaps`, one row
  per sport, keyed by a hash of track, fix count and month; device-local and never backed
  up. The read serves the stored row at once, also during a refresh.
- Street detail is what the page draws from zoom 12.5 on: the same runs, exact to one pixel at
  zoom 16 (about 1.5 m), cut into pieces of one zoom-11 tile. It is built and saved together
  with its overview, in the same store and transaction, and read by that overview's id; null
  means a newer overview replaced it. The page reads the pieces around the view one at a
  time, and a part without its piece shows the overview's line. A sport keeps up to
  4,000,000 exact points; later rides then get the coarser line, so no road goes missing.
- The heatmap is prepared up front, not on the page. RefreshHeatmaps reads the tracks'
  stored lines once through Outdoor's TrackLinesReader, in small pages and without
  decoding them, so the main thread never decodes a track; it hashes IDs and stored fix
  counts and rebuilds each GPS sport's overview and street detail when its input changed. It runs
  after an import finishes and after a saved track, at startup until one refresh finished whole,
  never during a ride or an import (held until they end), one run at a time, and
  announces HeatmapRefreshed so an open page rereads. A restored backup or snapshot drops
  what was made from the old tracks and asks for a refresh too. The page reads through
  GetHeatmapOverview; only an empty store builds on the spot.
- Two stores of earlier heatmaps are left, `analysis.heatmap` (heat cells) and
  `analysis.heatmapLines` (a line index). Nothing reads or fills them; startup and
  recalculation empty them (`oldHeatmaps`) until a migration removes them.
- Threshold history: dated calibrations the athlete enters on the Athlete page, one entry
  per sport and UTC date (FTP in W for watts sports, threshold pace in s/km for pace
  sports, threshold HR in bpm where the sport has HR; at least one value; date not in
  the future; same date replaces). Each value resolves separately to the newest entry
  dated on or before the activity; a null value falls back to an earlier entry, and an
  activity older than every entry has none, so a later calibration is never applied
  backwards. Resolution reports the source entry IDs for audit. An Athlete sheet sets or
  clears one value (EditThreshold): the date's other values and their estimate marks stay,
  and the entry goes with its last value. Body weight belongs to the athlete: the newest
  entry of any sport applies, on one date the one saved last. Only the Athlete page edits
  the history: cockpit thresholds are prefilled from it but stay per session. Changes emit
  ThresholdsChanged with the sport and first affected date.
- Training zones (readCurrentZones, display only): seven zones (1-4, 5a-5c) after Joe
  Friel's tables from the thresholds in effect now. Heart rate zones in whole bpm from the
  threshold HR (the ride table starts zone 2 at 81%, the run table, used by every other
  sport, at 85%); pace zones for pace sports from threshold pace, with the 4|5a boundary
  at threshold pace where Friel's table overlaps; power zones for watts sports from FTP
  as Coggan's seven levels, on the same floors as the workout profile bands (55, 76, 91,
  106, 121 and 151% of FTP), in whole watts. A missing threshold gives no zones,
  never defaults. Zones never set targets, plans or zone minutes.
- Estimated FTP (watts sports), always 95% of a 20-minute best (Allen & Coggan) and
  saved as entries marked `ftpOrigin: 'estimate'`; a typed FTP is never replaced and a
  same-date entry keeps its other thresholds. EstimateFtpHistory rebuilds the whole
  estimated history (earlier estimates are replaced, so it is idempotent): before the
  first typed FTP each UTC month gets the best of the 90 days ending with it, dated the
  1st, skipping months within 2% of the previous one, so with nothing typed the newest
  month is the current FTP; from the first typed FTP on, estimates only raise the FTP in
  effect, dated the ride's day. It runs on ImportFinished before the analysis queue
  resumes, from stored 20-minute bests plus the ones the codec decoded for the new rides
  (by the same 1 Hz rules as the power curve), so every new ride is scored once against
  its own date's FTP. A ride that is neither analyzed nor among those efforts is
  unknown, and nothing is estimated then; a ride whose analysis job failed counts as one
  without an effort. It also runs when the queue drains with nothing left, so history
  analyzed before any FTP applied gets estimates (idempotent, so it settles after one
  rescoring). Settings > Recalculate runs it on request.
  After SessionSaved, RaiseFtpFromRecording raises the FTP when the ride's 20-minute best
  beats the FTP in effect that day; lower or equal never lowers it. Each change emits one
  ThresholdsChanged from its earliest date and FtpEstimated for the notice.
- Threshold pace estimates for pace sports (`readPaceEstimates`, a proposal only), from
  stored pace curves (GPS speed, not grade-adjusted): critical speed is the least-squares
  slope of distance on time over the best 5-, 10- and 20-minute paces of the 90 days up to
  the clock (Jones & Vanhatalo 2017), dated from its oldest basis run. It needs two of
  those durations and a plausible fit (D′ 50-600 m, pace 2:30-12:00/km); easy-only
  history whose bests barely differ yields the reason instead of a value. The other
  source is a run the athlete picks as a 30-minute test: its best 30-minute pace, dated
  on that run. Paces are rounded up to the slower second, because a too-fast threshold
  would understate rTSS. RecordEstimatedPace saves the chosen one marked
  `paceOrigin: 'estimate'`; a typed pace on that date is never replaced, other values on
  the date stay, and ThresholdsChanged rescores from that date.
- Threshold heart rate estimates for every sport with HR (`readHrEstimates`, a proposal
  only). Performance analysis stores, from plausible readings (30-240 bpm) only, the best
  10/20/30/60-minute mean HR (`hrCurve`) and, for watts sports, disjoint steady 5-minute
  stretches with power and HR in every second (`hrPower`: mean power against the mean HR
  of the last 3 minutes, after the lag; each 30-second mean within 15% of the stretch,
  at least 50 W; at most 48 per recording). Heart rate at FTP (watts sports with an FTP
  in effect now) reads a least-squares line of HR on power at that FTP over the last 90
  days; it needs 8 stretches reaching 75% of FTP and spanning 20% of it, a rising line
  and r² of at least 0.3, and is dated from its oldest ride. Pace sports store steady
  stretches of hill-adjusted speed (`hrSpeed`, the rTSS grade cost; seconds without grade
  are skipped, never taken as level; 30-second means within 20% for GPS noise, faster than
  12:00/km), and heart rate at threshold pace reads the same line at the threshold speed
  in effect now, under the same requirements. Best 20 minutes is 95% of
  the highest 20-minute HR of the last 90 days, dated on that activity: derived from
  Friel's test (the last 20 minutes of a 30-minute all-out effort, no factor), a few beats
  lower on purpose; it reads low without a real all-out effort. Sources and labels of
  every estimate: `docs/coach-evidence.md`. Both round down to whole bpm
  (a too-high threshold understates hrTSS) and must fall in 100-210 bpm.
  RecordEstimatedHr saves the chosen one marked `hrOrigin: 'estimate'`; a typed HR on
  that date is never replaced, other values and their origins on the date stay, and
  ThresholdsChanged rescores from that date. PERFORMANCE_VERSION 3 stores the HR curve and
  power stretches, 4 the speed stretches.
- The threshold overview (`readThresholdOverview`, the Athlete page "Your body") also carries
  `hrSuggestion`: heart rate at FTP or at threshold pace when it can be read, otherwise
  the best-20 estimate, compared with the saved threshold HR as higher, lower or similar
  (within 2%), never as stronger or weaker. "Use" only fills the form's heart rate field,
  keeping that date's other values; nothing is saved until the athlete saves. The mark on a
  label saves the suggestion in one tap instead: the same dated entry Use and Save would
  save through EditThreshold, announced for rescoring. Coach links
  to Athlete for each planned sport whose FTP, pace or heart rate estimate differs from
  the saved value by more than 2%.
- Your body (`/athlete`) reads the day's all-sports form (`readCombinedForm`) for its words,
  the measured heart limits (`readHeartLimits`: the median of the newest 60 morning readings,
  null under 7; the second highest peak up to 220, simulated activities excluded; both hidden
  when they contradict) and the figure choice (`BodyChoiceStore`, localStorage
  `tmw.athlete.body`, `woman` or `man`, outside backups, cleared by the local erase). Its three
  labels open the threshold sheet, and a label's mark accepts the shown suggestion in one
  tap; its zones table is `readCurrentZones`.
- Morning readings (`RecordMorningReadings`, store `analysis.morning`, migration
  analysis-014, v29): one reading per local day from a connected service (Intervals.icu),
  with resting HR (30-120), HRV as rMSSD ms (5-300), sleep seconds (0-86 400) and the
  service's sleep score (0-100). Out-of-range values become null; a day with nothing in
  range is not stored; an unchanged day is not rewritten. Changed days are written in one
  batch and announced by MorningReadingsRecorded. Backed up, restored and erased like the
  check-ins. The Hooper check-in stays separate and is entered only here.
- Aerobic signals (`readAerobicSignals`, information only): per heart rate sport, the
  last three activities with at least three steady stretches are compared with the line
  of heart rate on effort through every other activity's stretches of the last 90 days
  (the threshold estimate's fit, never extrapolated): mean bpm above or below usual, and
  `raised` when all three are 5 bpm or more above. The newest session of 90 minutes or
  more shows its stored decoupling against Friel's 5%. No planning or guardrail rule reads
  either: heat, caffeine, illness or a sensor move heart rate as much as fatigue does.
- An unrated activity's effort rating outlines a guess (`guessSessionRpe`, in the
  activity detail as `rpeGuess`): intensity factor sqrt(TSS / (hours x 100)) mapped onto
  CR-10 after Coggan's levels (under 0.56 is 1, 0.76 is 3, 0.91 is 4, 1.06 is 6, 1.21 is
  8, else 9), at least 7 with ten or more measured minutes above 105% of threshold. Only
  a tap on a number stores it, and the same tap again clears it; the RPE guardrail reads saved
  ratings only. No TSS, no guess.
- The Time machine (`readTimeMachine`, `/time-machine`, information only) reads the stored
  summaries and dated thresholds once: a year of all-sports fitness and minutes per UTC day,
  and per sport the best efforts (watts from 5 s, or speed from 60 s) back to 90 days before
  that year. Every day after that is worked out in memory, never from storage. `sideOn` gives
  one day: threshold and weight in effect at its end (today's weight, marked, when none that old is known), bests of the 90 days up to it, and the
  curve through them with the threshold as one hour. A sport is known on a day with a threshold
  in effect or a best of 20 minutes or more; otherwise there is no curve and the page shows
  `--`. `domain/compare.ts` reads the curve: the output held for a duration, and the time for a
  distance at the hardest even effort. Rides go through the shared road model and need a
  weight; the four climbs take length and gain from the catalogue, checked by a test. Hours a
  week need all 28 days in the history and a duration on each activity. The page is "Sunny side"
  (prototype 1 of `docs/prototypes/time-machine/`): four tabs — Numbers, Climbs or Races,
  Power or Pace, and Bottles — with words instead of a score; the Bottles tab reads `loadOn`, the
  day's all-sports fitness and form.
