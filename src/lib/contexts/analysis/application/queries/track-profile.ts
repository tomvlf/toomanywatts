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

/** One fixed-length stretch of a climb and its average grade; null where altitude is missing. */
export type GradeBand = Readonly<{ startM: number; endM: number; grade: number | null }>;

/** The climb alone for its detail page: metres count from the climb's foot (lead-in is negative). */
export type ClimbBandProfile = Readonly<{
	runs: readonly ProfileRun[];
	fromM: number;
	toM: number;
	lengthM: number;
	bands: readonly GradeBand[];
}>;

/** Cap per run on the climb profile: a climb is a short stretch of the ride. */
export const CLIMB_PROFILE_POINT_BUDGET = 300;

/** Band length the way col sites draw climbs: 250 m under 2 km, 500 m up to 8 km, 1 km above. */
export const bandLengthFor = (lengthM: number) =>
	lengthM < 2000 ? 250 : lengthM <= 8000 ? 500 : 1000;

/** A last stretch shorter than this share of a band joins the band before it. */
const SHORT_TAIL = 0.4;

/**
 * Project one stored climb into the coarse profile its detail page draws: the climb with
 * 10% lead-in and run-out, and fixed-length grade bands measured on full-resolution
 * altitude (before downsampling), so short noisy stretches cannot flicker between colours.
 * Null when the climb has no measured altitude to draw.
 */
export function readClimbBandProfile(track: Track, climb: StoredClimb): ClimbBandProfile | null {
	const points = flattenTrack(track);
	const metresAt: (number | null)[] = [];
	const runs: { distM: number[]; ele: number[] }[] = [];
	let current: { distM: number[]; ele: number[] } | undefined;
	let travelled = 0;
	let last: (typeof points)[number] = null;
	for (const point of points) {
		if (point && last) travelled += haversineMetres(last, point);
		metresAt.push(point ? travelled : null);
		if (point && point.elevation != null) {
			if (!current) runs.push((current = { distM: [], ele: [] }));
			current.distM.push(travelled);
			current.ele.push(point.elevation);
		} else current = undefined;
		last = point;
	}
	const foot = metresAt[climb.startIdx];
	const top = metresAt[climb.endIdx];
	if (foot == null || top == null || top <= foot) return null;
	const lengthM = top - foot;
	const from = Math.max(0, foot - lengthM * 0.1);
	const to = Math.min(travelled, top + lengthM * 0.1);
	const shown = runs
		.map((run) => {
			const distM: number[] = [];
			const ele: number[] = [];
			for (let i = 0; i < run.distM.length; i++)
				if (run.distM[i] >= from && run.distM[i] <= to) {
					distM.push(run.distM[i] - foot);
					ele.push(run.ele[i]);
				}
			return { distM, ele };
		})
		.filter((run) => run.distM.length > 1)
		.map((run) => {
			if (run.distM.length <= CLIMB_PROFILE_POINT_BUDGET) return run;
			const pairs = downsample(
				run.distM.map((d, index) => [d, run.ele[index]] as [number, number]),
				CLIMB_PROFILE_POINT_BUDGET
			);
			return { distM: pairs.map(([d]) => d), ele: pairs.map(([, e]) => e) };
		});
	if (!shown.length) return null;
	/** Measured altitude at a track metre, interpolated inside one run; null across a gap. */
	const elevationAt = (metres: number): number | null => {
		const run = runs.find((r) => r.distM[0] <= metres && metres <= r.distM[r.distM.length - 1]);
		if (!run) return null;
		let low = 0;
		let high = run.distM.length - 1;
		while (high - low > 1) {
			const mid = (low + high) >> 1;
			if (run.distM[mid] <= metres) low = mid;
			else high = mid;
		}
		const span = run.distM[high] - run.distM[low];
		if (span <= 0) return run.ele[low];
		const t = (metres - run.distM[low]) / span;
		return run.ele[low] + t * (run.ele[high] - run.ele[low]);
	};
	const step = bandLengthFor(lengthM);
	const bands: GradeBand[] = [];
	for (let start = 0; start < lengthM;) {
		let end = Math.min(start + step, lengthM);
		if (end < lengthM && lengthM - end < step * SHORT_TAIL) end = lengthM;
		const low = elevationAt(foot + start);
		const high = elevationAt(foot + end);
		bands.push({
			startM: start,
			endM: end,
			grade:
				low == null || high == null ? null : Math.round(((high - low) / (end - start)) * 1000) / 10
		});
		start = end;
	}
	return { runs: shown, fromM: from - foot, toM: to - foot, lengthM, bands };
}
