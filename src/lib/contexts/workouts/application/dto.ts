// SPDX-License-Identifier: Apache-2.0
import { getSport, SPORTS, type LoadStrategy, type SportRegistry, type SportId } from '$lib/shared-kernel/sports';
import { formatPace } from '$lib/shared-kernel/units';
import type { ID } from '$lib/shared-kernel/types';
import type {
	Difficulty,
	Emphasis,
	Workout,
	WorkoutStep,
	WorkoutSurface,
	WorkoutTerrain,
	WorkoutShape
} from '../domain/model';
import { validateStep } from '../domain/services/targets';
export type {
	Workout,
	WorkoutStep,
	StepTarget,
	Difficulty,
	Emphasis,
	LibraryCategory,
	WorkoutSurface,
	WorkoutTerrain,
	WorkoutShape
} from '../domain/model';
import type { Feel, PickableItem } from '../domain/services/picks';
export { pickWorkouts, lengthCounts, sliderMinutes, type Feel } from '../domain/services/picks';
export { searchLibrary, withoutTerm } from '../domain/services/search';
export { outlineBlocks, outlineOfSteps } from '../domain/services/outline';

/** The four efforts of the library page, easiest first. */
export const FEELS: readonly Readonly<{ id: Feel; label: string }>[] = [
	{ id: 'easy', label: 'Easy' },
	{ id: 'medium', label: 'Medium' },
	{ id: 'hard', label: 'Hard' },
	{ id: 'all-out', label: 'All out' }
];

/**
 * What another page asks the library to open on. It travels as page state, never in the URL:
 * a planned effort and length are training data.
 */
export type LibraryPreset = Readonly<{ sport: SportId; feel: Feel; minutes: number }>;

/** A workout with what the list shows: minutes, sport and targets. */
export type WorkoutDto = Workout & {
	readonly minutes: number;
	readonly sportLabel: string;
	readonly targets: readonly string[];
};

/**
 * Safe catalog facts for Coaching and the library list; steps stay private. Library rows carry
 * load calibrated at threshold = 100, valid for any athlete because targets are relative.
 * Local rows have no calibrated load, so their estimate, method and classification stay null.
 * Specificity metadata is only ever authored (GB 5.1); library rows keep it null because
 * outdoor specificity is never inferred from indoor %FTP templates.
 */
export type WorkoutCatalogItemDto = Readonly<{
	id: Workout['id'];
	sport: Workout['sport'];
	title: string;
	minutes: number;
	trainingIntensity: 'easy' | 'hard' | null;
	estimatedTss: number | null;
	/** Intensity factor at threshold; null for uncalibrated local workouts. */
	if?: number | null;
	loadMethod: Exclude<LoadStrategy, 'none'> | null;
	difficulty: Difficulty | null;
	emphasis: Emphasis | null;
	source: 'local' | 'library';
	/** Authored goal-specificity metadata; null when the template does not establish it. */
	surface: WorkoutSurface | null;
	terrain: WorkoutTerrain | null;
	elevationM: number | null;
	/** Authored scalable duration variants under the same stable ID; null when not scalable. */
	scalableMinutes: readonly number[] | null;
}>;

/** Catalog plus whether the generated library could be read, so a local-only list is labelled. */
export type WorkoutCatalogDto = Readonly<{
	items: readonly WorkoutCatalogItemDto[];
	library: Readonly<{ available: true }> | Readonly<{ available: false; error: string }>;
}>;

/** One workout as the library page shows it. */
export type LibraryWorkoutDto = Readonly<{
	id: ID;
	sport: SportId;
	name: string;
	/** Whole minutes. */
	minutes: number;
	/** Whole load points; null shows as `--`. */
	load: number | null;
	emphasis: Emphasis | null;
	shape: WorkoutShape | null;
	effortSeconds: number | null;
	efforts: number | null;
	outline: string | null;
	/** Place in the index, the last tie-breaker. */
	order: number;
	/** library; own: made in the editor; basic: the three built-ins. */
	source: 'library' | 'own' | 'basic';
	/** Whether this is a local workout (for search matching). */
	own: boolean;
}>;

/** The item shape the domain picking/searching services expect. */
export type LibraryItem = PickableItem & {
	readonly load: number | null;
};

export type LibraryDto = Readonly<{
	/** Without copies. Empty when the library cannot be read. */
	workouts: readonly LibraryWorkoutDto[];
	/** This device's workouts: own first, then basic. */
	local: readonly LibraryWorkoutDto[];
	/** Copy ID to original ID, so a planned or saved copy still finds its row. */
	copies: ReadonlyMap<ID, ID>;
	library: Readonly<{ available: true }> | Readonly<{ available: false; error: string }>;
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
			// Ramps expand to fractions like 51.5625%; the label rounds to 0.1%, the step stays exact.
			return `${Math.round(step.percent * 10) / 10}% of threshold ${sport.value.unit === 'watts' ? 'power' : 'speed'}`;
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
