// SPDX-License-Identifier: Apache-2.0
/**
 * @file Three simple workouts the athlete can add with one tap.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { WorkoutReference } from '../../domain/model';
import type { WorkoutCatalog } from '../../domain/ports';

/** One row of the Add sheet: a catalog workout for a sport and intensity. */
export type QuickWorkout = Readonly<{
	/** The sport. */
	sport: SportId;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The workout. */
	workout: WorkoutReference;
}>;

/**
 * The Add sheet's rows: an easy ride, a hard ride, an easy run, two swims and two rows, about these minutes. The
 * calendar leaves out the sports that somebody does not do.
 */
const TARGETS: readonly { sport: SportId; intensity: 'easy' | 'hard'; minutes: number }[] = [
	{ sport: 'ride', intensity: 'easy', minutes: 45 },
	{ sport: 'ride', intensity: 'hard', minutes: 60 },
	{ sport: 'run', intensity: 'easy', minutes: 40 },
	{ sport: 'swim', intensity: 'easy', minutes: 40 },
	{ sport: 'swim', intensity: 'hard', minutes: 30 },
	{ sport: 'row', intensity: 'easy', minutes: 45 },
	{ sport: 'row', intensity: 'hard', minutes: 45 }
];

/** At most this many minutes off a row's target. */
const WITHIN = 10;

/**
 * The workouts the Add sheet offers. For each row, the catalog workout of that sport and
 * intensity nearest in minutes, at most 10 off, with a known load before one without, then
 * the smallest ID. No match: the row is left out. Legacy untagged workouts count as rides.
 */
export const QuickWorkouts =
	(catalog: WorkoutCatalog) => async (): Promise<Result<readonly QuickWorkout[]>> => {
		const listed = await catalog.list();
		if (!listed.ok) return err(`Cannot load the workouts: ${listed.error}`);
		const rows: QuickWorkout[] = [];
		for (const target of TARGETS) {
			const match = listed.value
				.filter(
					(workout) =>
						!workout.planningSlot &&
						workout.emphasis !== 'test' &&
						(workout.sport ?? 'ride') === target.sport &&
						workout.intensity === target.intensity &&
						Math.abs(workout.minutes - target.minutes) <= WITHIN
				)
				.sort(
					(a, b) =>
						Math.abs(a.minutes - target.minutes) - Math.abs(b.minutes - target.minutes) ||
						Number(b.estimatedTss != null) - Number(a.estimatedTss != null) ||
						(a.id < b.id ? -1 : 1)
				)[0];
			if (match) rows.push({ sport: target.sport, intensity: target.intensity, workout: match });
		}
		return ok(rows);
	};
