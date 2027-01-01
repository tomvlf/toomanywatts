// SPDX-License-Identifier: Apache-2.0
/**
 * @file What this part needs from the outside: the phone's position, storage and workers. Tests use the
 * simple stand-ins in memory.ts.
 */

import { type ID, type Reader, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { FixResult, ImportEntry, Route, RouteDraft, Track } from './model';
import { segmentRollup } from './services/rollup';
import type { TrackBatch, TrackRequest } from './tracking';

export type {
	FixResult,
	GeoFix,
	ImportedActivity,
	ImportEntry,
	ImportedSample,
	LegacyRouteRow,
	LegacyTrackRow,
	LocationFailure,
	LocationFailureReason,
	Route,
	RoutePoint,
	RouteRow,
	StoredRoute,
	StoredTrack,
	Track,
	TrackPoint,
	TrackRow,
	TrackSegment,
	TrackStatus
} from './model';
export type { TrackBatch, TrackRequest } from './tracking';
export { segmentRollup } from './services/rollup';

/** Browser GPS behind one session. Only the returned actions can trigger a permission prompt. */
export interface LocationGateway {
	/** Return one position or the permission/availability error; no ongoing subscription. */
	locate(): Promise<Result<LatLng>>;
	/**
	 * Begin roughly 1 Hz fix delivery to the callback. High accuracy costs battery and is
	 * legitimate only while navigating or recording outside; startup failures return directly, later fix
	 * errors arrive through the callback with a reason mapped from the browser's error
	 * code, so classification never depends on the browser's wording or locale.
	 */
	start(onFix: (fix: FixResult) => void, options?: { highAccuracy?: boolean }): Result<void>;
	/** End this session's watch; no callback may run after stop returns. */
	stop(): void;
}

/** Enrich and validate fixes off the main thread; the real adapter owns the track worker. */
export interface TrackProcessor {
	/** Process one batch of fixes, retaining filter and pause state between batches. */
	process(request: TrackRequest): Promise<Result<TrackBatch>>;
	/**
	 * True once a transport failure has poisoned the processor; a poisoned processor never
	 * recovers within the session, so the recorder stops buffering instead of retrying.
	 */
	failed?(): boolean;
}

/** Persisted tracks, including legacy records that predate sport, startedAt or segments. */
export interface TrackRepository extends Reader<Track> {
	/** Insert or replace one track; the implementation batches IndexedDB writes. */
	save(track: Track): Promise<Result<void>>;
}

/**
 * A saved track's path without its per-fix measurements, for map overviews. `segments`
 * holds each GPS segment as stored, in the shared encoded-polyline format, so the reader
 * decodes nothing and the consumer decodes off the main thread. `fixes` is the stored
 * fix count, known without decoding.
 */
export type TrackLines = Readonly<{
	/** The unique name of the track. */
	id: string;
	sport: string;
	/** The number of positions. */
	fixes: number;
	/** The stretches, each as a short text. */
	segments: readonly string[];
}>;

/** Every saved track's lines, read in small pages so no single task holds the main thread. */
export interface TrackLinesReader {
	/** Read them all. */
	lines(): Promise<readonly TrackLines[]>;
}

/**
 * Every saved track's start time by track ID, read from the tracks' (startedAt, sport)
 * index keys, never from a row: nothing is decoded. Older rows without a start time or
 * sport are not indexed and so absent, and a zero start is no date; a caller that needs
 * one of those reads the track itself.
 */
export interface TrackStartReader {
	/** Read them all. */
	starts(): Promise<Result<ReadonlyMap<string, number>>>;
}

/** Persisted routes with their segment gaps preserved. */
export interface RouteRepository extends Reader<Route> {
	/** Insert or replace one route. */
	save(route: Route): Promise<Result<void>>;
	/** Forget one route; one that is already gone is no error. */
	remove(id: ID): Promise<Result<void>>;
}

/** One queued GPX text or Strava archive import, parsed off the main thread. */
export interface RouteImporter {
	/** Corrupt or ambiguous input is an honest error, never an empty path. */
	import(request: GpxImport): Promise<Result<RouteDraft>>;
}
/** One GPX import: the file text, or a ZIP archive holding one GPX. */
export type GpxImport = { xml: string } | { zip: Uint8Array };

/** Decode progress of one archive: manifest rows decoded or refused so far, of all rows. */
export type DecodeProgress = Readonly<{ done: number; total: number }>;

/**
 * Takes one batch of decoded entries, in manifest order, with the archive's row total.
 * The importer decodes further only while a batch is being taken, so the promise is the
 * backpressure: resolve it once the batch is stored. It must not reject.
 */
export type ImportBatchSink = (entries: readonly ImportEntry[], total: number) => Promise<void>;

/** One Strava bulk export or single activity file, decoded off the main thread. */
export interface StravaImporter {
	/**
	 * Decode every manifest row of one archive and hand the entries over in batches; at most
	 * a batch or two are in memory at once, however large the archive. Per-entry outcomes
	 * stay honest. `onProgress` hears the row total once known, then throttled updates and
	 * completion. Resolves after the last batch was taken; an error after some batches means
	 * those were already handed over.
	 */
	archive(
		zip: Blob,
		onBatch: ImportBatchSink,
		onProgress?: (progress: DecodeProgress) => void
	): Promise<Result<void>>;
	/** Decode one FIT/GPX activity file through the same path as archive entries. */
	file(name: string, bytes: Uint8Array): Promise<Result<ImportEntry>>;
}
