// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words on the lanes of the pool page: every step of a swim is one lane.
 */

import { effortName } from '$lib/shared-kernel/effort';
import { formatNumber } from '$lib/shared-kernel/format';
import { formatPace, formatSpan, paceAtPercent } from '$lib/shared-kernel/units';
import type { WorkoutDto, WorkoutStep } from '../../application/dto';
import { messages } from '../messages';

/** One step of the swim as its lane shows it. */
export type PoolLane = Readonly<{
	/** How far, such as "400 m", or how long when the step is in minutes. */
	far: string;
	/** How fast, such as "1:45 /100 m", or "Warm-up" and "Easy" at the ends. */
	pace: string;
	/** The rest after it, such as "45 s rest"; empty without one. */
	rest: string;
}>;

/** Metres with their unit, such as "1,500 m". */
const metresText = (metres: number) => `${formatNumber(metres)} m`;

/** How far or how long one step is. */
const farOf = (step: WorkoutStep) =>
	'metres' in step ? metresText(step.metres) : formatSpan(step.minutes * 60);

/** The lanes of a swim. Without a threshold pace a step shows its share of it. */
export function poolLanes(
	{ steps, targets }: Pick<WorkoutDto, 'steps' | 'targets'>,
	thresholdPace: number | null
): PoolLane[] {
	const m = messages();
	const hardest = Math.max(0, ...steps.map(({ percent }) => percent ?? 0));
	return steps.map((step, index) => {
		const { percent } = step;
		/** An easier first or last step is there to get warm or to cool down. */
		const end = steps.length > 2 && percent !== undefined && percent < hardest;
		const pace =
			end && index === 0
				? m.warm_up
				: end && index === steps.length - 1
					? effortName('easy')
					: percent === undefined
						? (targets[index] ?? '--').replace(' min/', ' /')
						: thresholdPace
							? formatPace(paceAtPercent(thresholdPace, percent), 100).replace(' min/', ' /')
							: `${Math.round(percent)}% CSS`;
		const rest =
			'metres' in step && step.restSeconds ? m.pool_rest(formatSpan(step.restSeconds)) : '';
		return { far: farOf(step), pace, rest };
	});
}

/** All metres of a swim; null when a step is in minutes, so nobody knows how far it goes. */
export function poolMetres(steps: readonly WorkoutStep[]): number | null {
	let metres = 0;
	for (const step of steps) {
		if (!('metres' in step)) return null;
		metres += step.metres;
	}
	return metres || null;
}

/** How big the whole swim is, for under its name: "2,400 m", or its time. */
export function poolSize({ steps, minutes }: Pick<WorkoutDto, 'steps' | 'minutes'>): string {
	const metres = poolMetres(steps);
	if (metres !== null) return metresText(metres);
	return minutes === null ? '--' : formatSpan(minutes * 60);
}
