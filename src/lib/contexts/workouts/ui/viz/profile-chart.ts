// SPDX-License-Identifier: Apache-2.0
import { formatClock } from '$lib/shared-kernel/units';
import { processData as downsample } from 'downsample-lttb';
import type { ProfileSample, WorkoutProfileDto } from '../../application/queries/workout-profile';

/**
 * Cap for rendered profile points: enough to keep a 4-hour ride's shape, bounded for a
 * low-power canvas. The DTO keeps every sampled second; only the rendered line is capped.
 */
export const PROFILE_POINT_CAP = 1800;

/** The chart's aligned data: timestamps, axis values and whether the cap was applied. */
export type ProfileChartSeries = Readonly<{
	t: readonly number[];
	value: readonly (number | null)[];
	capped: boolean;
}>;

/**
 * Align the sampled target series for canvas, holding the last second's target to the full
 * duration so the final block visibly ends when the workout ends. Longer series are
 * downsampled with Largest-Triangle-Three-Buckets; a mostly unprescribed profile falls back
 * to a uniform stride because there is no shape to preserve.
 */
export function targetSeries(
	profile: WorkoutProfileDto,
	cap: number = PROFILE_POINT_CAP
): ProfileChartSeries {
	const points: { t: number; value: number | null }[] = profile.samples.map((sample) => ({
		t: sample.t,
		value: sample.value
	}));
	if (points.length) points.push({ ...points[points.length - 1]!, t: profile.seconds });
	if (points.length <= cap)
		return { t: points.map((p) => p.t), value: points.map((p) => p.value), capped: false };

	const known = points.flatMap((point, index) =>
		point.value === null ? [] : [[index, point.value] as [number, number]]
	);
	const keep = new Set<number>();
	if (known.length > cap) {
		for (const [index] of downsample(known, cap)) keep.add(index);
	} else {
		const stride = Math.ceil(points.length / cap);
		for (let index = 0; index < points.length; index += stride) keep.add(index);
	}
	// The line must always reach the end of the workout, whatever the algorithm picked.
	keep.add(points.length - 1);
	const order = [...keep].sort((a, b) => a - b);
	return {
		t: order.map((index) => points[index]!.t),
		value: order.map((index) => points[index]!.value),
		capped: true
	};
}

/** One target value with its unit, or the honest placeholder when unprescribed. */
export function formatValue(profile: WorkoutProfileDto, value: number | null): string {
	if (value === null) return '--';
	switch (profile.axis) {
		case 'watts':
			return `${Math.round(value)} W`;
		case 'percent':
			return `${Math.round(value)}%`;
		case 'pace':
			return `${formatClock(value)} min/km`;
		case 'hr':
			return `${Math.round(value)} bpm`;
	}
}

/**
 * Fixed y range for canvas (low, high). Pace is inverted so faster (numerically
 * smaller) paces sit at the top; watt and percent axes start at zero with headroom for
 * the highest zone band.
 */
export function axisRange(profile: WorkoutProfileDto): readonly [number, number] {
	const values = profile.samples
		.map((sample) => sample.value)
		.filter((value): value is number => value !== null);
	if (profile.axis === 'pace') {
		if (!values.length) return [600, 240];
		return [Math.max(...values) * 1.08, Math.min(...values) * 0.92];
	}
	const bandTop = profile.bands.length ? (profile.bands.at(-1)!.from as number) : 0;
	return [0, Math.max(100, ...values, bandTop) * 1.15];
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

/** The hover readout: elapsed time, prescribed target and its zone. */
export function hoverText(profile: WorkoutProfileDto, sample: ProfileSample | null): string {
	if (!sample) return '';
	const zone = sample.zone === null ? '' : ` · Z${sample.zone}`;
	return `${formatClock(sample.t)} · ${formatValue(profile, sample.value)}${zone}`;
}
