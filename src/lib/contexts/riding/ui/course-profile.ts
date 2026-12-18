// SPDX-License-Identifier: Apache-2.0
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';

/** The live profile draws at most this many points, however long the course. */
export const COURSE_PROFILE_POINTS = 500;

/** Every n-th point, always keeping the first and the last, so a long course stays cheap to draw. */
export function thinProfile(
	points: readonly ProfilePoint[],
	max = COURSE_PROFILE_POINTS
): ProfilePoint[] {
	if (points.length <= max) return [...points];
	const step = (points.length - 1) / (max - 1);
	return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]!);
}

/** Canvas coordinates of a profile in a box, with altitude padded so a flat course is not a wall. */
export function profileLine(
	points: readonly ProfilePoint[],
	lengthM: number,
	width: number,
	height: number
): { x: number; y: number }[] {
	if (!points.length || !(lengthM > 0)) return [];
	let low = Infinity;
	let high = -Infinity;
	for (const p of points) {
		low = Math.min(low, p.alt);
		high = Math.max(high, p.alt);
	}
	const span = Math.max(20, high - low);
	const floor = low - (span - (high - low)) / 2;
	return points.map((p) => ({
		x: (p.d / lengthM) * width,
		y: height - ((p.alt - floor) / span) * height
	}));
}

/** Metres as the cockpit says them: whole metres under 1 km, then kilometres with one decimal. */
export const distanceText = (metres: number) =>
	metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;

/** A signed grade with one decimal, e.g. "4.0 %" or "-2.5 %". */
export const gradeText = (grade: number) => `${(Math.round(grade * 10) / 10).toFixed(1)} %`;

/** The one-line readout the profile's text alternative and screen readers use. */
export function courseReadout(
	snapshot: Readonly<{ grade: number; distanceM: number; lengthM: number; done: boolean }>
): string {
	if (snapshot.done) return `Course complete · ${distanceText(snapshot.lengthM)}`;
	const left = Math.max(0, snapshot.lengthM - snapshot.distanceM);
	return `Grade ${gradeText(snapshot.grade)} · ${distanceText(snapshot.distanceM)} of ${distanceText(snapshot.lengthM)} · ${distanceText(left)} to go`;
}
