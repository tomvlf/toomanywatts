// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets the keyboard move along the picture of a workout.
 */

import type { WorkoutProfileDto } from '../../application/queries/workout-profile';

/**
 * Keyboard cursor for the chart (slider pattern): arrows jump between segment starts, Home and
 * End to the ends. Without segments the arrows move by a twentieth of the workout. Returns
 * null for keys the chart does not handle, so they keep their normal meaning.
 */
export function keyboardTime(
	profile: WorkoutProfileDto,
	current: number | null,
	key: string
): number | null {
	const end = Math.max(0, profile.seconds - 1);
	if (key === 'Home') return 0;
	if (key === 'End') return end;
	if (key !== 'ArrowRight' && key !== 'ArrowLeft') return null;
	const starts = profile.segments.map((segment) => segment.start);
	const at = current ?? -1;
	if (!starts.length) {
		const step = Math.max(1, Math.round(profile.seconds / 20));
		return Math.min(end, Math.max(0, key === 'ArrowRight' ? at + step : at - step));
	}
	if (key === 'ArrowRight') return starts.find((start) => start > at) ?? at;
	return [...starts].reverse().find((start) => start < at) ?? 0;
}
