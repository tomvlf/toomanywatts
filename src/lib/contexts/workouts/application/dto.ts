// SPDX-License-Identifier: Apache-2.0
import { getSport, SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { formatPace } from '$lib/shared-kernel/units';
import type { Workout, WorkoutStep } from '../domain/model';
import { validateStep } from '../domain/services/targets';
export type { Workout, WorkoutStep, StepTarget } from '../domain/model';

export type WorkoutDto = Workout & {
	readonly minutes: number;
	readonly sportLabel: string;
	readonly targets: readonly string[];
};

/** Safe catalog facts for Coaching; steps stay private and unsupported load estimates stay null. */
export type WorkoutCatalogItemDto = Readonly<{
	id: Workout['id'];
	sport: Workout['sport'];
	minutes: number;
	trainingIntensity: 'easy' | 'hard' | null;
	estimatedTss: null;
}>;

/**
 * Give the library, detail page and save response the same duration and target labels.
 * Keep original sport IDs and intervals intact so displaying legacy records is not a migration.
 */
export function describeWorkout(workout: Workout, registry: SportRegistry = SPORTS): WorkoutDto {
	const sport = getSport(workout.sport, registry);
	/** Preserve relative targets without guessing a threshold. Uninterpretable steps stay visible. */
	function label(step: WorkoutStep) {
		if (!sport.ok) return '--';
		if (step.percent !== undefined && !step.target && Number.isFinite(step.percent))
			return `${step.percent}% of threshold ${sport.value.unit === 'watts' ? 'power' : 'speed'}`;
		if (!step.target || !validateStep(step, sport.value).ok) return '--';
		const { target } = step;
		switch (target.kind) {
			case 'power':
				return `${target.watts} W`;
			case 'pace':
				return `${formatPace(target.min).split(' ')[0]}–${formatPace(target.max)}`;
			case 'hr':
				return `${target.min}–${target.max} bpm`;
		}
	}
	return {
		...workout,
		minutes: workout.steps.reduce((sum, step) => sum + step.minutes, 0),
		sportLabel: sport.ok ? sport.value.label : workout.sport,
		targets: workout.steps.map(label)
	};
}
