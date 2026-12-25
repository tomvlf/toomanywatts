// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { ClimbCategory, SteepestWindow } from './stats';

/** One detected climb of one saved track, as the climbs page and CSV export read it. */
export type StoredClimb = Readonly<{
	id: ID;
	trackId: ID;
	/**
	 * The same climb across rides: climbs whose paths match share it (see climbGroups).
	 * Absent on rows from before schema v21, which are rebuilt by re-analysis.
	 */
	groupId?: ID;
	/**
	 * Just under a detection floor on this ride: an ascent only when its group also holds a
	 * climb that is not faint (see `measuredClimbs`).
	 */
	faint?: true;
	/** Time from the climb's first to last fix, or null when the fixes carry no time. */
	elapsedMs?: number | null;
	/** Inclusive fix indexes in the saved track's flattened point stream. */
	startIdx: number;
	endIdx: number;
	/** Metres from the start of the climb's uninterrupted span to its ends. */
	startM: number;
	endM: number;
	lengthM: number;
	/** Net rise, cumulative metres up and down, and average grade in percent. */
	gain: number;
	loss: number;
	avgGrade: number;
	steepest100: SteepestWindow | null;
	steepest500: SteepestWindow | null;
	steepest1000: SteepestWindow | null;
	fiets: number;
	category: ClimbCategory;
	/** Capped path for the map and the profile brackets. */
	polyline: readonly LatLng[];
}>;

/** The group a stored climb belongs to; rows from before grouping stand alone. */
export const climbGroupId = (climb: StoredClimb): ID => climb.groupId ?? climb.id;

/**
 * The climbs to show and count. A faint climb counts once any ride measured its hill in
 * full; until then it is only kept as evidence, so no hill under the floors is listed.
 */
export function measuredClimbs(rows: readonly StoredClimb[]): StoredClimb[] {
	const hills = new Set(rows.filter((row) => !row.faint).map(climbGroupId));
	return rows.filter((row) => hills.has(climbGroupId(row)));
}

/** One ride's contribution to a segment, kept once per track. */
export type SegmentRide = Readonly<{
	trackId: ID;
	/** When the ride started, in Unix ms. */
	startedAt: number;
	/** Time over the ridden span, or null when the span was not a completion of the segment. */
	elapsedMs: number | null;
}>;

/** A recurring uninterrupted GPS span, recognized across rides by geometry. */
export type StoredSegment = Readonly<{
	id: ID;
	/** Capped representative path. */
	points: readonly LatLng[];
	lengthM: number;
	/** One entry per ride that covered this segment, including the registering ride. */
	rides: readonly SegmentRide[];
}>;

/** Display and storage caps: bigger polylines are downsampled before storage. */
export const MAX_CLIMB_POLYLINE = 256;
export const MAX_SEGMENT_POINTS = 256;
/** Fastest completions a segment summary reports, best first. */
export const MAX_SEGMENT_EFFORTS = 3;
/** Shorter spans are not segments: they cannot be told apart at GPS accuracy. */
export const MIN_SEGMENT_LENGTH = 300;
/** A ridden span longer than this share of the segment is not a timed completion. */
export const SEGMENT_COMPLETION_TOLERANCE = 1.25;
