// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out how steep the road was at each position.
 */

import type { TrackPoint } from '../model';
import { haversineMetres } from '$lib/shared-kernel/distance';

/** Metres of path on each side of a fix that its grade is fitted over. */
const REACH_M = 50;
/** Less path than this cannot separate a slope from altitude noise. */
const MIN_SPAN_M = 30;
/** At least this many positions are needed to tell. */
const MIN_FIXES = 3;

/**
 * Road grade (rise over run) at every fix of one segment: the slope of a least-squares line
 * through the altitudes within 50 m of path on either side. Null where altitude is missing or
 * too little path was covered to tell; a road is never assumed level.
 */
export function segmentGrades(points: readonly TrackPoint[]): (number | null)[] {
	// Running sums over the fixes with altitude keep this linear, also for a long stop.
	const along: number[] = [];
	const n = [0];
	const x = [0];
	const y = [0];
	const xx = [0];
	const xy = [0];
	const base = points.find((point) => point.elevation !== null)?.elevation ?? 0;
	let distance = 0;
	points.forEach((point, i) => {
		if (i) distance += haversineMetres(points[i - 1], point);
		along.push(distance);
		const known = point.elevation !== null;
		const rise = known ? point.elevation! - base : 0;
		n.push(n[i] + (known ? 1 : 0));
		x.push(x[i] + (known ? distance : 0));
		y.push(y[i] + rise);
		xx.push(xx[i] + (known ? distance * distance : 0));
		xy.push(xy[i] + distance * rise);
	});
	let from = 0;
	let to = 0;
	return points.map((point, i) => {
		while (along[i] - along[from] > REACH_M) from++;
		while (to < points.length && along[to] - along[i] <= REACH_M) to++;
		if (point.elevation === null || along[to - 1] - along[from] < MIN_SPAN_M) return null;
		const count = n[to] - n[from];
		if (count < MIN_FIXES) return null;
		const sumX = x[to] - x[from];
		const spread = xx[to] - xx[from] - (sumX * sumX) / count;
		// Altitude at almost one spot of the window says nothing about its slope.
		if (spread / count < (MIN_SPAN_M / 4) ** 2) return null;
		return (xy[to] - xy[from] - (sumX * (y[to] - y[from])) / count) / spread;
	});
}
