// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { haversineMetres } from './geo';
import { climbStatistics, type ClimbCategory, type SteepestWindow } from './stats';

/** A track fix with its own smoothed altitude; a missing altitude never becomes a climb. */
export type TerrainPoint = LatLng & { elevation?: number | null };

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
	trimM: 2
});

/** One grid sample per 10 m keeps a 50,000 km span inside the parsers' 5,000,000-point ceiling. */
export const MAX_PROFILE_SAMPLES = 5_000_000;

/** One detected climb, located both in the point stream and along the resampled profile. */
export type Climb = Readonly<{
	/** Inclusive start and end indexes in the original point stream, gaps included. */
	start: number;
	end: number;
	/** Metres from the start of the uninterrupted span to the climb's ends. */
	startM: number;
	endM: number;
}> &
	Readonly<{
		lengthM: number;
		/** Cumulative metres up and down inside the climb; `net` is the rise between its ends. */
		gain: number;
		loss: number;
		net: number;
		/** Percent, positive uphill. */
		avgGrade: number;
		steepest100: SteepestWindow | null;
		steepest500: SteepestWindow | null;
		steepest1000: SteepestWindow | null;
		/** FIETS index: net rise squared over ten times the length in metres. */
		fiets: number;
		category: ClimbCategory;
	}>;

/** Runs of consecutive points that all carry altitude; a missing reading splits the run. */
function elevationSpans(
	points: readonly (TerrainPoint | null)[]
): { start: number; end: number }[] {
	const spans: { start: number; end: number }[] = [];
	let start = 0;
	let length = 0;
	points.forEach((point, i) => {
		if (point && point.elevation != null) {
			if (length === 0) start = i;
			length++;
		} else if (length > 0) {
			spans.push({ start, end: i - 1 });
			length = 0;
		}
	});
	if (length > 0) spans.push({ start, end: points.length - 1 });
	return spans;
}

/** Distance-ordered raw points of one span, keeping each survivor's original index. */
type RawProfile = { dist: number[]; ele: number[]; index: number[]; total: number };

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
 * Detect the climbs of one point stream. Gaps and missing altitudes split the profile:
 * nothing is interpolated across them, and a stream without any altitude yields no climbs.
 * A single uninterrupted span longer than `MAX_PROFILE_SAMPLES` grid samples fails rather
 * than being silently truncated.
 */
export function detectClimbs(
	points: readonly (TerrainPoint | null)[],
	overrides: Partial<ClimbOptions> = {}
): Result<Climb[]> {
	const options: Required<ClimbOptions> = { ...CLIMB_DEFAULTS, ...overrides };
	const climbs: Climb[] = [];
	for (const { start, end } of elevationSpans(points)) {
		const raw = buildRawProfile(points, start, end);
		if (raw.index.length < 2 || raw.total < options.minLength) continue;
		const count = Math.max(2, Math.floor(raw.total / options.step) + 1);
		if (count > MAX_PROFILE_SAMPLES) return err('This track span is too long to analyze.');
		const { dist, ele } = resample(raw, options.step, count);
		const smoothed = smooth(ele, options.smoothM, options.step);
		const legs = mergeLegs(
			smoothed,
			risingLegs(smoothed, turningPoints(smoothed, options.tol)),
			options.step,
			options
		).map((leg) => trimLeg(smoothed, leg, options));
		for (const leg of legs) {
			const stats = climbStatistics(dist, smoothed, leg.i0, leg.i1, options.step);
			if (
				stats.net < options.minGain ||
				stats.lengthM < options.minLength ||
				stats.avgGrade < options.minGrade
			)
				continue;
			climbs.push({
				start: indexAtOrAfter(raw, dist[leg.i0]),
				end: indexAtOrBefore(raw, dist[leg.i1]),
				startM: dist[leg.i0],
				endM: dist[leg.i1],
				...stats
			});
		}
	}
	return ok(climbs);
}
