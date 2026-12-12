// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** A location at time `at` (ms); altitude, accuracy and speed can be unavailable independently. */
export type GeoFix = LatLng & {
	at: number;
	elevation: number | null;
	accuracy: number | null;
	speedMps: number | null;
};
/** Preserve the worker's pause decision and fractional rise/run alongside the smoothed altitude. */
export type TrackPoint = GeoFix & {
	paused: boolean;
	grade: number | null;
	/** True on the first point after a teleport: the previous point is not connected to it. */
	split?: boolean;
};
/** Points recorded without an interruption; a pause, GPS gap or teleport starts a new segment. */
export type TrackSegment = Readonly<{ points: readonly TrackPoint[] }>;
/** recording accepts fixes, paused holds the position, saved is immutable history. */
export type TrackStatus = 'recording' | 'paused' | 'saved';
/** Recorded path. Reads normalize legacy records that predate sport, startedAt or segments. */
export type Track = Readonly<{
	id: ID;
	sport: SportId;
	startedAt: number;
	status: TrackStatus;
	segments: readonly TrackSegment[];
}>;
/** One planned position; altitude and time stay null when the source recorded none. */
export type RoutePoint = Readonly<{
	lat: number;
	lng: number;
	alt: number | null;
	time: number | null;
}>;
/** An intended path is not evidence that any part of it was actually covered. */
export type Route = Readonly<{
	id: ID;
	name: string | null;
	sport: SportId;
	segments: readonly (readonly RoutePoint[])[];
}>;
/** Track rows written before startedAt, status and segments existed; points may be plain coordinates. */
export type LegacyTrackRow = Readonly<{
	id: ID;
	sport?: SportId;
	points: readonly (TrackPoint | LatLng | null)[];
}>;
/** Route rows written before name and segments existed. */
export type LegacyRouteRow = Readonly<{ id: ID; sport?: SportId; path: readonly LatLng[] }>;
/** Anything the outdoor stores may hold, from any app generation. */
export type StoredTrack = Track | LegacyTrackRow;
export type StoredRoute = Route | LegacyRouteRow;
