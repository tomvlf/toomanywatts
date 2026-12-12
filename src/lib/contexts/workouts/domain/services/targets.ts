import type { SportDescriptor } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StepTarget, WorkoutStep } from '../model';

export function targetKinds(sport: SportDescriptor): StepTarget['kind'][] {
	const kinds: StepTarget['kind'][] = [sport.unit === 'pace' ? 'pace' : 'power'];
	if (sport.outdoorSensors.includes('hr')) kinds.push('hr');
	return kinds;
}

function positive(value: number) {
	return Number.isSafeInteger(value) && value > 0;
}

export function validateStep(step: WorkoutStep, sport: SportDescriptor): Result<void> {
	if (!Number.isFinite(step.minutes) || step.minutes <= 0)
		return err('Enter a duration greater than zero.');
	const { target, percent } = step;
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
	if (!positive(target.min) || !positive(target.max) || target.min > target.max)
		return err(
			target.kind === 'pace'
				? 'Enter positive paces as m:ss, fastest first.'
				: 'Enter positive whole heart rates, lowest first.'
		);
	return ok(undefined);
}
