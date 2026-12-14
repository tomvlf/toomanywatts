// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Track, TrackPoint } from '$lib/contexts/outdoor/domain/ports';
import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
import type { AnalyzeRequest, TrackAnalysis } from '../../../domain/terrain/analyze';
import { spanLengthM } from '../../../domain/terrain/segments';
import {
	MAX_CLIMB_POLYLINE,
	MAX_SEGMENT_POINTS,
	MIN_SEGMENT_LENGTH,
	SEGMENT_COMPLETION_TOLERANCE,
	type StoredClimb,
	type StoredSegment
} from '../../../domain/terrain/rows';
import type { ClimbRepository, SegmentRepository } from '../../../domain/ports';
import type { Climb } from '../../../domain/terrain/climbs';
import {
	assignClimbGroups,
	climbCandidates,
	type ClimbGrouping
} from '../../../domain/terrain/climbGroups';

export type { ClimbGrouping };

/**
 * Off-thread terrain analysis of one track against every stored segment. The adapter
 * supplies the known segments itself, so it can keep them between tracks instead of
 * re-reading and re-sending the whole history per job; tests run the domain function.
 */
export type TerrainCompute = (
	request: Omit<AnalyzeRequest, 'known'>
) => Promise<Result<TrackAnalysis>>;

/** In-process grouping for tests and the in-memory composition; production uses the worker. */
export const groupClimbsInProcess: ClimbGrouping = async ({ fresh, stored }) => ({
	ok: true,
	value: [...assignClimbGroups(fresh, stored)]
});

/** Track points flattened exactly as the worker sees them: one null between segments. */
export function flattenTrack(track: Track): (TrackPoint | null)[] {
	const points: (TrackPoint | null)[] = [];
	track.segments.forEach((segment, index) => {
		if (index) points.push(null);
		points.push(...segment.points);
	});
	return points;
}

function climbPolyline(points: readonly (TrackPoint | null)[], climb: Climb) {
	const path = points.slice(climb.start, climb.end + 1).filter((point) => point != null);
	// Filter keeps TypeScript honest; spans never contain nulls between their bounds.
	return displayPath(path, MAX_CLIMB_POLYLINE);
}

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

/** Time over a span, or null when the span is not a completion of the segment it matched. */
function spanEffortMs(
	points: readonly (TrackPoint | null)[],
	span: { start: number; end: number },
	segmentLengthM: number
): number | null {
	const length = spanLengthM(points, span);
	if (length > segmentLengthM * SEGMENT_COMPLETION_TOLERANCE) return null;
	const from = points[span.start];
	const to = points[span.end];
	if (!from || !to) return null;
	const elapsed = to.at - from.at;
	return elapsed > 0 ? elapsed : null;
}

/**
 * Analyze one saved track's terrain and store the results: detected climbs replace the
 * track's previous rows, each grouped with the earlier climbs its path matches (the same
 * hill on other rides), spans that cover a previously seen segment add one ride to it
 * (once per track), and unmatched spans of at least `MIN_SEGMENT_LENGTH` register as new
 * segments. Times come from the track's own fixes; geometry is matched, not assumed.
 */
export function AnalyzeTrackTerrain(deps: {
	readTrack: (id: ID) => Promise<Track | undefined>;
	climbs: ClimbRepository;
	segments: SegmentRepository;
	compute: TerrainCompute;
	/** Defaults to in-process grouping; the app passes the terrain worker's. */
	group?: ClimbGrouping;
}) {
	const group = deps.group ?? groupClimbsInProcess;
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
			analysis = await deps.compute({ kind: 'analyze', points });
		} catch (error) {
			return err(`The terrain worker failed: ${String(error)}`);
		}
		if (!analysis.ok) return analysis;
		const { climbs, spans, matches } = analysis.value;
		try {
			const rows = climbs.map((climb) => storedClimb(trackId, climb, points));
			const others = (await deps.climbs.list()).filter((row) => row.trackId !== trackId);
			const grouped = rows.length
				? await group({
						// Only geometry crosses to the worker.
						fresh: rows.map(({ id, polyline }) => ({ id, polyline })),
						stored: climbCandidates(rows, others)
					})
				: { ok: true as const, value: [] };
			if (!grouped.ok) return grouped;
			const groups = new Map(grouped.value);
			const replaced = await deps.climbs.replaceForTrack(
				trackId,
				rows.map((row) => ({ ...row, groupId: groups.get(row.id) ?? row.id }))
			);
			if (!replaced.ok) return replaced;
			const matchedSpans = new Set<number>();
			for (const match of matches) {
				// Read per match, after the earlier matches of this track were stored.
				const segment: StoredSegment | undefined = await deps.segments.get(match.id);
				const span = spans[match.span];
				if (!segment || !span) continue;
				matchedSpans.add(match.span);
				// Re-analyzing the same track must not count its rides twice.
				if (segment.rides.some((ride) => ride.trackId === trackId)) continue;
				const saved = await deps.segments.save({
					...segment,
					rides: [
						...segment.rides,
						{
							trackId,
							startedAt: track.startedAt,
							elapsedMs: spanEffortMs(points, span, segment.lengthM)
						}
					]
				});
				if (!saved.ok) return saved;
			}
			for (const [index, span] of spans.entries()) {
				if (matchedSpans.has(index)) continue;
				const length = spanLengthM(points, span);
				if (length < MIN_SEGMENT_LENGTH) continue;
				const path = points
					.slice(span.start, span.end + 1)
					.filter((point) => point != null)
					.map(({ lat, lng }) => ({ lat, lng }));
				const saved = await deps.segments.save({
					id: crypto.randomUUID(),
					points: displayPath(path, MAX_SEGMENT_POINTS),
					lengthM: length,
					rides: [
						{ trackId, startedAt: track.startedAt, elapsedMs: spanEffortMs(points, span, length) }
					]
				});
				if (!saved.ok) return saved;
			}
		} catch (error) {
			return err(`Cannot store the terrain analysis: ${String(error)}`);
		}
		return ok(undefined);
	};
}
