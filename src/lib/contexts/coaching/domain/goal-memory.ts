// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type {
	GoalHistoryEntry,
	GoalHistoryReader,
	GoalWorkoutCatalog,
	GoalWorkoutReference
} from './goal-ports';

/**
 * In-memory fakes for goal-based coaching ports (GB 1.1).
 * Every port needs an in-memory fake; production adapters live in infrastructure/acl/.
 */

/** In-memory fake for the rolling 56-day goal history reader. */
export class MemoryGoalHistoryReader implements GoalHistoryReader {
	private entries: readonly GoalHistoryEntry[] = [];

	constructor(entries: readonly GoalHistoryEntry[] = []) {
		this.entries = entries;
	}

	setEntries(entries: readonly GoalHistoryEntry[]): void {
		this.entries = entries;
	}

	async get(_timeZone: string, _asOfDay: string): Promise<Result<readonly GoalHistoryEntry[]>> {
		return ok(structuredClone(this.entries));
	}
}

/** In-memory fake for the goal workout catalog. */
export class MemoryGoalWorkoutCatalog implements GoalWorkoutCatalog {
	private workouts: readonly GoalWorkoutReference[] = [];

	constructor(workouts: readonly GoalWorkoutReference[] = []) {
		this.workouts = workouts;
	}

	setWorkouts(workouts: readonly GoalWorkoutReference[]): void {
		this.workouts = workouts;
	}

	async list(): Promise<Result<readonly GoalWorkoutReference[]>> {
		return ok(structuredClone(this.workouts));
	}
}
