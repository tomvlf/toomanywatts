// SPDX-License-Identifier: Apache-2.0
import type { WorkoutProfileDto, Zone } from '../../application/queries/workout-profile';
import { axisRange } from './profile-chart';

/** One tile shape in SVG pixel space: a rectangle for blocks, a trapezoid for ramps. */
export type TileBlock = Readonly<{
	/** Polygon corners in order: bottom-left, top-left, top-right, bottom-right. */
	points: readonly (readonly [number, number])[];
	zone: Zone | null;
	phase: string;
	/** Total duration of the step in seconds, for tooltips and tests. */
	seconds: number;
}>;

/** Whole minutes under an hour, hours and minutes above; never a fabricated unit. */
export function formatDuration(seconds: number): string {
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${minutes} min`;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * Compact block geometry for one workout: width is proportional to duration, height to the
 * prescribed intensity on the profile's axis, and ramps become trapezoids. Unprescribed
 * time still occupies its real width as a flat neutral block, never as a guessed target.
 */
export function tileGeometry(
	profile: WorkoutProfileDto,
	width = 280,
	height = 48
): readonly TileBlock[] {
	const [bottom, top] = axisRange(profile);
	const seconds = Math.max(1, profile.seconds);
	// Intensity in 0..1, inverted for paces so faster (numerically smaller) stands taller.
	const intensity = (value: number | null) => {
		if (value === null || !Number.isFinite(value)) return 0;
		if (profile.axis === 'pace') {
			const span = bottom - top || 1;
			return Math.min(1, Math.max(0, (bottom - value) / span));
		}
		return top > 0 ? Math.min(1, Math.max(0, value / top)) : 0;
	};
	return profile.segments.map((segment) => {
		const x0 = (segment.start / seconds) * width;
		const x1 = (segment.end / seconds) * width;
		const yFrom = height - intensity(segment.fromValue) * height;
		const yTo = height - intensity(segment.toValue) * height;
		return {
			points: [
				[x0, height],
				[x0, yFrom],
				[x1, yTo],
				[x1, height]
			],
			zone: segment.zone,
			phase: segment.phase,
			seconds: segment.end - segment.start
		};
	});
}
