// SPDX-License-Identifier: Apache-2.0
import { savedWorkouts } from './saved-workouts';
import { rideSessionReader } from '../contexts/persistence/infrastructure/repositories/ride-session.idb';
import { readWorkoutSessions } from '../contexts/riding/application/queries/session-workout';
import { readLibrary } from '../contexts/workouts/application/queries/library';
import { GetWorkout } from '../contexts/workouts/application/use-cases/GetWorkout';
import { ListCatalog } from '../contexts/workouts/application/use-cases/ListCatalog';
import { ListWorkouts } from '../contexts/workouts/application/use-cases/ListWorkouts';
import { SaveWorkout } from '../contexts/workouts/application/use-cases/SaveWorkout';
import { ok } from '../shared-kernel/types';
import { bus } from './shared';
import type { Bindings } from './container';

/** The workout library: lists, the saved ones and those ridden lately. */
export function composeWorkouts(bindings: Bindings) {
	const saved = savedWorkouts(() => localStorage);
	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo, undefined, bindings.workoutLibrary),
		listCatalog: ListCatalog(bindings.repo, bindings.workoutLibrary),
		readLibrary: readLibrary(bindings.repo, bindings.workoutLibrary),
		saveWorkout: SaveWorkout(bindings.repo, bus),
		/** Saved workout IDs (Phase 7). */
		readSavedWorkouts: saved.read,
		saveWorkoutForLater: saved.save,
		unsaveWorkout: saved.remove,
		/**
		 * Recent workouts: which workouts were ridden lately, newest first, each once.
		 * Joins ride sessions (which workout) with recordings (when). Imports are ignored.
		 * Phase 6.
		 */
		readRecentWorkouts: async (limit = 5) => {
			const sessions = await readWorkoutSessions(rideSessionReader())();
			if (!sessions.ok) return sessions;
			// Read recordedAt for each recording, newest first.
			const withDates: { workoutId: string; recordedAt: number }[] = [];
			for (const { recordingId, workoutId } of sessions.value) {
				try {
					const recording = await bindings.recordingRepository.get(recordingId);
					if (recording?.recordedAt) {
						withDates.push({ workoutId, recordedAt: recording.recordedAt });
					}
				} catch {
					// Skip unreadable recordings.
				}
			}
			// Sort newest first, dedupe by workoutId, take the limit.
			withDates.sort((a, b) => b.recordedAt - a.recordedAt);
			const seen = new Set<string>();
			const recent: { workoutId: string; recordedAt: number }[] = [];
			for (const entry of withDates) {
				if (seen.has(entry.workoutId)) continue;
				seen.add(entry.workoutId);
				recent.push(entry);
				if (recent.length >= limit) break;
			}
			return ok(recent);
		}
	};
}
