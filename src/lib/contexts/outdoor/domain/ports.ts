// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Reader, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { GeoFix, Route, Track, TrackPoint } from './model';
import type { TrackRequest } from './tracking';

export type {
	GeoFix,
	LegacyRouteRow,
	LegacyTrackRow,
	Route,
	RoutePoint,
	StoredRoute,
	StoredTrack,
	Track,
	TrackPoint,
	TrackSegment,
	TrackStatus
} from './model';
export type { TrackRequest } from './tracking';
/** Legacy row upgrades are part of the storage contract other contexts read through. */
export { normalizeRouteRow, normalizeTrackRow } from './services/normalize';

/** Browser GPS behind one session. Only the returned actions can trigger a permission prompt. */
export interface LocationGateway {
	/** Return one position or the permission/availability error; no ongoing subscription. */
	locate(): Promise<Result<LatLng>>;
	/**
	 * Begin roughly 1 Hz fix delivery to the callback. High accuracy costs battery and is
	 * legitimate only while navigating; startup failures return directly, later fix
	 * errors arrive through the callback.
	 */
	start(onFix: (fix: Result<GeoFix>) => void, options?: { highAccuracy?: boolean }): Result<void>;
	/** End this session's watch; no callback may run after stop returns. */
	stop(): void;
}

/** Enrich and validate fixes off the main thread; the real adapter owns the track worker. */
export interface TrackProcessor {
	/** Process one batch of fixes, retaining filter and pause state between batches. */
	process(request: TrackRequest): Promise<Result<TrackPoint[]>>;
}

/** Persisted tracks, including legacy records that predate sport, startedAt or segments. */
export interface TrackRepository extends Reader<Track> {
	/** Insert or replace one track; the implementation batches IndexedDB writes. */
	save(track: Track): Promise<Result<void>>;
}

/** Persisted routes with their segment gaps preserved. */
export interface RouteRepository extends Reader<Route> {
	/** Insert or replace one route. */
	save(route: Route): Promise<Result<void>>;
}

/**
 * Scripted gateway for tests and offline flows: a fixed locate outcome plus fixes pushed
 * by the test. Unscripted locate reports missing data instead of inventing a position.
 */
export function fakeLocationGateway(script: { locate?: Result<LatLng> } = {}): LocationGateway & {
	/** Deliver a fix or failure to the active watch, if any. */
	send(fix: Result<GeoFix>): void;
	/** Report whether a watch is active, mirroring the browser watch lifecycle. */
	running(): boolean;
} {
	let listener: ((fix: Result<GeoFix>) => void) | undefined;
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
