// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words beside the picture of a workout.
 */

import { unitWords } from '$lib/shared-kernel/locale';
import { getSport } from '$lib/shared-kernel/sports';
import { formatClock, formatPace } from '$lib/shared-kernel/units';
import type { ProfileSample, WorkoutProfileDto } from '../../application/queries/workout-profile';

/** One target value with its unit, or the honest placeholder when unprescribed. */
export function formatValue(profile: WorkoutProfileDto, value: number | null): string {
	if (value === null) return '--';
	switch (profile.axis) {
		case 'watts':
			return `${Math.round(value)} W`;
		case 'percent':
			return `${Math.round(value)}%`;
		case 'pace': {
			const sport = getSport(profile.sport);
			const metres = sport.ok ? (sport.value.paceMetres ?? 1000) : 1000;
			return metres === 1000
				? `${formatClock(value)} ${unitWords().perKm}`
				: formatPace(value, metres).replace(` min/`, ' /');
		}
		case 'hr':
			return `${Math.round(value)} bpm`;
	}
}

/** The sampled second closest to a time; the hover readout reports what was prescribed there. */
export function nearestSample(profile: WorkoutProfileDto, t: number): ProfileSample | null {
	if (!profile.samples.length) return null;
	let low = 0;
	let high = profile.samples.length - 1;
	while (low < high) {
		const mid = (low + high) >> 1;
		if (profile.samples[mid]!.t < t) low = mid + 1;
		else high = mid;
	}
	const at = low;
	if (at > 0) {
		const before = profile.samples[at - 1]!;
		const after = profile.samples[at]!;
		if (Math.abs(before.t - t) <= Math.abs(after.t - t)) return before;
	}
	return profile.samples[at] ?? null;
}

/** Text under the cursor: elapsed time, prescribed target and zone. */
export function cursorHover(profile: WorkoutProfileDto, t: number | null): string {
	const sample = t === null ? null : nearestSample(profile, t);
	if (!sample) return '';
	const zone = sample.zone === null ? '' : ` · Z${sample.zone}`;
	return `${formatClock(sample.t)} · ${formatValue(profile, sample.value)}${zone}`;
}
