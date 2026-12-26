// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores the athlete's workouts and puts the built-in ones there the first time.
 */

import { builtins, type Workout } from '../../domain/model';
import type { WorkoutRepository } from '../../domain/ports';
import type { DatabasePort } from '../../../persistence/domain/ports';
/** Add first-use library initialization to the persistence port without overwriting local rows. */
export function workouts(store: DatabasePort<Workout>): WorkoutRepository {
	let seeded: Promise<void> | undefined;
	/** Concurrent first reads and writes await the same seed operation; after a failure the next retries. */
	const ready = () =>
		(seeded ??= store.appendMissing(builtins).catch((error: unknown) => {
			seeded = undefined;
			throw error;
		}));
	return {
		/** Reserve built-in IDs before allowing user-created workouts to claim missing keys. */
		async appendMissing(rows) {
			await ready();
			await store.appendMissing(rows);
		},
		/** Include built-ins even when the very first navigation is to the library. */
		async list() {
			await ready();
			return store.list();
		},
		/** A deep link must resolve without a preceding library visit. */
		async get(id) {
			await ready();
			return store.get(id);
		}
	};
}
