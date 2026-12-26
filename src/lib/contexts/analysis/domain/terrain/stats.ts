// SPDX-License-Identifier: Apache-2.0
/** Per-climb statistics on a resampled, smoothed elevation profile. */

/** Steepest fixed-length stretch inside a climb; null when the climb is shorter. */
export type SteepestWindow = Readonly<{
	/** The length of the stretch, in metres. */
	lengthM: number;
	/** Percent, positive uphill. */
	grade: number;
	/** Window bounds in metres from the start of the climb. */
	startM: number;
	/** Where the stretch ends, in metres from the foot. */
	endM: number;
}>;

/** Strava-style category badge, derived from length times average grade. */
export type ClimbCategory = 'HC' | 'Cat 1' | 'Cat 2' | 'Cat 3' | 'Cat 4' | null;

/** Measured geometry of one climb between profile indexes `i0` and `i1` (inclusive). */
export type ClimbStatistics = Readonly<{
	/** Its length, in metres. */
	lengthM: number;
	/** Net rise of the smoothed profile; cumulative metres up and down flank the turns. */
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
	/** FIETS index: net gain squared over ten times the length in metres. */
	fiets: number;
	/** How heavy it is. */
	category: ClimbCategory;
}>;

/**
 * Steepest uphill stretch of `winM` metres between the profile indexes, on the same
 * smoothed elevations the climb was detected from. The stretch spans whole grid steps;
 * null means the climb itself is shorter than the requested stretch.
 */
export function steepestWindow(
	dist: ArrayLike<number>,
	ele: ArrayLike<number>,
	i0: number,
	i1: number,
	winM: number,
	step: number
): SteepestWindow | null {
	const w = Math.round(winM / step);
	if (w < 1 || i1 - i0 < w) return null;
	let best = -Infinity;
	let at = i0;
	for (let i = i0; i + w <= i1; i++) {
		const rise = ele[i + w] - ele[i];
		if (rise > best) {
			best = rise;
			at = i;
		}
	}
	const lengthM = w * step;
	return {
		lengthM,
		grade: (best / lengthM) * 100,
		startM: dist[at] - dist[i0],
		endM: dist[at + w] - dist[i0]
	};
}

/** Category thresholds on the score length (m) times average grade (%). */
export function climbCategory(lengthM: number, avgGrade: number): ClimbCategory {
	const score = lengthM * avgGrade;
	if (score >= 80000) return 'HC';
	if (score >= 64000) return 'Cat 1';
	if (score >= 32000) return 'Cat 2';
	if (score >= 16000) return 'Cat 3';
	if (score >= 8000) return 'Cat 4';
	return null;
}

/** FIETS index of a climb: net gain squared over ten times its length in metres. */
export const fietsIndex = (gainM: number, lengthM: number) => (gainM * gainM) / (lengthM * 10);

/**
 * Length, rise and grade of one climb, plus where its steepest fixed-length windows sit.
 * Distances and elevations come from the resampled profile, so short GPS jitter never
 * inflates the gain the way second-to-second deltas would.
 */
export function climbStatistics(
	dist: ArrayLike<number>,
	ele: ArrayLike<number>,
	i0: number,
	i1: number,
	step: number
): ClimbStatistics {
	const lengthM = dist[i1] - dist[i0];
	let up = 0;
	let down = 0;
	for (let i = i0 + 1; i <= i1; i++) {
		const rise = ele[i] - ele[i - 1];
		if (rise > 0) up += rise;
		else down -= rise;
	}
	const net = ele[i1] - ele[i0];
	const avgGrade = (net / lengthM) * 100;
	return {
		lengthM,
		gain: up,
		loss: down,
		net,
		avgGrade,
		steepest100: steepestWindow(dist, ele, i0, i1, 100, step),
		steepest500: steepestWindow(dist, ele, i0, i1, 500, step),
		steepest1000: steepestWindow(dist, ele, i0, i1, 1000, step),
		fiets: fietsIndex(net, lengthM),
		category: climbCategory(lengthM, avgGrade)
	};
}
