// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads today's planned session for the sheet that the Train button opens.
 */

import { application } from '$lib/composition';
import {
	trainToday,
	type TrainToday
} from '$lib/contexts/app-shell/application/queries/train-today';
import { ok, type Result } from '$lib/shared-kernel/types';

/** Today's session for the Train sheet, read from the plan the start screen reads. */
export async function readToday(): Promise<Result<TrainToday | null>> {
	const app = await application();
	const overview = await app.coachOverview();
	if (!overview.ok) return overview;
	const decision = overview.value?.decision ?? null;
	const id = decision?.session?.workoutId;
	const workout = id ? await app.get(id).catch(() => null) : null;
	return ok(trainToday(decision, workout?.ok ? workout.value.name : null));
}
