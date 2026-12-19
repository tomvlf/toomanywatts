// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** A location at time `at` (ms); altitude, accuracy and speed can be unavailable independently. */
export type GeoFix = LatLng & {
	at: number;
	elevation: number | null;
	accuracy: number | null;
	speedMps: number | null;
};
/**
 * Why the browser gave no position, decided from its error code and never from its
 * localized message. A refusal will not resolve by waiting; the other two may.
 */
export type LocationFailureReason = 'refused' | 'unavailable' | 'timeout';
/** A failed fix: the browser's own words for the rider plus a reason the session can trust. */
export type LocationFailure = { ok: false; error: string; reason: LocationFailureReason };
/** One watch delivery: a Result<GeoFix> whose failures also carry their reason. */
export type FixResult = { ok: true; value: GeoFix } | LocationFailure;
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
/** An imported path before it is stored: nullable metadata, segment gaps preserved. */
export type RouteDraft = Readonly<{
	name: string | null;
	sport: SportId | null;
	segments: readonly (readonly RoutePoint[])[];
}>;
/** One sensor sample of an imported activity; missing measurements stay null. */
export type ImportedSample = Readonly<{
	at: number;
	power: number | null;
	/** Metres per second; a speed-less file keeps null. */
	speedMps: number | null;
	/** The imported files carry no measured grade; null means unknown, not level. */
	grade: number | null;
	hr: number | null;
	cadence: number | null;
}>;
/**
 * One decoded import activity, normalized off the main thread and ready to store.
 * The (startedAt, sport) pair is the duplicate identity of the stored activity.
 */
export type ImportedActivity = Readonly<{
	/** Archive file name, for honest progress and failure reporting. */
	filename: string;
	/** The athlete's title from the manifest, a GPX name or the source; absent if none. */
	name?: string;
	/** Mountain bike, gravel, indoor and the like, from the manifest, file or source. */
	kind?: ActivityKind;
	sport: SportId;
	startedAt: number;
	/** Last timestamp of the activity; the caller derives the duration without a scan. */
	endedAt: number;
	/** Sensor samples; empty when the file carried positions only. */
	samples: readonly ImportedSample[];
	/** GPS segments; empty when the file carried no positions. */
	segments: readonly TrackSegment[];
	/**
	 * Best 20-minute mean power over whole 1 Hz spans, like the stored power curve; null
	 * without such a span. Lets thresholds be estimated before the analysis runs.
	 */
	twentyMinuteWatts: number | null;
}>;
/** One decoded archive entry: a ready activity, or why it is skipped or failed. */
export type ImportEntry =
	| Readonly<{ ok: true; activity: ImportedActivity }>
	| Readonly<{
			ok: false;
			/** Manifest facts skip an activity; a missing or undecodable file fails it. */
			kind: 'skipped' | 'failed';
			filename: string | null;
			reason: string;
	  }>;
/** Track rows written before startedAt, status and segments existed; points may be plain coordinates. */
export type LegacyTrackRow = Readonly<{
	id: ID;
	sport?: SportId;
	points: readonly (TrackPoint | LatLng | null)[];
}>;
/** Route rows written before name and segments existed. */
export type LegacyRouteRow = Readonly<{ id: ID; sport?: SportId; path: readonly LatLng[] }>;
/** Compact track segment at rest: polyline coordinates plus measured sidecar arrays. */
export type EncodedSegment = Readonly<{
	poly: string;
	at: readonly number[];
	paused: readonly number[];
	/** Sidecar arrays are omitted from storage while they carry no measurement at all. */
	elevation?: readonly (number | null)[];
	speed?: readonly (number | null)[];
	accuracy?: readonly (number | null)[];
	grade?: readonly (number | null)[];
	/** Indexes of the points that start a disconnected span. */
	split?: readonly number[];
}>;
/** Track rows stored polyline-encoded since the storage migration. */
export type TrackRow = Readonly<{
	id: ID;
	sport: SportId;
	startedAt: number;
	status: TrackStatus;
	segments: readonly EncodedSegment[];
}>;
/** Compact route segment at rest. */
export type EncodedRouteSegment = Readonly<{
	poly: string;
	alt?: readonly (number | null)[];
	time?: readonly (number | null)[];
}>;
/** Route rows stored polyline-encoded since the storage migration. */
export type RouteRow = Readonly<{
	id: ID;
	name: string | null;
	sport: SportId;
	segments: readonly EncodedRouteSegment[];
}>;
/** Anything the outdoor stores may hold, from any app generation. */
export type StoredTrack = Track | TrackRow | LegacyTrackRow;
export type StoredRoute = Route | RouteRow | LegacyRouteRow;
