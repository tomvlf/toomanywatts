// SPDX-License-Identifier: Apache-2.0
import type { Reader, Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { Track, Route, Fix } from './model';
export type { Track, Route, Fix, TrackPoint } from './model';
export interface LocationStream {
	/** Return either a startup error or a stop callback. Later fix errors arrive through receive. */
	watch(receive: (fix: Result<Fix>) => void): Result<() => void>;
}
/** Drive the live tracking contract without requesting browser geolocation in tests. */
export function scriptedLocations(): LocationStream & { send(fix: Result<Fix>): void } {
	const listeners = new Set<(fix: Result<Fix>) => void>();
	return {
		/** Give each subscriber the same independent teardown as a real watch. */
		watch(receive) {
			listeners.add(receive);
			return { ok: true, value: () => listeners.delete(receive) };
		},
		/** Replay a position or failure only to currently active sessions. */
		send(fix) {
			for (const listener of listeners) listener(fix);
		}
	};
}
export type TrackRepository = Reader<Track>;
export type RouteRepository = Reader<Route>;
export interface LocationGateway {
	/** Return one position or the permission/availability error; no ongoing subscription. */
	locate(): Promise<Result<LatLng>>;
}
/** Isolate the single-position Routes flow from tracking and browser permissions. */
export const fixedLocation = (result: Result<LatLng>): LocationGateway => ({
	/** Replay the injected outcome even when it represents denied access. */
	async locate() {
		return result;
	}
});
