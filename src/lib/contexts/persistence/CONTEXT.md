# persistence

## Glossary, subdomains, aggregates and invariants

**Migration**: an append-only `<ctx>-NNN.ts` file. New files declare the target IndexedDB version; pending files run in filename order in the `tmw` version-change transaction. The `persistence.migrations` log stores the filename and UTC application time. The v8 upgrade preserves historical entries with `appliedAt: null` because v8 did not track timestamps.

**Connection**: each tab (and each worker) shares one `tmw` connection through `withTrainingDB`, opened on first use. It closes when another tab upgrades or deletes the database and reopens on next use; a failed open is not cached. When an older tab will not let go, `onUpgradeBlocked` fires and the shell says to close the other tabs instead of waiting silently.

**Shared rows**: whole-store reads of recordings, climbs, named attempts, jobs and thresholds go through `sharedRows`: every query gets the same rows, read once, until a write to that store in any tab or 60 s unused. Rows are shared, so never change one. `watchWrites` wraps the connection's `transaction`, so new repositories, restore and erase announce their writes by themselves; other tabs get store names only, never rows. `AnalysisSettled` uses the same signal to remember, under the `tmw:analysis-settled` localStorage key, that background analysis had nothing left to do.

**Local-only store**: `riding.checkpoints` holds slices of rides still recording (`riding-004`). It is not training data until the ride is saved, so backups, restores and snapshots skip it (`localOnlyStores`); the erase clears it with every other store. Its writes take the storage write lock. `analysis.heatmapLines` (`analysis-010`, no longer filled) and `analysis.heatmapMaps` (`analysis-015`) are local-only too: derived from the tracks, the maps rebuilt in the background. So is `analysis.digests`, see below. A restore replaces the tracks, so it clears both in the same transaction.

**Digests**: `analysis.digests` (`analysis-017`, local-only) holds what pages list: activity summaries without curves, one row per UTC month, and every measured climb without its path except one per hill. `RecordingRepository.summaries()` and `ClimbRepository.outlines()` read them. A writer of `analysis.recordings` calls `keepSummaries` (or `dropSummaries`) in its own transaction, a writer of `analysis.climbs` calls `dropOutlines`; `digests.test.ts` fails for one that does not. A digest with another shape number, or whose row count differs from the original store, is not used: the page reads the original rows and the digest is made again in the background, 100 rows per task. Raise `SUMMARY_SHAPE` or `OUTLINE_SHAPE` when the fields change. A restore clears them.

**Backup**: a local gzip JSON v3 file containing all IndexedDB stores except local-only ones in one consistent read, with snapshots represented as base64 and migrations included as metadata. The file can contain private training, GPS, and chat data. It never reads localStorage and drops named credential fields from IndexedDB records. The `device` field is the literal `browser`, not a device identifier.

`persistence-003` (v12) backfills only absent IDs in sessions, recordings, tracks and workouts.
Route readers and verified v3 backup/snapshot imports also default missing sports to ride.
Legacy labels and unknown nonempty IDs survive export. A new activity saves its recording,
optional track and immutable session in one transaction before coaching is notified.
`analysis-007` (v18) moves per-second samples out of recording rows into `analysis.samples`;
every writer of a new recording splits it the same way in its transaction, and a verified
restore of a file from before the split stores its inline samples apart as well.
`analysis-008` (v20) clears `analysis.segments` and deletes the `terrain:` job keys without
reading rows, so the analysis queue rebuilds the segment ledger after the matching fix.
`analysis-009` (v21) also clears `analysis.climbs`, so climbs are grouped again by their own
paths instead of by the whole-ride segment they lay on. `analysis-016` (v33) clears the same
three again for the December 2026 detection and grouping rules. `analysis-017` (v34) adds the
digests store and an index on job state, so the pending notice reads no finished job.
`analysis-018` (v35) removes `analysis.segments`: recurring road segments were stored for every
ride but no page showed them. A backup that still holds them restores without them.
`workouts-002` (v36) adds `workouts.saved`, the workouts saved for later; the app moves the list
there from localStorage at its next start, so backups hold it. `analysis-019` (v37) adds
`analysis.wishes`, the catalog climbs the athlete wants to ride. `analysis-020` (v38) indexes
recordings by `trackId`, so deleting one activity can tell whether another still shares its GPS
track without reading the whole history. `analysis-021` (v39) adds `analysis.deleted`: the start and
sport of every activity deleted here, in backups too, so an import does not bring it back.

**Android's own backup**: off until the athlete switches it on in Settings › Backups of the Android app (`KeepPhoneBackup`; the native side keeps the choice, in a folder no backup copies). Android may copy one folder, `files/android-backup/`; its rules files include nothing else, so the web storage with its keys never goes along. The native `PhoneBackup` plugin keeps one ordinary backup file there, without recovery copies, renewed when the app opens and the file is 20 hours old, never during a ride. Off and erase delete it, and leave an empty marker: Android skips an empty folder and would keep the old copy, the marker replaces it. Google gets it only encrypted and up to 25 MB; straight from phone to phone has no such limit. Android puts the file on a new phone before the first start: a file without the choice is a found copy, dated by its name as Android does not keep file times, which is offered with `RESTORE` or deleted, and never overwritten.

**Checksum**: lowercase SHA-256 hex of the UTF-8 JSON serialization of `{ version, exportedAt, device, stores }`, in that order, excluding the `checksum` member. Backup encoding, digest, and fflate gzip compression run in a dedicated worker. The document is written and read row by row (`BackupDocument` and `readBackup` in `$lib/formats/backup`), never as one string: a large history exceeds the longest string a browser allows (about 512 MB). Rows are read in batches sized by how long the last one took, all in one transaction.

**Backup restore**: requires `RESTORE`. The worker decompresses and checks gzip, version, fields, store names, record IDs, and checksums before the app opens a writer. It reads the file twice, row by row: once to check everything, once to hand the rows over in batches, so a long history never sits in memory as a whole. The file is capped at 1 GiB and the decoded JSON at 4 GiB. The write replaces aggregate data and restores as much snapshot history as retention permits, reserving one slot for a checkpoint of the previous local data. Migration records in a backup are informational and never change the local migration log. Deletions remembered here are kept and joined with those in the backup. Both restores take the import lock first (a background import is asked to stop; if it does not, the restore is refused), and afterwards the Intervals.icu import forgets its progress and looks at the whole history again.

**Snapshot**: an on-device recovery copy of the aggregate stores. It reuses the backup worker's fflate gzip format, leaves snapshot history and migration metadata empty to avoid nesting, and stores a second SHA-256 checksum over the compressed bytes. Only the newest 50 copies are kept. Upgrades of an existing database capture a pre-migration checkpoint and record it in the schema transaction; fresh databases have no prior data to capture.

**Snapshot restore**: requires `RESTORE`. The worker verifies both the compressed digest and inner v3 checksum. The write preserves snapshot history subject to retention, and adds a checkpoint of the previous local data in the same transaction as the replacement.

**Erase**: requires `ERASE` and deletes all origin-local app data. It asks a running import to stop, waits at most 5 s and then goes ahead. It makes no recovery copy: one could not survive the erase, and failing to build one must never block it. The browser then clears localStorage including credentials, unregisters service workers, deletes caches and clears origin private files. Partial cleanup is reported without a reload. After a successful reload the app may reinstall a clean offline shell, but the data is gone.

Storage quota: the browser's estimated usage and capacity for this origin, not a guarantee of free space. At each launch while storage is not persistent, `EnsurePersistentStorage` calls `navigator.storage.persist()` once (Chromium grants or refuses silently, without a prompt) and keeps the outcome and date under the `tmw.storage.persist` localStorage key, outside backups and cleared by erase. Settings shows that outcome and offers **Request persistent storage** only while storage is not persistent. A denial is reported without changing the estimate into a success.

- Events: SnapshotCreated TrainingDataRestored
- Use cases: GetStorageQuota, ExportBackup, ImportBackup, CreateSnapshot, ListSnapshots, DeleteSnapshot, KeepPhoneBackup, RestoreSnapshot, EraseAllData, EnsurePersistentStorage
- Ports: BackupStore, DatabasePort, EraseStore, MigrationLog, PersistRequestLog, PhoneCopyStore, RecordStorePort, SnapshotStore, StorageQuotaPort

A RecordStorePort (devices, tracks, routes) also reads in pages (`listAfter`: rows after an ID, in ID order, one read transaction each), so a long read never deserializes every row in one task. Outdoor's TrackStartReader walks the tracks' `identity` index with a key cursor, so start times come without reading a row.

Persistence provides typed readers for recordings, tracks, routes, and conversations, an idempotent IndexedDB repository for saved ride sessions (indexed by recording ID since `riding-002`, so a recording finds its session by one row), and a coaching repository for plans and audit entries. Plan creation, adaptation and reviewed session completion update the plan and audit in one transaction; decision and review audit writes are idempotent. Plans are indexed by generation time to retrieve the newest plan, and audit entries are indexed by plan ID and returned in stable time order. After Coaching's typed reset confirmation, one transaction clears both coaching stores and returns the number of plans removed; no other store is included. The adapters implement the owning contexts' public ports; the workouts and devices routes keep their existing bindings to `tmw`.

Activity deletion takes the storage write lock and uses one transaction for the recording, samples,
ride session, jobs, summaries and owned terrain rows. It deletes a GPS track, its jobs, climbs,
named attempts and heatmap cache only when no other recording references the track; a missing
activity returns false and writes nothing. The same transaction remembers the deletion in
`analysis.deleted`, unless another copy stays, the activity was simulated or it has no date. Storing
the same activity again forgets it.

Typed swims use `typed-swim.idb.ts` in the same `analysis.recordings` store as imports, with their
summary digest in the same transaction. They have no performance source or upload candidate.
When a watch swim arrives on the same local day with distance within 20%, `saveAll` deletes the
typed row, samples and job and inserts the watch row in one transaction, preserving plan link and
RPE. Ordinary import identities omit typed rows so they cannot suppress that replacement.

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=persistence npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.
