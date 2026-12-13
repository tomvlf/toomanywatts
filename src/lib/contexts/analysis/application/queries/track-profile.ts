// SPDX-License-Identifier: Apache-2.0
import { processData as downsample } from 'downsample-lttb';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { haversineMetres } from '../../domain/terrain/geo';
import type { StoredClimb } from '../../domain/terrain/rows';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';

/** Cap per contiguous run: enough to trace the terrain, bounded for low-power canvas. */
export const PROFILE_POINT_BUDGET = 600;

/** One contiguous stretch of measured altitude, from its first fix's metres onward. */
export type ProfileRun = Readonly<{ distM: readonly number[]; ele: readonly number[] }>;

/** One track's elevation profile with every climb located in global track metres. */
export type TrackProfile = Readonly<{
	/** Measured runs in track order; a fix without altitude starts no run and fills no gap. */
	runs: readonly ProfileRun[];
	/** Total ridden metres the profile covers. */
	totalM: number;
	/** The climb rows' spans, mapped onto the same global metre scale as the runs. */
	climbs: readonly (Readonly<{ id: string; startM: number; endM: number }> &
		Pick<StoredClimb, 'category' | 'gain' | 'avgGrade'>)[];
}>;

/**
 * Project one saved track into the profile the climbs page draws, and locate its stored
 * climbs on the same scale. A pause, GPS gap or teleport adds no distance: the profile
 * resumes where it left off instead of inventing a bridge, and a fix without altitude is
 * left out rather than zero-filled, so runs only contain measured terrain. Each run is
 * downsampled with Largest-Triangle-Three-Buckets for display; climb bounds stay exact
 * because they are resolved on the flattened stream before downsampling.
 */
export function readTrackProfile(track: Track, climbs: readonly StoredClimb[]): TrackProfile {
	const points = flattenTrack(track);
	// Metres from the track start per flattened fix, aligned with the stored climb indexes.
	const metresAt: (number | null)[] = [];
	const runs: { distM: number[]; ele: number[] }[] = [];
	let current: { distM: number[]; ele: number[] } | undefined;
	let travelled = 0;
	let last: (typeof points)[number] = null;
	const push = (metres: number, elevation: number) => {
		if (!current) {
			current = { distM: [], ele: [] };
			runs.push(current);
		}
		current.distM.push(metres);
		current.ele.push(elevation);
	};
	for (const point of points) {
		if (point && last) travelled += haversineMetres(last, point);
		metresAt.push(point ? travelled : null);
		if (point && point.elevation != null) push(travelled, point.elevation);
		else current = undefined;
		last = point;
	}
	const kept = runs.map((run) => {
		if (run.distM.length <= PROFILE_POINT_BUDGET) return run;
		const pairs = downsample(
			run.distM.map((d, index) => [d, run.ele[index]] as [number, number]),
			PROFILE_POINT_BUDGET
		);
		return { distM: pairs.map(([d]) => d), ele: pairs.map(([, e]) => e) };
	});
	return {
		runs: kept,
		totalM: travelled,
		climbs: climbs.map((climb) => {
			const startM = metresAt[climb.startIdx] ?? 0;
			return {
				id: climb.id,
				startM,
				endM: metresAt[climb.endIdx] ?? startM,
				category: climb.category,
				gain: climb.gain,
				avgGrade: climb.avgGrade
			};
		})
	};
}
