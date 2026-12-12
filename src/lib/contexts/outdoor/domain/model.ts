import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { SportId } from '$lib/shared-kernel/sports';

export type Fix = LatLng & {
	at: number;
	elevation: number | null;
	accuracy: number | null;
	speedMps: number | null;
};
export type TrackPoint = Fix & { paused: boolean; grade: number | null };
export type Track = Readonly<{
	id: string;
	sport?: SportId;
	points: readonly (LatLng | TrackPoint | null)[];
}>;
export type Route = Readonly<{ id: string; sport?: SportId; path: readonly LatLng[] }>;
