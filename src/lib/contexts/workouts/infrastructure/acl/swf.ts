// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a library workout into the steps the app rides.
 */

import { flattenSwf, percentOf, type FlatSwfStep, type SwfIntensity } from '$lib/formats/swf';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { SwfWorkout, Workout, WorkoutStep } from '../../domain/model';
import { isDistanceStep } from '../../domain/services/distance';

/** Ramps become short constant steps so ERG can follow them without interpolation support. */
export const RAMP_STEP_SECONDS = 60;

/** The app's name for each sport of the format, and what its steps are measured in. */
const SPORT = {
	cycling: { id: 'ride', quantity: 'power' },
	running: { id: 'run', quantity: 'speed' },
	swimming: { id: 'swim', quantity: 'speed' },
	rowing: { id: 'row', quantity: 'power' }
} as const;

/** Removes the tiny errors that computers make with fractions. */
const round = (value: number) => Number(value.toPrecision(12));

/** Threshold-relative target at a fraction of the step; absolute or other-quantity targets fail. */
function relative(intensity: SwfIntensity, quantity: string): ((at: number) => number) | null {
	if (intensity.quantity !== quantity) return null;
	const pair =
		intensity.type === 'constant'
			? [intensity.value, intensity.value]
			: intensity.type === 'range'
				? [intensity.min, intensity.max]
				: [intensity.start, intensity.end];
	const [from, to] = pair.map(percentOf);
	if (from === null || to === null) return null;
	// A range prescribes its midpoint for the whole step; only a ramp changes over time.
	if (intensity.type === 'range') return () => round((from + to) / 2);
	return (at) => round(from + (to - from) * at);
}

/**
 * One step of the format as one or more steps of the app, or a text that says why it cannot be
 * used.
 */
function expand(step: FlatSwfStep, quantity: string, sportId: string): WorkoutStep[] | string {
	if (step.seconds === null) {
		if (step.metres === null || sportId !== 'swim')
			return 'Distance steps are only available for swimming.';
		if (!step.intensity) return 'This workout has a step without a target.';
		const target = relative(step.intensity, quantity);
		if (!target) return `Library steps need a ${quantity} target relative to threshold.`;
		return [{ metres: step.metres, percent: target(0.5) }];
	}
	if (!step.intensity) return 'This workout has a step without a target, such as free ride.';
	const target = relative(step.intensity, quantity);
	if (!target) return `Library steps need a ${quantity} target relative to threshold.`;
	if (step.intensity.type !== 'ramp')
		return [
			{
				minutes: step.seconds / 60,
				percent: target(0.5),
				...(step.cadence != null && step.cadence > 0 ? { cadence: step.cadence } : {})
			}
		];
	const parts = Math.max(1, Math.ceil(step.seconds / RAMP_STEP_SECONDS));
	const seconds = step.seconds / parts;
	return Array.from({ length: parts }, (_, index) => ({
		minutes: seconds / 60,
		percent: target((index + 0.5) / parts),
		...(step.cadence != null && step.cadence > 0 ? { cadence: step.cadence } : {})
	}));
}

/**
 * Translate a canonical SWF document into the executable workout model. Each part of a ramp
 * uses the ramp's value at that part's midpoint. Never guesses an absent target.
 */
export function swfToWorkout(workout: SwfWorkout): Result<Omit<Workout, 'id'>> {
	const sport = SPORT[workout.sport];
	const flat = flattenSwf(workout);
	if (!flat.ok) return flat;
	const steps: WorkoutStep[] = [];
	for (const step of flat.value) {
		if (sport.id === 'swim' && step.effort === 'rest') {
			const previous = steps.at(-1);
			if (!previous || !isDistanceStep(previous) || step.seconds === null)
				return err('Swim rest must follow a distance step and have a duration.');
			steps[steps.length - 1] = { ...previous, restSeconds: step.seconds };
			continue;
		}
		const converted = expand(step, sport.quantity, sport.id);
		if (typeof converted === 'string') return err(converted);
		steps.push(...converted);
	}
	return ok({ name: workout.title, sport: sport.id, steps });
}
