// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins that keep everything in memory, for tests only.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { FixResult, ImportEntry, Route, Track } from './model';
import { tracker } from './tracking';
import { segmentRollup } from './services/rollup';
import type {
	LocationGateway,
	RouteRepository,
	StravaImporter,
	TrackLines,
	TrackLinesReader,
	TrackProcessor,
	TrackRepository,
	TrackStartReader
} from './ports';

/** In-memory track lines for tests and offline flows. */
export function memoryTrackLines(rows: readonly TrackLines[] = []): TrackLinesReader {
	return { lines: async () => [...rows] };
}

/** In-memory start times of the given tracks, dated ones only, as the index holds them. */
export function memoryTrackStarts(tracks: readonly Track[] = []): TrackStartReader {
	return {
		starts: async () =>
			ok(new Map(tracks.filter((track) => track.startedAt > 0).map((t) => [t.id, t.startedAt])))
	};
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
		/** What an archive answers. */
		archive?: Result<readonly ImportEntry[]>;
		/** What a single file answers. */
		file?: Result<ImportEntry>;
		/** How many entries go together. */
		batchSize?: number;
		/** Fail after this many batches, with this message. */
		failAfter?: { batches: number; error: string };
	} = {}
): StravaImporter {
	return {
		archive: async (_zip, onBatch, onProgress) => {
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
		/** All tracks. */
		async list() {
			return [...tracks];
		},
		/** One track. */
		async get(id) {
			return tracks.find((track) => track.id === id);
		},
		/** Stores a track. */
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
		/** All routes. */
		async list() {
			return [...routes];
		},
		/** One route. */
		async get(id) {
			return routes.find((route) => route.id === id);
		},
		/** Stores a route. */
		async save(route) {
			routes = [...routes.filter((item) => item.id !== route.id), route];
			return ok(undefined);
		},
		/** Forgets a route. */
		async remove(id) {
			routes = routes.filter((item) => item.id !== id);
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
		/** The place the test prepared, or an error. */
		async locate() {
			return script.locate ?? err('No scripted position.');
		},
		/** Starts passing on places. */
		start(onFix) {
			if (listener) return err('Location is already running.');
			listener = onFix;
			return ok(undefined);
		},
		/** Stops passing on places. */
		stop() {
			listener = undefined;
		},
		/** Pretends that the GPS found this place. */
		send(fix) {
			listener?.(fix);
		},
		/** True while places are passed on. */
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
	let segment = segmentRollup();
	return {
		/** Works the points out right here, instead of in a background worker. */
		async process(request) {
			const result = processBatch(request);
			if (!result.ok) return result;
			for (const point of result.value) {
				if (point.split) segment = segmentRollup();
				segment.add(point);
			}
			return ok({ points: result.value, rollup: segment.value() });
		}
	};
}
