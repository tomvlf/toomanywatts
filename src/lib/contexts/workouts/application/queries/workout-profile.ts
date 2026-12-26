// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "what does this workout ask at each second?".
 */

import { SPORTS, getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Workout } from '../../domain/model';
import type { WorkoutLibrary, WorkoutReader } from '../../domain/ports';
import {
	sampleWorkoutProfile,
	type ProfileThresholds,
	type WorkoutProfile
} from '../../domain/services/profile';

export type {
	ProfileAxis,
	ProfileBand,
	ProfilePhase,
	ProfileSample,
	ProfileSegment,
	ProfileTarget,
	Zone,
	WorkoutProfile
} from '../../domain/services/profile';

/**
 * Read model of one workout's prescribed target series: the profile sampled at 1 s with a zone
 * per sample, per-step segments for compact tiles, and zone bands in axis units. Missing
 * thresholds keep the axis relative (% of threshold) instead of inventing watts or paces.
 */
export type WorkoutProfileDto = Readonly<
	/** The workout's name, its sport and the sport's name on screen. */
	{ id: ID; sport: SportId; sportLabel: string } & WorkoutProfile
>;

/**
 * Look up a workout by stable ID and sample its target series. Local storage answers first;
 * a library workout that is not on this device yet is loaded read-only through the library.
 * The query never writes, so it cannot change what the athlete has stored.
 */
export const GetWorkoutProfile =
	(
		reader: WorkoutReader,
		registry: SportRegistry = SPORTS,
		library?: WorkoutLibrary,
		thresholds: ProfileThresholds = { ftp: null }
	) =>
	async (workoutId: ID): Promise<Result<WorkoutProfileDto>> => {
		try {
			let workout: Workout | undefined = await reader.get(workoutId);
			if (!workout && library && workoutId.startsWith('library:')) {
				const loaded = await library.get(workoutId);
				if (!loaded.ok) return err(`Cannot open library workout: ${loaded.error}`);
				workout = loaded.value ?? undefined;
			}
			if (!workout) return err('Workout not found.');
			const sport = getSport(workout.sport, registry);
			if (!sport.ok) return err(sport.error);
			const profile = sampleWorkoutProfile(workout, sport.value, thresholds);
			if (!profile.ok) return profile;
			return ok({
				id: workout.id,
				sport: workout.sport,
				sportLabel: sport.value.label,
				...profile.value
			});
		} catch (error) {
			return err(`Cannot read workout profile: ${String(error)}`);
		}
	};
