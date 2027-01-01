// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the workout library together.
 */

import { savedWorkouts } from './saved-workouts';
import { recordStore } from '../contexts/persistence/infrastructure/database';
import { rideSessionReader } from '../contexts/persistence/infrastructure/repositories/ride-session.idb';
import { readWorkoutSessions } from '../contexts/riding/application/queries/session-workout';
import { localDay } from '../contexts/analysis/application/queries/activity-calendar';
import { readThresholdsInEffect } from '../contexts/analysis/application/queries/thresholds';
import { readLibrary } from '../contexts/workouts/application/queries/library';
import type { PaceSecondsReader } from '../contexts/workouts/domain/services/distance';
import { readWorkoutExport } from '../contexts/workouts/application/queries/workout-export';
import { localPoolProgress } from '../contexts/workouts/infrastructure/pool-progress.local';
import { GetWorkout } from '../contexts/workouts/application/use-cases/GetWorkout';
import { ListCatalog } from '../contexts/workouts/application/use-cases/ListCatalog';
import { ListWorkouts } from '../contexts/workouts/application/use-cases/ListWorkouts';
import { SaveWorkout } from '../contexts/workouts/application/use-cases/SaveWorkout';
import { err, ok } from '../shared-kernel/types';
import { bus, clock } from './shared';
import type { Bindings } from './container';

/** The workout library: lists, the saved ones and those ridden lately. */
export function composeWorkouts(bindings: Bindings) {
	const saved = savedWorkouts(recordStore('workouts.saved'), () => localStorage, clock);
	/** Read the swimmer's current CSS as seconds per 100 metres for workout calibration. */
	const readPace: PaceSecondsReader = async () => {
		const result = await readThresholdsInEffect(bindings.athleteInputs.thresholds)(
			'swim',
			clock.now()
		);
		return result.ok ? ok(result.value.thresholds.paceSeconds ?? null) : result;
	};
	// Move a list from before the database now, so that a backup made next holds it.
	void saved.read();
	return {
		list: ListWorkouts(bindings.repo, undefined, readPace),
		get: GetWorkout(bindings.repo, undefined, bindings.workoutLibrary, readPace),
		listCatalog: ListCatalog(bindings.repo, bindings.workoutLibrary, readPace),
		readLibrary: readLibrary(bindings.repo, bindings.workoutLibrary, readPace),
		/** Workout steps for the files attached to events pushed to Intervals.icu. */
		readWorkoutExport: readWorkoutExport(bindings.repo, bindings.workoutLibrary),
		saveWorkout: SaveWorkout(bindings.repo, bus, undefined, readPace),
		/** Saved workout IDs (Phase 7). */
		readSavedWorkouts: saved.read,
		saveWorkoutForLater: saved.save,
		unsaveWorkout: saved.remove,
		/** How far the swimmer is at the pool today. */
		poolProgress: localPoolProgress(() => localDay(clock.now())),
		/**
		 * Recent workouts: which workouts were ridden lately, newest first, each once.
		 * Joins ride sessions (which workout) with recordings (when). Imports are ignored.
		 * Phase 6.
		 */
		readRecentWorkouts: async (limit = 5) => {
			const sessions = await readWorkoutSessions(rideSessionReader())();
			if (!sessions.ok) return sessions;
			try {
				const last = new Map<string, number>();
				const recorded = new Map(
					(await bindings.recordingRepository.summaries()).map((row) => [row.id, row.recordedAt])
				);
				for (const { recordingId, workoutId } of sessions.value) {
					const at = recorded.get(recordingId);
					if (at) last.set(workoutId, Math.max(at, last.get(workoutId) ?? 0));
				}
				return ok(
					[...last]
						.map(([workoutId, recordedAt]) => ({ workoutId, recordedAt }))
						.sort((a, b) => b.recordedAt - a.recordedAt)
						.slice(0, limit)
				);
			} catch (error) {
				return err(`Cannot read the recent workouts: ${String(error)}`);
			}
		}
	};
}
