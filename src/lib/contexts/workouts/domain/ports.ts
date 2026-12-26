// SPDX-License-Identifier: Apache-2.0
/**
 * @file What this part needs from the outside: a place for the athlete's workouts, and the library.
 */

import type { ID, Reader, Result } from '$lib/shared-kernel/types';
import type { CatalogEntry, Workout } from './model';
/** Read access to the athlete's workouts. */
export type WorkoutReader = Reader<Workout>;
/** The athlete's workouts. Production: the store Persistence lends (`workouts.items`). */
export interface WorkoutRepository extends WorkoutReader {
	/** Seed and create by immutable ID. Callers that need proof of insertion must read back. */
	appendMissing(rows: readonly Workout[]): Promise<void>;
}
/**
 * Read-only calibrated library generated at build time and loaded on demand. Failures (for
 * example offline before the library was ever opened) are errors, never an empty library.
 */
export interface WorkoutLibrary {
	/** The list of all library workouts, without their steps. */
	index(): Promise<Result<readonly CatalogEntry[]>>;
	/** Executable copy of one library workout, or null when the ID is not in the index. */
	get(id: ID): Promise<Result<Workout | null>>;
}
