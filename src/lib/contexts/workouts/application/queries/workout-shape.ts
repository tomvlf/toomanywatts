// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a workout into the small picture of blocks that the app shows everywhere.
 */

import type { EffortBlock } from '$lib/shared-kernel/effort';
import type { WorkoutProfileDto } from './workout-profile';

/** The lowest a step is drawn, in % of threshold, so an easy one still shows. */
const FLOOR = 27;

/**
 * A workout's steps as the app draws them. Relative targets keep their % of threshold; watts and
 * paces stand relative to the workout's hardest step; a step without a target lies at the floor.
 */
export function shapeOf(
	profile: Pick<WorkoutProfileDto, 'axis' | 'segments'>
): readonly EffortBlock[] {
	const values = profile.segments
		.flatMap(({ fromValue, toValue }) => [fromValue, toValue])
		.filter((value): value is number => value !== null && Number.isFinite(value) && value > 0);
	// A faster pace is a smaller number.
	const hardest = profile.axis === 'pace' ? Math.min(...values) : Math.max(...values);
	/** The height of a step; null when the step has no goal. */
	const share = (percent: number | null, value: number | null) => {
		if (percent !== null) return Math.max(FLOOR, percent);
		if (value === null || !(value > 0)) return null;
		return Math.max(FLOOR, 100 * (profile.axis === 'pace' ? hardest / value : value / hardest));
	};
	return profile.segments.map((segment) => {
		const from = share(segment.from.percent, segment.fromValue);
		const to = share(segment.to.percent, segment.toValue);
		return {
			seconds: segment.end - segment.start,
			from: from ?? to ?? FLOOR,
			to: to ?? from ?? FLOOR,
			zone: segment.zone,
			...(segment.metres != null && { metres: segment.metres }),
			...(segment.rest && { rest: true })
		};
	});
}
