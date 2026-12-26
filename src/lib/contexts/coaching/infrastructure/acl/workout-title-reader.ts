// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the names of the workouts.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import type { WorkoutTitleReader } from '../../domain/ports';

/** Name planned workouts through the Workouts catalog query, one read for the whole plan. */
export const workoutTitleReader = (
	readCatalog: () => Promise<Result<readonly WorkoutCatalogItemDto[]>>
): WorkoutTitleReader => ({
	/** The names of the workouts. */
	async list() {
		const result = await readCatalog();
		return result.ok
			? ok(new Map(result.value.map((item) => [item.id, item.title])))
			: err(`Workouts could not read the catalog: ${result.error}`);
	}
});
