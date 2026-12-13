// SPDX-License-Identifier: Apache-2.0

/**
 * Step and workout durations as people say them: "20 s", "5 min", "1 min 30 s", never a
 * raw float such as 0.3333333333333333 min. Rounded to the second, which is the
 * resolution the profile samples at.
 */
export function stepDuration(minutes: number): string {
	if (!Number.isFinite(minutes) || minutes < 0) return '--';
	const total = Math.round(minutes * 60);
	const m = Math.floor(total / 60);
	const s = total % 60;
	if (!m) return `${s} s`;
	return s ? `${m} min ${s} s` : `${m} min`;
}

/** A whole workout's length to the nearest minute; under a minute keeps its seconds. */
export function workoutLength(minutes: number): string {
	if (!Number.isFinite(minutes) || minutes < 0) return '--';
	return minutes < 1 ? stepDuration(minutes) : `${Math.round(minutes)} min`;
}
