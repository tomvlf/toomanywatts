// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { ClimbCategory, SteepestWindow } from './stats';

/** One detected climb of one saved track, as the climbs page and CSV export read it. */
export type StoredClimb = Readonly<{
	id: ID;
	trackId: ID;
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

/** One fastest completion of a segment, kept best first. */
export type SegmentEffort = Readonly<{
	trackId: ID;
	/** When the ride that set the effort started, in Unix ms. */
	startedAt: number;
	elapsedMs: number;
}>;

/** A recurring uninterrupted GPS span, recognized across rides by geometry. */
export type StoredSegment = Readonly<{
	id: ID;
	/** Capped representative path. */
	points: readonly LatLng[];
	lengthM: number;
	timesRidden: number;
	/** Best efforts for this segment's own length, fastest first. */
	bestEfforts: readonly SegmentEffort[];
}>;

/** Display and storage caps: bigger polylines are downsampled before storage. */
export const MAX_CLIMB_POLYLINE = 256;
export const MAX_SEGMENT_POINTS = 256;
/** History cap per segment: the fastest completions kept, best first. */
export const MAX_SEGMENT_EFFORTS = 3;
