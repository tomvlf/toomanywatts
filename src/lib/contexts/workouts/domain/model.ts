// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';

export type StepTarget =
	| Readonly<{ kind: 'power'; watts: number }>
	| Readonly<{ kind: 'pace'; min: number; max: number }> // seconds per kilometre
	| Readonly<{ kind: 'hr'; min: number; max: number }>; // beats per minute

/** Native absolute targets and legacy threshold percentages are mutually exclusive. */
export type WorkoutStep =
	| Readonly<{ minutes: number; target: StepTarget; percent?: never }>
	| Readonly<{ minutes: number; percent: number; target?: never }>;

export type Workout = Readonly<{
	id: ID;
	name: string;
	sport: SportId;
	steps: readonly WorkoutStep[];
	/**
	 * Optional author classification. The catalog may supply canonical built-in metadata by ID;
	 * classification is never inferred from workout steps.
	 */
	trainingIntensity?: 'easy' | 'hard' | null;
}>;
// The repository seeds by ID, never by translated name. Keep these historical identifiers
// and sport spellings stable so a new installation and an upgraded library share links.
// Only explicitly classified workouts enter Coaching's intensity-filtered catalog.
export const builtins: readonly Workout[] = [
	{
		id: 'cadence',
		name: 'Cadence ladder',
		sport: 'Ride',
		steps: [
			{ minutes: 5, percent: 50 },
			{ minutes: 5, percent: 65 },
			{ minutes: 5, percent: 75 },
			{ minutes: 5, percent: 85 },
			{ minutes: 5, percent: 95 },
			{ minutes: 5, percent: 45 }
		]
	},
	{
		id: 'endurance',
		name: 'Steady endurance',
		sport: 'Ride',
		// This authored endurance prescription is explicitly easy; the catalog never infers it from steps.
		trainingIntensity: 'easy',
		steps: [
			{ minutes: 10, percent: 50 },
			{ minutes: 40, percent: 70 },
			{ minutes: 10, percent: 45 }
		]
	},
	{
		id: 'tempo',
		name: 'Tempo repeats',
		sport: 'Run',
		steps: [
			{ minutes: 10, percent: 60 },
			{ minutes: 8, percent: 85 },
			{ minutes: 4, percent: 55 },
			{ minutes: 8, percent: 85 },
			{ minutes: 5, percent: 50 }
		]
	}
];
