# Ubiquitous language

| Term                                                                                                                             | Context       | Type                      |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------- |
| Sport: stable, open ID; missing legacy field means ride                                                                          | shared-kernel | SportId                   |
| Descriptor: sport label, units, capabilities and load strategy                                                                   | shared-kernel | SportDescriptor           |
| Pace: positive seconds per kilometre stored, displayed per km, or per 100 m for swimming                                        | shared-kernel | Pace                      |
| Split: elapsed time for a measured distance                                                                                      | analysis      | Distance effort           |
| Footpod: running speed and step cadence sensor                                                                                   | devices       | RSC sensor                |
| rTSS: estimated running stress relative to threshold pace using measured grade                                                   | analysis      | LoadStrategy              |
| CSS: critical swim speed, estimated from dated distance efforts and stored as threshold seconds/km                              | analysis      | Threshold pace            |
| sTSS: cubic swimming speed relative to CSS, integrated over active lengths and excluding rest                                    | analysis      | LoadStrategy              |
| Rowing split: time per 500 metres, measured by the machine or the GPS and never worked out from watts                            | shared-kernel | Pace                      |
| Stroke rate: strokes of the oar per minute, kept as the cadence of a row                                                         | devices       | SensorSample              |
| Typed swim: athlete-entered date, time, distance, duration and optional RPE; never uploaded                                      | analysis      | Recording                 |
| Decoupling: change in speed/HR (Pa:HR) or power/HR (Pw:HR) between halves                                                        | analysis      | Performance               |
| Structured exercise prescription                                                                                                 | workouts      | Workout                   |
| Indoor or outdoor execution                                                                                                      | riding        | RideSession               |
| Measured input (null when not measured)                                                                                          | devices       | SensorSample              |
| Protocol adapter for one sensor or trainer                                                                                       | devices       | DeviceGateway             |
| Requested ERG watts, resistance %, slope %, speed km/h or incline %                                                              | devices       | ControlTarget             |
| Hardware-free scripted trainer                                                                                                   | devices       | SimulatedTrainerGateway   |
| Link recovery with escalating delays                                                                                             | devices       | Reconnector               |
| Remembered paired device                                                                                                         | devices       | SavedDevice               |
| Intended path                                                                                                                    | outdoor       | Route                     |
| Unstored imported path, retaining separate segments and nullable metadata                                                        | formats       | RouteDraft                |
| Normalized FIT activity; Unix ms, SI units, nullable measurements and sport                                                      | formats       | ParsedActivity            |
| Pure local file codecs, consumed by context ACLs or codec workers                                                                | formats       | Formats                   |
| Strava bulk export archive: an `activities.csv` manifest plus one file per activity, fully decoded locally                       | formats       | Strava archive            |
| Manifest row of a Strava archive: filename, activity type, date and mapped sport, or the honest skip reason                      | formats       | activities.csv row        |
| Structured workout document (SweatStack spec 0.4.0): sections of steps with duration and %FTP or pace targets                    | formats       | SWF                       |
| Generated, gzip-chunked metadata for the bundled workout library, simulated at FTP 100                                           | formats       | Calibrated index          |
| Planned load of a workout ridden exactly at threshold; a prescription, not a measurement                                         | workouts      | TSS at threshold          |
| easy (IF < 0.75, mostly Z1-Z2), moderate or hard (meaningful Z4+ time)                                                           | workouts      | Difficulty                |
| Dominant training purpose: recovery, endurance, tempo, sweetspot, threshold, vo2, anaerobic or test                              | workouts      | Emphasis                  |
| Read model of local and library workouts the planner may prescribe, filterable by sport, difficulty, emphasis, duration and TSS  | workouts      | Catalog                   |
| Workout profile: the workout's steps sampled to a 1 s target series with a zone per sample                                       | workouts      | GetWorkoutProfile         |
| The one drawing of a workout: step duration is width, effort is height, zone is color                                            | workouts      | EffortShape               |
| One page's settings (filters, display choices) gathered in a modal drawer instead of on the page                                 | workouts      | Customize drawer          |
| Observed path                                                                                                                    | outdoor       | Track                     |
| One timestamped GPS position; missing altitude or speed stays null                                                               | outdoor       | GeoFix                    |
| Point run between pauses, holds or teleport splits                                                                               | outdoor       | TrackSegment              |
| Persisted polyline-encoded track row with measured sidecars                                                                      | outdoor       | TrackRow                  |
| Stop after five sustained seconds below the sport's m/s limit; a 30 s GPS gap resets the dwell                                   | outdoor       | AutoPause                 |
| 1-D Kalman altitude smoothing; never fabricates a missing elevation                                                              | outdoor       | ElevationFilter           |
| Distance, elevation gain and moving time of one segment                                                                          | outdoor       | SegmentRollup             |
| Worker port that cleans, downsamples and rollups fix batches off the main thread                                                 | outdoor       | TrackProcessor            |
| Running outdoor recording from start to pause, resume, save or discard                                                           | outdoor       | TrackingSession           |
| Cockpit GPS pause that stops the watch without storing a paused track first                                                      | outdoor       | Hold                      |
| User-chosen Strava bulk export or activity file, decoded fully local                                                             | outdoor       | Strava import             |
| One step of an import: decoding the archive's activity files, then saving the decoded entries                                    | outdoor       | Import phase              |
| One decoded import activity with its (startedAt, sport) duplicate identity, normalized off the main thread                       | outdoor       | ImportedActivity          |
| Atomic commit of one imported recording and its optional track, or neither                                                       | outdoor       | ImportedActivityStore     |
| Completed activity for analysis                                                                                                  | analysis      | Recording                 |
| Zone minutes                                                                                                                     | analysis      | Zone minutes              |
| Rising span detected on the resampled, smoothed profile: at least 30 m of rise over 300 m at 3% or more                          | analysis      | Climb                     |
| Strava-style badge from length times average grade: Cat 4 to HC, or none below it                                                | analysis      | Climb category            |
| Climb difficulty index: net rise squared over ten times the length in metres                                                     | analysis      | FIETS                     |
| One ride's measured duration and sensor aggregates for a recurring climb                                                         | analysis      | Climb attempt             |
| Climb with a published name and direction, foot to top, as ordered checkpoints (catalog side or athlete-named); not a KnownClimb | analysis      | Named climb               |
| One ride's pass over a named climb: every checkpoint in order inside one span, within the length bounds; descents never count    | analysis      | Named climb attempt       |
| Vertical metres climbed per hour of an attempt                                                                                   | analysis      | VAM                       |
| Aggregation cell of GPS fixes at a chosen latitude-degree grid resolution, with fix count and mean measured speed                | analysis      | Heat cell                 |
| Athlete's 0-10 (CR-10) rating of a whole saved session                                                                           | analysis      | Session RPE               |
| Daily 1-7 sleep, fatigue, stress and soreness self-report                                                                        | analysis      | Hooper wellness check-in  |
| Athlete's statement that every session since a date is recorded here                                                             | analysis      | Recording coverage        |
| Versioned schedule for one goal event                                                                                            | coaching      | Plan                      |
| Training purpose such as base, build, peak, taper or recovery                                                                    | coaching      | Phase                     |
| Up-to-seven-day block of planned sessions and load                                                                               | coaching      | Microcycle                |
| Sport- and method-specific training-load estimate; unknown stays null                                                            | coaching      | TSS                       |
| Projected increase in volume or known load; not a safety guarantee                                                               | coaching      | Ramp rate                 |
| Explained software limit, not an injury prediction                                                                               | coaching      | Guardrail                 |
| Auditable recommendation for a plan and date                                                                                     | coaching      | CoachDecision             |
| Actual-versus-planned saved-session record                                                                                       | coaching      | SessionReview             |
| Selected advisory exchange                                                                                                       | ai-chat       | Conversation, Message     |
| Recovery copy                                                                                                                    | persistence   | Snapshot                  |
| Versioned copy saved to a local file                                                                                             | persistence   | BackupV3                  |
| Append-only storage schema change                                                                                                | persistence   | MigrationRecord           |
| SHA-256 digest used to verify backup or snapshot bytes                                                                           | persistence   | Checksum                  |
| Confirmed removal of all origin-local app data                                                                                   | persistence   | Erase                     |
| Browser-estimated space used and allowed for this origin                                                                         | persistence   | Storage quota             |
| Offline registration                                                                                                             | app-shell     | ServiceWorkerRegistration |
| Basemap: what maps draw under the overlays; offline grid by default, OpenStreetMap tiles after opt-in                            | app-shell     | BasemapChoice             |
| Intervals.icu link: athlete ID plus the BYOK key kept in this browser only                                                       | integrations  | IntervalsConnection       |
| External ID: `toomanywatts:<activity id>`, so a repeated upload updates instead of duplicating                                   | integrations  | ExternalId                |
