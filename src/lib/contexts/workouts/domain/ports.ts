// SPDX-License-Identifier: Apache-2.0
import type { Reader } from '$lib/shared-kernel/types';
import type { Workout } from './model';
export type WorkoutReader = Reader<Workout>;
export interface WorkoutRepository extends WorkoutReader {
	/** Seed and create by immutable ID. Callers that need proof of insertion must read back. */
	appendMissing(rows: readonly Workout[]): Promise<void>;
}
