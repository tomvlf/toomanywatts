// SPDX-License-Identifier: Apache-2.0
import type { WorkoutProfileDto } from '../../application/queries/workout-profile';
import { formatClock, formatValue } from './profile-chart';
import { zoneLabels } from './palette';

/**
 * The profile chart's data as table rows: one row per drawn segment, so the table and the
 * chart always show the same prescription (DESIGN.md rules 1 and 6). Zones carry their name,
 * never only a colour; unprescribed targets stay `--`.
 */
export type ProfileRow = Readonly<{
	step: number;
	start: number;
	seconds: number;
	phase: string;
	target: string;
	/** Sortable intensity: the higher end of a ramp, null when unprescribed. */
	intensity: number | null;
	zone: string;
	zoneNumber: number | null;
}>;

type ProfilePhase = WorkoutProfileDto['segments'][number]['phase'];

export type ProfileSortKey = 'step' | 'seconds' | 'intensity' | 'zoneNumber';

const phases: Record<ProfilePhase, string> = {
	warmup: 'Warm-up',
	main: 'Main set',
	cooldown: 'Cool-down'
};
const zoneNames = new Map<number, string>(zoneLabels);

export function profileRows(profile: WorkoutProfileDto): ProfileRow[] {
	return profile.segments.map((segment, index) => {
		const from = formatValue(profile, segment.fromValue);
		const to = formatValue(profile, segment.toValue);
		const values = [segment.fromValue, segment.toValue].filter(
			(value): value is number => value !== null
		);
		// Paces are faster when smaller, so the harder end of a pace ramp is its minimum.
		const intensity = values.length
			? profile.axis === 'pace'
				? -Math.min(...values)
				: Math.max(...values)
			: null;
		return {
			step: index + 1,
			start: segment.start,
			seconds: Math.max(0, segment.end - segment.start),
			phase: phases[segment.phase],
			target: from === to ? from : `${from} → ${to}`,
			intensity,
			zone: segment.zone === null ? '--' : (zoneNames.get(segment.zone) ?? `Z${segment.zone}`),
			zoneNumber: segment.zone
		};
	});
}

/** A stable sort with missing values last in both directions, so `--` never jumps to the top. */
export function sortRows(
	rows: readonly ProfileRow[],
	key: ProfileSortKey,
	descending: boolean
): ProfileRow[] {
	return [...rows].sort((a, b) => {
		const x = a[key];
		const y = b[key];
		if (x === null && y === null) return a.step - b.step;
		if (x === null) return 1;
		if (y === null) return -1;
		return (descending ? y - x : x - y) || a.step - b.step;
	});
}

export const duration = (seconds: number) => formatClock(seconds);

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
