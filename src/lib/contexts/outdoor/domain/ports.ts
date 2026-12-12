import type { Reader, Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { Track, Route, Fix } from './model';
export type { Track, Route, Fix, TrackPoint } from './model';
export interface LocationStream {
	watch(receive: (fix: Result<Fix>) => void): Result<() => void>;
}
export function scriptedLocations(): LocationStream & { send(fix: Result<Fix>): void } {
	const listeners = new Set<(fix: Result<Fix>) => void>();
	return {
		watch(receive) {
			listeners.add(receive);
			return { ok: true, value: () => listeners.delete(receive) };
		},
		send(fix) {
			for (const listener of listeners) listener(fix);
		}
	};
}
export type TrackRepository = Reader<Track>;
export type RouteRepository = Reader<Route>;
export interface LocationGateway {
	locate(): Promise<Result<LatLng>>;
}
export const fixedLocation = (result: Result<LatLng>): LocationGateway => ({
	async locate() {
		return result;
	}
});
