import type { Reader, Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { Track, Route } from './model';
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
