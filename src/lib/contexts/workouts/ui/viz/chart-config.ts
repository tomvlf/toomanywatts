// SPDX-License-Identifier: Apache-2.0
import type { WorkoutProfileDto } from '../../application/queries/workout-profile';
import { formatClock } from '$lib/shared-kernel/units';
import { formatValue, nearestSample } from './profile-chart';

/** Measured overlay for the ride page; timestamps drive the timeline when present. */
export type ActualSeries = Readonly<{ t: readonly number[]; value: readonly (number | null)[] }>;
/** Which lines the workout chart shows: the target, the ride, or both. */
export type ChartVisibility = Readonly<{ target: boolean; actual: boolean }>;

/** Text under the cursor: elapsed time, prescribed target and zone. */
export function cursorHover(profile: WorkoutProfileDto, t: number | null | undefined): string {
	if (t == null) return '';
	const sample = nearestSample(profile, t);
	if (!sample) return '';
	const zone = sample.zone == null ? '' : ` · Z${sample.zone}`;
	return `${formatClock(sample.t)} · ${formatValue(profile, sample.value)}${zone}`;
}
