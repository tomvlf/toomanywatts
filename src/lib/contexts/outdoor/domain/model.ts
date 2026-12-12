// SPDX-License-Identifier: Apache-2.0
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { SportId } from '$lib/shared-kernel/sports';

/** A location at time `at` (ms); altitude and accuracy in metres can be unavailable independently. */
export type Fix = LatLng & {
	at: number;
	elevation: number | null;
	accuracy: number | null;
	speedMps: number | null;
};
/** Preserve the worker's pause decision and fractional rise/run alongside the original location. */
export type TrackPoint = Fix & { paused: boolean; grade: number | null };
/** Recorded path. Historical points may have coordinates only; null separates disconnected spans. */
export type Track = Readonly<{
	id: string;
	sport?: SportId;
	points: readonly (LatLng | TrackPoint | null)[];
}>;
/** An intended path is not evidence that any part of it was actually covered. */
export type Route = Readonly<{ id: string; sport?: SportId; path: readonly LatLng[] }>;
