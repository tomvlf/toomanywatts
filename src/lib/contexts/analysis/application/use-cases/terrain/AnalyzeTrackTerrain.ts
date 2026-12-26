// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the climbs on one GPS track and saves them.
 */

import { err, type ID, type Result } from '$lib/shared-kernel/types';
import { append } from '$lib/shared-kernel/arrays';
import type { Track, TrackPoint } from '$lib/contexts/outdoor/domain/ports';
import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
import type { AnalyzeRequest, TrackAnalysis } from '../../../domain/terrain/analyze';
import { MAX_CLIMB_POLYLINE, type StoredClimb } from '../../../domain/terrain/rows';
import type { ClimbRepository } from '../../../domain/ports';
import type { Climb } from '../../../domain/terrain/climbs';
import type { ClimbGroupRef } from '../../../domain/terrain/climbGroups';

/**
 * Off-thread terrain analysis of one track against every stored climb. The adapter
 * supplies the known climbs itself, so it can keep them between tracks instead of
 * re-reading and re-sending the whole history per job; tests run the domain function.
 */
export type TerrainCompute = (request: AnalyzeRequest) => Promise<Result<TrackAnalysis>>;

/** Track points flattened exactly as the worker sees them: one null between segments. */
export function flattenTrack(track: Track): (TrackPoint | null)[] {
	const points: (TrackPoint | null)[] = [];
	track.segments.forEach((segment, index) => {
		if (index) points.push(null);
		append(points, segment.points);
	});
	return points;
}

/** The line of a climb for the map, with few enough points to draw quickly. */
function climbPolyline(points: readonly (TrackPoint | null)[], climb: Climb) {
	const path = points.slice(climb.start, climb.end + 1).filter((point) => point != null);
	// Filter keeps TypeScript honest; spans never contain nulls between their bounds.
	return displayPath(path, MAX_CLIMB_POLYLINE);
}

/** A found climb in the form it is saved in. */
function storedClimb(
	trackId: ID,
	climb: Climb,
	points: readonly (TrackPoint | null)[]
): StoredClimb {
	const from = points[climb.start];
	const to = points[climb.end];
	const elapsed = from && to ? to.at - from.at : 0;
	return {
		id: `${trackId}:${climb.start}-${climb.end}`,
		trackId,
		...(climb.faint ? { faint: true as const } : {}),
		elapsedMs: elapsed > 0 ? elapsed : null,
		startIdx: climb.start,
		endIdx: climb.end,
		startM: climb.startM,
		endM: climb.endM,
		lengthM: climb.lengthM,
		gain: climb.gain,
		loss: climb.loss,
		avgGrade: climb.avgGrade,
		steepest100: climb.steepest100,
		steepest500: climb.steepest500,
		steepest1000: climb.steepest1000,
		fiets: climb.fiets,
		category: climb.category,
		polyline: climbPolyline(points, climb)
	};
}

/**
 * Resolve the worker's groups (grouping runs there, against the climbs it holds): a
 * matched stored group, a repeat of an earlier climb of this ride, or the climb's own ID.
 */
function withGroups(rows: readonly StoredClimb[], groups: readonly ClimbGroupRef[]): StoredClimb[] {
	const resolved: StoredClimb[] = [];
	rows.forEach((row, index) => {
		const ref = groups[index];
		const groupId =
			ref && 'group' in ref
				? ref.group
				: ref && 'sameAs' in ref
					? (resolved[ref.sameAs]?.groupId ?? row.id)
					: row.id;
		resolved.push({ ...row, groupId });
	});
	return resolved;
}

/**
 * Analyze one saved track's terrain and store the results: detected climbs replace the
 * track's previous rows, each grouped with the earlier climbs its path matches (the same
 * hill on other rides). Times come from the track's own fixes; geometry is matched, not
 * assumed.
 */
export function AnalyzeTrackTerrain(deps: {
	/** Reads one GPS track. */
	readTrack: (id: ID) => Promise<Track | undefined>;
	/** Where the climbs are kept. */
	climbs: ClimbRepository;
	/** Does the calculations. */
	compute: TerrainCompute;
}) {
	return async (trackId: ID): Promise<Result<void>> => {
		let track: Track | undefined;
		try {
			track = await deps.readTrack(trackId);
			if (!track) return err('No saved track with this ID.');
		} catch (error) {
			return err(`Cannot read the saved track: ${String(error)}`);
		}
		const points = flattenTrack(track);
		let analysis: Result<TrackAnalysis>;
		try {
			analysis = await deps.compute({ kind: 'analyze', points, trackId });
		} catch (error) {
			return err(`The terrain worker failed: ${String(error)}`);
		}
		if (!analysis.ok) return analysis;
		const { climbs, climbGroups, climbGroupMerges } = analysis.value;
		try {
			const rows = climbs.map((climb) => storedClimb(trackId, climb, points));
			return await deps.climbs.replaceForTrack(
				trackId,
				withGroups(rows, climbGroups),
				climbGroupMerges
			);
		} catch (error) {
			return err(`Cannot store the terrain analysis: ${String(error)}`);
		}
	};
}
