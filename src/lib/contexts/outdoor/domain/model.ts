// SPDX-License-Identifier: Apache-2.0
/**
 * @file What a GPS recording and a planned route look like. A "fix" is one position from the phone. A
 * "segment" is a stretch without a pause or a gap.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { SwimDetails } from '$lib/shared-kernel/swim';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** A location at time `at` (ms); altitude, accuracy and speed can be unavailable independently. */
export type GeoFix = LatLng & {
	/** The moment, in Unix milliseconds. */
	at: number;
	/** Height in metres. */
	elevation: number | null;
	/** How far off the position may be, in metres. */
	accuracy: number | null;
	/** Speed in metres per second. */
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
	/** Whether the athlete was standing still. */
	paused: boolean;
	/** How steep: 0.05 is 5% uphill. */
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
	/** The unique name of the track. */
	id: ID;
	sport: SportId;
	/** The start, in Unix milliseconds. */
	startedAt: number;
	/** Whether it is still being recorded. */
	status: TrackStatus;
	/** The stretches, in order. */
	segments: readonly TrackSegment[];
}>;
/** One planned position; altitude and time stay null when the source recorded none. */
export type RoutePoint = Readonly<{
	lat: number;
	lng: number;
	/** Height in metres. */
	alt: number | null;
	/** The moment, in Unix milliseconds. */
	time: number | null;
}>;
/** An intended path is not evidence that any part of it was actually covered. */
export type Route = Readonly<{
	/** The unique name of the route. */
	id: ID;
	/** Its name on screen; null when it has none. */
	name: string | null;
	sport: SportId;
	/** The stretches, in order. */
	segments: readonly (readonly RoutePoint[])[];
}>;
/** An imported path before it is stored: nullable metadata, segment gaps preserved. */
export type RouteDraft = Readonly<{
	/** The name in the file. */
	name: string | null;
	/** The sport in the file. */
	sport: SportId | null;
	/** The stretches, in order. */
	segments: readonly (readonly RoutePoint[])[];
}>;
/** One sensor sample of an imported activity; missing measurements stay null. */
export type ImportedSample = Readonly<{
	/** The moment, in Unix milliseconds. */
	at: number;
	/** Watts. */
	power: number | null;
	/** Metres per second; a speed-less file keeps null. */
	speedMps: number | null;
	/** The imported files carry no measured grade; null means unknown, not level. */
	grade: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Turns of the pedals, or steps, per minute. */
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
	/** The start, in Unix milliseconds. */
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
	/** Swims only: the pool, its lengths and the totals of the file. */
	swim?: SwimDetails;
}>;
/** One decoded archive entry: a ready activity, or why it is skipped or failed. */
export type ImportEntry =
	/** The activity could be read. */
	| Readonly<{ ok: true; activity: ImportedActivity }>
	| Readonly<{
			/** It could not. */
			ok: false;
			/** Manifest facts skip an activity; a missing or undecodable file fails it. */
			kind: 'skipped' | 'failed';
			/** The file it was about. */
			filename: string | null;
			/** Why, in words for the import screen. */
			reason: string;
	  }>;
/** Track rows written before startedAt, status and segments existed; points may be plain coordinates. */
export type LegacyTrackRow = Readonly<{
	/** The unique name of the track. */
	id: ID;
	/** The sport; missing in very old rows. */
	sport?: SportId;
	/** The points; an empty place marks a gap. */
	points: readonly (TrackPoint | LatLng | null)[];
}>;
/** Route rows written before name and segments existed. */
export type LegacyRouteRow = Readonly<{ id: ID; sport?: SportId; path: readonly LatLng[] }>;
/** Compact track segment at rest: polyline coordinates plus measured sidecar arrays. */
export type EncodedSegment = Readonly<{
	/** The positions as a short text. */
	poly: string;
	/** The time of each point. */
	at: readonly number[];
	/** For each point: 1 when standing still, 0 when moving. */
	paused: readonly number[];
	/** Sidecar arrays are omitted from storage while they carry no measurement at all. */
	elevation?: readonly (number | null)[];
	/** Speed at each point. */
	speed?: readonly (number | null)[];
	/** How far off each position may be. */
	accuracy?: readonly (number | null)[];
	/** How steep it was at each point. */
	grade?: readonly (number | null)[];
	/** Indexes of the points that start a disconnected span. */
	split?: readonly number[];
}>;
/** Track rows stored polyline-encoded since the storage migration. */
export type TrackRow = Readonly<{
	/** The unique name of the track. */
	id: ID;
	sport: SportId;
	/** The start, in Unix milliseconds. */
	startedAt: number;
	status: TrackStatus;
	/** The stretches, in order. */
	segments: readonly EncodedSegment[];
}>;
/** Compact route segment at rest. */
export type EncodedRouteSegment = Readonly<{
	/** The positions as a short text. */
	poly: string;
	/** The height at each point. */
	alt?: readonly (number | null)[];
	/** The time of each point. */
	time?: readonly (number | null)[];
}>;
/** Route rows stored polyline-encoded since the storage migration. */
export type RouteRow = Readonly<{
	/** The unique name of the route. */
	id: ID;
	/** Its name on screen; null when it has none. */
	name: string | null;
	sport: SportId;
	/** The stretches, in order. */
	segments: readonly EncodedRouteSegment[];
}>;
/** Anything the outdoor stores may hold, from any app generation. */
export type StoredTrack = Track | TrackRow | LegacyTrackRow;
/** A stored route of any version of the app. */
export type StoredRoute = Route | RouteRow | LegacyRouteRow;
