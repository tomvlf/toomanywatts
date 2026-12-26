// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns measured heights along a road into an even height profile. An indoor trainer follows this
 * profile to make the pedals heavier uphill, so sudden GPS errors have to be smoothed away first.
 */

import { err, ok, type Result } from './types';

/** One grid point of a ride profile: metres from the start, metres of altitude, grade in %. */
export type ProfilePoint = Readonly<{ d: number; alt: number; grade: number }>;

/** One measured altitude at a distance along the path, in metres. */
export type MeasuredAltitude = Readonly<{ d: number; alt: number }>;

/** Grid spacing in metres. */
export const PROFILE_STEP_M = 10;
/** Width of the centred altitude average in metres; raw GPS altitude steps would jerk a trainer. */
export const PROFILE_SMOOTH_M = 50;

/** Linear altitude between the measured neighbours; before the first and after the last it holds. */
function altitudeAt(
	measured: readonly MeasuredAltitude[],
	d: number,
	from: number
): [number, number] {
	let i = from;
	while (i + 1 < measured.length && measured[i + 1]!.d <= d) i++;
	const a = measured[i]!;
	const b = measured[i + 1];
	if (d <= a.d || !b || b.d === a.d) return [a.alt, i];
	return [a.alt + ((b.alt - a.alt) * (d - a.d)) / (b.d - a.d), i];
}

/** Round to a number of decimals. */
const round = (value: number, digits: number) => {
	const scale = 10 ** digits;
	return Math.round(value * scale) / scale;
};

/**
 * Resample measured altitudes (ordered by distance) onto a 10 m grid from 0 to `lengthM`.
 * Altitude between two measurements is interpolated along the distance and held before the
 * first and after the last. Refused with fewer than two measurements or under one step: a
 * missing elevation is never assumed. Grade is the centred slope of the 50 m smoothed altitude.
 */
export function resampleProfile(
	measured: readonly MeasuredAltitude[],
	lengthM: number
): Result<ProfilePoint[]> {
	const usable = measured.filter((m) => Number.isFinite(m.d) && Number.isFinite(m.alt));
	if (usable.length < 2) return err('No elevation to ride.');
	if (!(lengthM >= PROFILE_STEP_M)) return err('Too short to ride.');

	const grid: number[] = [];
	for (let d = 0; d <= lengthM; d += PROFILE_STEP_M) grid.push(d);
	// The last cell may be shorter than a step; the exact end is added unless it is already there.
	if (lengthM - grid[grid.length - 1]! >= 0.5) grid.push(lengthM);
	const raw: number[] = [];
	let cursor = 0;
	for (const d of grid) {
		const [alt, at] = altitudeAt(usable, d, cursor);
		cursor = at;
		raw.push(alt);
	}

	const half = Math.max(1, Math.round(PROFILE_SMOOTH_M / PROFILE_STEP_M / 2));
	// The window narrows symmetrically at both ends so a steady grade stays exactly steady. The last
	// step can be shorter than the others, so the middle of a window is averaged like its height:
	// measuring from the grid point itself would show a false wall in the last metres.
	const smooth = grid.map((_, i) => {
		const reach = Math.min(half, i, grid.length - 1 - i);
		let height = 0;
		let middle = 0;
		for (let j = i - reach; j <= i + reach; j++) {
			height += raw[j]!;
			middle += grid[j]!;
		}
		const count = 2 * reach + 1;
		return { alt: height / count, d: middle / count };
	});

	return ok(
		grid.map((d, i) => {
			const lo = smooth[Math.max(0, i - 1)]!;
			const hi = smooth[Math.min(smooth.length - 1, i + 1)]!;
			const slope = hi.d > lo.d ? (hi.alt - lo.alt) / (hi.d - lo.d) : 0;
			const alt = smooth[i]!.alt + slope * (d - smooth[i]!.d);
			return { d: round(d, 1), alt: round(alt, 1), grade: round(slope * 100, 1) };
		})
	);
}
