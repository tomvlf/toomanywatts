// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the climbs in a ride by looking at its heights.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { climbStatistics, type ClimbCategory, type SteepestWindow } from './stats';

/**
 * A track fix with its own smoothed altitude; a missing altitude never becomes a climb.
 * `at` is the fix's time in Unix ms, when it has one.
 */
export type TerrainPoint = LatLng & { elevation?: number | null; at?: number };

/**
 * Detection thresholds. The defaults port gpx-climb-analyzer's pipeline with this app's
 * stricter climb floor: a climb rises at least 30 m over at least 300 m at 3% or more.
 */
export type ClimbOptions = Readonly<{
	/** Resample grid in metres. */
	step: number;
	/** Centered smoothing span in metres. */
	smoothM: number;
	/** A reversal must exceed this many metres of smoothed elevation to count. */
	tol: number;
	/** Minimum net rise in metres. */
	minGain: number;
	/** Minimum length in metres. */
	minLength: number;
	/** Minimum average grade in percent. */
	minGrade: number;
	/** Dips up to this share of the smaller neighbouring climb are merged away. */
	mergeRatio: number;
	/** Lead-in and run-out flatter than this percent on average are trimmed. */
	tailGrade: number;
	/** Elevation change ignored at a climb's ends while trimming. */
	trimM: number;
	/**
	 * Fixes without a position or altitude are skipped when the ride goes on within this
	 * many metres of the last measured one; a wider jump splits the profile.
	 */
	maxGapM: number;
	/**
	 * An altimeter drifts, or is corrected, while the recording stands still. After a stop
	 * of `resetStopMs` a step of `resetStepM` metres or more, steeper than `resetGrade`
	 * percent, is such a reset and splits the profile. Drift below that step is ordinary
	 * (11 m in a real climb), and the climb stays whole.
	 */
	resetStopMs: number;
	/** A jump in height of at least this many metres is a fault. */
	resetStepM: number;
	/** A jump steeper than this many percent is a fault. */
	resetGrade: number;
	/** Gain and length floors of a faint climb, as a share of `minGain` and `minLength`. */
	faintShare: number;
}>;

/** The climb detection settings used unless a caller overrides them; see ClimbOptions. */
export const CLIMB_DEFAULTS: Readonly<Required<ClimbOptions>> = Object.freeze({
	step: 10,
	smoothM: 60,
	tol: 10,
	minGain: 30,
	minLength: 300,
	minGrade: 3,
	mergeRatio: 0.2,
	tailGrade: 2,
	trimM: 2,
	maxGapM: 50,
	resetStopMs: 60_000,
	resetStepM: 15,
	resetGrade: 30,
	faintShare: 0.65
});

/** One grid sample per 10 m keeps a 50,000 km span inside the parsers' 5,000,000-point ceiling. */
export const MAX_PROFILE_SAMPLES = 5_000_000;

/** One detected climb, located both in the point stream and along the resampled profile. */
export type Climb = Readonly<{
	/** Inclusive start and end indexes in the original point stream, gaps included. */
	start: number;
	/** The last point of the climb. */
	end: number;
	/** Metres from the start of the uninterrupted span to the climb's ends. */
	startM: number;
	/** Metres from the start of the stretch to the top. */
	endM: number;
	/**
	 * Just under the gain or length floor. Altitude noise puts a hill near a floor above it
	 * on one ride and below it on the next, so a faint climb is kept as evidence: it is an
	 * ascent only of a hill that another ride measured in full (see climbGroups).
	 */
	faint: boolean;
}> &
	Readonly<{
		/** Its length, in metres. */
		lengthM: number;
		/** Cumulative metres up and down inside the climb; `net` is the rise between its ends. */
		gain: number;
		/** Metres down inside the climb. */
		loss: number;
		/** The difference in height between foot and top. */
		net: number;
		/** Percent, positive uphill. */
		avgGrade: number;
		/** The steepest 100 metres; null when the climb is shorter. */
		steepest100: SteepestWindow | null;
		/** The steepest 500 metres; null when the climb is shorter. */
		steepest500: SteepestWindow | null;
		/** The steepest 1,000 metres; null when the climb is shorter. */
		steepest1000: SteepestWindow | null;
		/** FIETS index: net rise squared over ten times the length in metres. */
		fiets: number;
		/** How heavy it is. */
		category: ClimbCategory;
	}>;

/**
 * Runs of points to read as one profile. Points without a position or altitude are never
 * filled in: a run goes on past them only when the next measured point lies within
 * `maxGapM` of the last one, as after a pause or a short dropout, and splits otherwise.
 * It also splits where the altimeter was reset during a stop, as nobody climbed that step.
 */
function elevationSpans(
	points: readonly (TerrainPoint | null)[],
	options: ClimbOptions
): { start: number; end: number }[] {
	/** True when the track must be cut here: a gap, or a jump in height after a stop. */
	const splits = (last: TerrainPoint, point: TerrainPoint, adjacent: boolean): boolean => {
		const stopMs = (point.at ?? NaN) - (last.at ?? NaN);
		const stepM = Math.abs((point.elevation ?? 0) - (last.elevation ?? 0));
		const maybeReset = stopMs >= options.resetStopMs && stepM >= options.resetStepM;
		if (adjacent && !maybeReset) return false;
		const metres = haversineMetres(last, point);
		if (!adjacent && metres > options.maxGapM) return true;
		return maybeReset && stepM > (options.resetGrade / 100) * metres;
	};
	const spans: { start: number; end: number }[] = [];
	let start = 0;
	let end = -1;
	points.forEach((point, i) => {
		if (!point || point.elevation == null) return;
		const last = end >= 0 ? points[end] : null;
		if (!last) start = i;
		else if (splits(last, point, i === end + 1)) {
			spans.push({ start, end });
			start = i;
		}
		end = i;
	});
	if (end >= 0) spans.push({ start, end });
	return spans;
}

/** Distance-ordered raw points of one span, keeping each survivor's original index. */
type RawProfile = { dist: number[]; ele: number[]; index: number[]; total: number };

/** Collects the distance and height of every usable point. */
function buildRawProfile(
	points: readonly (TerrainPoint | null)[],
	start: number,
	end: number
): RawProfile {
	const dist: number[] = [];
	const ele: number[] = [];
	const index: number[] = [];
	let last: TerrainPoint | undefined;
	let travelled = 0;
	for (let i = start; i <= end; i++) {
		const point = points[i];
		if (!point || point.elevation == null) continue;
		if (last) {
			const step = haversineMetres(last, point);
			// A fix that moved less than a centimetre repeats a place, it does not travel.
			if (step < 0.01) continue;
			travelled += step;
		}
		dist.push(travelled);
		ele.push(point.elevation);
		index.push(i);
		last = point;
	}
	return { dist, ele, index, total: travelled };
}

/** Interpolate the raw elevations onto the even grid; `ele[i]` sits at `dist[i] = i * step`. */
function resample(raw: RawProfile, step: number, count: number) {
	const dist = new Float64Array(count);
	const ele = new Float64Array(count);
	let j = 0;
	for (let i = 0; i < count; i++) {
		const target = Math.min(i * step, raw.total);
		while (j < raw.dist.length - 2 && raw.dist[j + 1] < target) j++;
		const from = raw.dist[j];
		const to = raw.dist[j + 1] ?? from;
		const span = to - from;
		const t = span > 0 ? Math.min(1, Math.max(0, (target - from) / span)) : 0;
		dist[i] = target;
		ele[i] = raw.ele[j] + ((raw.ele[j + 1] ?? raw.ele[j]) - raw.ele[j]) * t;
	}
	return { dist, ele };
}

/** Centered moving average over `smoothM` metres, via prefix sums; identity when it is 0 m. */
function smooth(ele: Float64Array, smoothM: number, step: number): Float64Array {
	const half = Math.max(0, Math.round(smoothM / step / 2));
	if (half === 0) return ele;
	const n = ele.length;
	const prefix = new Float64Array(n + 1);
	const out = new Float64Array(n);
	for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + ele[i];
	for (let i = 0; i < n; i++) {
		const from = Math.max(0, i - half);
		const to = Math.min(n - 1, i + half);
		out[i] = (prefix[to + 1] - prefix[from]) / (to - from + 1);
	}
	return out;
}

/**
 * Zig-zag turning points with hysteresis: a reversal must exceed `tol` metres of smoothed
 * elevation, so GPS ripple stays inside one leg. The returned indexes alternate low/high.
 */
function turningPoints(ele: ArrayLike<number>, tol: number): number[] {
	const n = ele.length;
	const found = [0];
	let min = 0;
	let max = 0;
	let dir = 0;
	let extreme = 0;
	for (let i = 1; i < n; i++) {
		if (dir === 0) {
			if (ele[i] > ele[max]) max = i;
			if (ele[i] < ele[min]) min = i;
			if (ele[max] - ele[min] >= tol) {
				if (min < max) {
					if (min !== 0) found.push(min);
					dir = 1;
					extreme = max;
				} else {
					if (max !== 0) found.push(max);
					dir = -1;
					extreme = min;
				}
			}
		} else if (dir === 1) {
			if (ele[i] >= ele[extreme]) extreme = i;
			else if (ele[extreme] - ele[i] >= tol) {
				found.push(extreme);
				dir = -1;
				extreme = i;
			}
		} else if (ele[i] <= ele[extreme]) {
			extreme = i;
		} else if (ele[i] - ele[extreme] >= tol) {
			found.push(extreme);
			dir = 1;
			extreme = i;
		}
	}
	if (dir !== 0 && found[found.length - 1] !== extreme) found.push(extreme);
	if (found[found.length - 1] !== n - 1) found.push(n - 1);
	// Keep the kept points strictly alternating between falling and rising legs.
	const clean = [found[0]];
	for (let k = 1; k < found.length; k++) {
		if (clean.length >= 2) {
			const prev = clean[clean.length - 1];
			const before = clean[clean.length - 2];
			const into = Math.sign(ele[prev] - ele[before]);
			const out = Math.sign(ele[found[k]] - ele[prev]);
			if (into === out || out === 0) {
				clean[clean.length - 1] = found[k];
				continue;
			}
		}
		clean.push(found[k]);
	}
	return clean;
}

/** A stretch that goes up, from one point to another. */
type Leg = { i0: number; i1: number };

/** Rising legs between consecutive turning points of the smoothed profile. */
function risingLegs(ele: ArrayLike<number>, turns: number[]): Leg[] {
	const legs: Leg[] = [];
	for (let k = 0; k < turns.length - 1; k++) {
		if (ele[turns[k + 1]] > ele[turns[k]]) legs.push({ i0: turns[k], i1: turns[k + 1] });
	}
	return legs;
}

/** Repeatedly merge neighbouring legs separated by a small, short dip. */
function mergeLegs(
	ele: ArrayLike<number>,
	legs: Leg[],
	step: number,
	options: ClimbOptions
): Leg[] {
	let merged = true;
	while (merged && legs.length > 1) {
		merged = false;
		const out: Leg[] = [legs[0]];
		for (let k = 1; k < legs.length; k++) {
			const a = out[out.length - 1];
			const b = legs[k];
			const gainA = ele[a.i1] - ele[a.i0];
			const gainB = ele[b.i1] - ele[b.i0];
			const dip = ele[a.i1] - ele[b.i0];
			const gapM = (b.i0 - a.i1) * step;
			const lenA = (a.i1 - a.i0) * step;
			const lenB = (b.i1 - b.i0) * step;
			const okDip = dip <= Math.max(options.tol, options.mergeRatio * Math.min(gainA, gainB));
			const okGap = gapM <= 0.5 * Math.min(lenA, lenB) + 300;
			if (ele[b.i1] > ele[a.i1] && ele[b.i0] > ele[a.i0] && okDip && okGap) {
				out[out.length - 1] = { i0: a.i0, i1: b.i1 };
				merged = true;
			} else out.push(b);
		}
		legs = out;
	}
	return legs;
}

/**
 * Trim a leg's flat ends: drop the first and last `trimM` metres of elevation change, then
 * keep only the stretch that actually climbs above `tailGrade` on average, judged on whole
 * tails so single noisy fixes cannot move a boundary.
 */
function trimLeg(ele: ArrayLike<number>, leg: Leg, options: ClimbOptions): Leg {
	const low = ele[leg.i0];
	const high = ele[leg.i1];
	let a = leg.i0;
	while (a < leg.i1 && ele[a + 1] <= low + options.trimM) a++;
	let b = leg.i1;
	while (b > a && ele[b - 1] >= high - options.trimM) b--;
	const slope = (options.tailGrade / 100) * options.step;
	let bestB = b;
	let bestBv = -Infinity;
	let bestA = a;
	let bestAv = Infinity;
	for (let i = a; i <= b; i++) {
		const v = ele[i] - slope * i;
		if (v > bestBv) {
			bestBv = v;
			bestB = i;
		}
		if (v < bestAv) {
			bestAv = v;
			bestA = i;
		}
	}
	if (bestB > bestA) {
		a = bestA;
		b = bestB;
	}
	return b > a ? { i0: a, i1: b } : leg;
}

/**
 * The climbs inside a leg that is too gentle as a whole: a real hill in a long false flat
 * is one rising leg with it. Take the stretch that gains most above `minGrade`, then look
 * on both sides of it, so every stretch returned averages more than that grade.
 */
function steepStretches(ele: ArrayLike<number>, leg: Leg, gain: number, options: ClimbOptions) {
	const slope = (options.minGrade / 100) * options.step;
	const found: Leg[] = [];
	const pending: Leg[] = [leg];
	for (let part = pending.pop(); part; part = pending.pop()) {
		let low = part.i0;
		let best: Leg | null = null;
		let bestGain = 0;
		for (let i = part.i0 + 1; i <= part.i1; i++) {
			const above = ele[i] - ele[low] - slope * (i - low);
			if (above <= 0) low = i;
			else if (above > bestGain) {
				bestGain = above;
				best = { i0: low, i1: i };
			}
		}
		if (!best) continue;
		if (ele[best.i1] - ele[best.i0] >= gain) found.push(best);
		pending.push({ i0: part.i0, i1: best.i0 }, { i0: best.i1, i1: part.i1 });
	}
	return found.sort((a, b) => a.i0 - b.i0);
}

/** First kept raw point at or past `target` metres along the span. */
function indexAtOrAfter(raw: RawProfile, target: number): number {
	let lo = 0;
	let hi = raw.dist.length - 1;
	let at = hi;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		if (raw.dist[mid] >= target) {
			at = mid;
			hi = mid - 1;
		} else lo = mid + 1;
	}
	return raw.index[at];
}

/** Last kept raw point at or before `target` metres along the span. */
function indexAtOrBefore(raw: RawProfile, target: number): number {
	let lo = 0;
	let hi = raw.dist.length - 1;
	let at = 0;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		if (raw.dist[mid] <= target) {
			at = mid;
			lo = mid + 1;
		} else hi = mid - 1;
	}
	return raw.index[at];
}

/**
 * Detect the climbs of one point stream. Wide gaps split the profile: nothing is
 * interpolated across them, and a stream without any altitude yields no climbs.
 * Climbs just under the gain or length floor come back marked `faint`.
 * A single uninterrupted span longer than `MAX_PROFILE_SAMPLES` grid samples fails rather
 * than being silently truncated.
 */
export function detectClimbs(
	points: readonly (TerrainPoint | null)[],
	overrides: Partial<ClimbOptions> = {}
): Result<Climb[]> {
	const options: Required<ClimbOptions> = { ...CLIMB_DEFAULTS, ...overrides };
	const faintGain = options.minGain * options.faintShare;
	const faintLength = options.minLength * options.faintShare;
	const climbs: Climb[] = [];
	for (const { start, end } of elevationSpans(points, options)) {
		const raw = buildRawProfile(points, start, end);
		if (raw.index.length < 2 || raw.total < faintLength) continue;
		const count = Math.max(2, Math.floor(raw.total / options.step) + 1);
		if (count > MAX_PROFILE_SAMPLES) return err('This track span is too long to analyze.');
		const { dist, ele } = resample(raw, options.step, count);
		const smoothed = smooth(ele, options.smoothM, options.step);
		/** The length, metres climbed and steepness of one rising part. */
		const measure = (leg: Leg) => climbStatistics(dist, smoothed, leg.i0, leg.i1, options.step);
		const legs = mergeLegs(
			smoothed,
			risingLegs(smoothed, turningPoints(smoothed, options.tol)),
			options.step,
			options
		).flatMap((leg) => {
			const trimmed = trimLeg(smoothed, leg, options);
			return measure(trimmed).avgGrade >= options.minGrade
				? [trimmed]
				: steepStretches(smoothed, leg, faintGain, options);
		});
		for (const leg of legs) {
			const stats = measure(leg);
			if (stats.net < faintGain || stats.lengthM < faintLength || stats.avgGrade < options.minGrade)
				continue;
			climbs.push({
				start: indexAtOrAfter(raw, dist[leg.i0]),
				end: indexAtOrBefore(raw, dist[leg.i1]),
				startM: dist[leg.i0],
				endM: dist[leg.i1],
				faint: stats.net < options.minGain || stats.lengthM < options.minLength,
				...stats
			});
		}
	}
	return ok(climbs);
}
