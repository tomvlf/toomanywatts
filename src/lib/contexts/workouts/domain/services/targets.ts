// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks what a step of a workout may ask.
 */

import type { SportDescriptor } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StepTarget, WorkoutStep } from '../model';
import { isDistanceStep } from './distance';

/** Put the sport's primary intensity first for new steps; HR is a capability, not a sport ID. */
export function targetKinds(sport: SportDescriptor): StepTarget['kind'][] {
	const kinds: StepTarget['kind'][] = [sport.unit === 'pace' ? 'pace' : 'power'];
	if (sport.outdoorSensors.includes('hr')) kinds.push('hr');
	return kinds;
}

/** Require whole, exactly representable target units; duration has separate fractional rules. */
function positive(value: number) {
	return Number.isSafeInteger(value) && value > 0;
}

/**
 * Check a single prescription independently of the editor. Incoming data can violate the
 * TypeScript union, so reject ambiguous targets as well as unsupported units and ranges.
 */
export function validateStep(step: WorkoutStep, sport: SportDescriptor): Result<void> {
	if (isDistanceStep(step)) {
		if (sport.id !== 'swim') return err('Distance steps are only available for swimming.');
		if (!Number.isSafeInteger(step.metres) || step.metres <= 0)
			return err('Enter a positive whole distance in metres.');
		if (!Number.isFinite(step.percent) || step.percent <= 0)
			return err('Enter a positive percentage of CSS.');
		if (
			step.restSeconds !== undefined &&
			(!Number.isSafeInteger(step.restSeconds) || step.restSeconds < 0)
		)
			return err('Rest must be a whole number of zero or more seconds.');
		return ok(undefined);
	}
	if (!Number.isFinite(step.minutes) || step.minutes <= 0)
		return err('Enter a duration greater than zero.');
	const { target, percent } = step;
	// Relative cycling blocks are valid imports. Historical percentage runs remain readable
	// through describeWorkout, but newly authored runs must specify a native target.
	if (!target || percent !== undefined) {
		if (
			!target &&
			sport.unit === 'watts' &&
			percent !== undefined &&
			Number.isFinite(percent) &&
			percent > 0
		)
			return ok(undefined);
		return err('Choose one target for this step.');
	}
	if (!targetKinds(sport).includes(target.kind))
		return err(`This target is unavailable for ${sport.label}.`);
	if (target.kind === 'power')
		return positive(target.watts) ? ok(undefined) : err('Enter positive whole watts.');
	// Both ranges increase numerically: for seconds/km the lower endpoint is the faster pace.
	if (!positive(target.min) || !positive(target.max) || target.min > target.max)
		return err(
			target.kind === 'pace'
				? 'Enter positive paces as m:ss, fastest first.'
				: 'Enter positive whole heart rates, lowest first.'
		);
	return ok(undefined);
}
