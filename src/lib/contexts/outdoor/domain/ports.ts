// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Reader, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { FixResult, ImportEntry, Route, RouteDraft, Track } from './model';
import { tracker } from './tracking';
import { haversineMetres } from './services/distance';
import type { SegmentRollup } from './services/rollup';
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

/** Browser GPS behind one session. Only the returned actions can trigger a permission prompt. */
export interface LocationGateway {
	/** Return one position or the permission/availability error; no ongoing subscription. */
	locate(): Promise<Result<LatLng>>;
	/**
	 * Begin roughly 1 Hz fix delivery to the callback. High accuracy costs battery and is
	 * legitimate only while navigating; startup failures return directly, later fix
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
	id: string;
	sport: string;
	fixes: number;
	segments: readonly string[];
}>;

/** Every saved track's lines, read in small pages so no single task holds the main thread. */
export interface TrackLinesReader {
	lines(): Promise<readonly TrackLines[]>;
}

/** In-memory track lines for tests and offline flows. */
export function memoryTrackLines(rows: readonly TrackLines[] = []): TrackLinesReader {
	return { lines: async () => [...rows] };
}

/**
 * Every saved track's start time by track ID, read from the tracks' (startedAt, sport)
 * index keys, never from a row: nothing is decoded. Older rows without a start time or
 * sport are not indexed and so absent, and a zero start is no date; a caller that needs
 * one of those reads the track itself.
 */
export interface TrackStartReader {
	starts(): Promise<Result<ReadonlyMap<string, number>>>;
}

/** In-memory start times of the given tracks, dated ones only, as the index holds them. */
export function memoryTrackStarts(tracks: readonly Track[] = []): TrackStartReader {
	return {
		starts: async () =>
			ok(new Map(tracks.filter((track) => track.startedAt > 0).map((t) => [t.id, t.startedAt])))
	};
}

/**
 * What the saved tracks hold, for empty states: `none` without a saved track, `measured`
 * when one carries any altitude reading, else `unmeasured`.
 */
export type TrackCensus = 'none' | 'measured' | 'unmeasured';

/**
 * Takes the saved tracks' census in small pages, decoding no point, and stops at the first
 * saved track with a measured altitude.
 */
export interface TrackCensusReader {
	census(): Promise<Result<TrackCensus>>;
}

/** The census of the given tracks, in memory for tests and offline flows. */
export function memoryTrackCensus(tracks: readonly Track[] = []): TrackCensusReader {
	return {
		census: async () => {
			const saved = tracks.filter((track) => track.status === 'saved');
			if (!saved.length) return ok('none');
			const measured = saved.some((track) =>
				track.segments.some((segment) => segment.points.some((point) => point.elevation != null))
			);
			return ok(measured ? 'measured' : 'unmeasured');
		}
	};
}

/** Persisted routes with their segment gaps preserved. */
export interface RouteRepository extends Reader<Route> {
	/** Insert or replace one route. */
	save(route: Route): Promise<Result<void>>;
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
	 * those were already handed over. The importer takes ownership of `bytes`: they may be
	 * transferred to the decoder and unusable afterwards.
	 */
	archive(
		bytes: Uint8Array,
		onBatch: ImportBatchSink,
		onProgress?: (progress: DecodeProgress) => void
	): Promise<Result<void>>;
	/** Decode one FIT/GPX activity file through the same path as archive entries. */
	file(name: string, bytes: Uint8Array): Promise<Result<ImportEntry>>;
}

/**
 * Scripted importer for tests and offline flows: fixed archive and file outcomes.
 * A scripted archive reports progress for each of its entries and hands them over in
 * batches of `batchSize` (all at once by default), waiting for each like the codec worker.
 * A scripted `failAfter` fails the archive after that many batches were handed over.
 * Unscripted calls report missing input instead of inventing an activity.
 */
export function fakeStravaImporter(
	script: {
		archive?: Result<readonly ImportEntry[]>;
		file?: Result<ImportEntry>;
		batchSize?: number;
		failAfter?: { batches: number; error: string };
	} = {}
): StravaImporter {
	return {
		archive: async (_bytes, onBatch, onProgress) => {
			if (!script.archive) return err('No scripted archive.');
			if (!script.archive.ok) return script.archive;
			const entries = script.archive.value;
			const total = entries.length;
			const size = Math.max(1, script.batchSize ?? total);
			onProgress?.({ done: 0, total });
			for (let from = 0, batches = 0; from < total; from += size, batches++) {
				if (script.failAfter && batches >= script.failAfter.batches)
					return err(script.failAfter.error);
				const batch = entries.slice(from, from + size);
				for (let done = from + 1; done <= from + batch.length; done++)
					onProgress?.({ done, total });
				await onBatch(batch, total);
			}
			return ok(undefined);
		},
		file: async () => script.file ?? err('No scripted file.')
	};
}

/** In-memory track storage for tests and offline flows. */
export function memoryTrackRepository(initial: readonly Track[] = []): TrackRepository {
	let tracks = [...initial];
	return {
		async list() {
			return [...tracks];
		},
		async get(id) {
			return tracks.find((track) => track.id === id);
		},
		async save(track) {
			tracks = [...tracks.filter((item) => item.id !== track.id), track];
			return ok(undefined);
		}
	};
}

/** In-memory route storage for tests and offline flows. */
export function memoryRouteRepository(initial: readonly Route[] = []): RouteRepository {
	let routes = [...initial];
	return {
		async list() {
			return [...routes];
		},
		async get(id) {
			return routes.find((route) => route.id === id);
		},
		async save(route) {
			routes = [...routes.filter((item) => item.id !== route.id), route];
			return ok(undefined);
		}
	};
}

/**
 * Scripted gateway for tests and offline flows: a fixed locate outcome plus fixes pushed
 * by the test. Unscripted locate reports missing data instead of inventing a position.
 */
export function fakeLocationGateway(script: { locate?: Result<LatLng> } = {}): LocationGateway & {
	/** Deliver a fix or typed failure to the active watch, if any. */
	send(fix: FixResult): void;
	/** Report whether a watch is active, mirroring the browser watch lifecycle. */
	running(): boolean;
} {
	let listener: ((fix: FixResult) => void) | undefined;
	return {
		async locate() {
			return script.locate ?? err('No scripted position.');
		},
		start(onFix) {
			if (listener) return err('Location is already running.');
			listener = onFix;
			return ok(undefined);
		},
		stop() {
			listener = undefined;
		},
		send(fix) {
			listener?.(fix);
		},
		running() {
			return listener !== undefined;
		}
	};
}

/**
 * In-memory fix processor for tests: same batch contract as the worker adapter, with the
 * tracker and the segment rollup running on the caller's thread instead of a worker.
 */
export function fakeTrackProcessor(): TrackProcessor {
	const processBatch = tracker();
	let last: TrackBatch['points'][number] | undefined;
	let rollup: SegmentRollup = { distance: 0, elevationGain: 0, movingTime: 0 };
	return {
		async process(request) {
			const result = processBatch(request);
			if (!result.ok) return result;
			for (const point of result.value) {
				if (point.split || !last) rollup = { distance: 0, elevationGain: 0, movingTime: 0 };
				else if (!point.paused) {
					rollup = {
						distance: rollup.distance + haversineMetres(last, point),
						elevationGain:
							rollup.elevationGain +
							(last.elevation !== null && point.elevation !== null
								? Math.max(0, point.elevation - last.elevation)
								: 0),
						movingTime: rollup.movingTime + (point.at <= last.at ? 0 : point.at - last.at)
					};
				}
				last = point;
			}
			return ok({ points: result.value, rollup });
		}
	};
}
