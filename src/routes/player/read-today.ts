// SPDX-License-Identifier: Apache-2.0
import { application } from '$lib/composition';
import {
	trainToday,
	type TrainToday
} from '$lib/contexts/app-shell/application/queries/train-today';
import { ok, type Result } from '$lib/shared-kernel/types';
import { namedWorkout } from './named-workout';

/** Today's session for the Train sheet, read from the plan the start screen reads. */
export async function readToday(): Promise<Result<TrainToday | null>> {
	const overview = await (await application()).coachOverview();
	if (!overview.ok) return overview;
	const decision = overview.value?.decision ?? null;
	const id = decision?.session?.workoutId;
	const workout = id ? await namedWorkout(id).catch(() => null) : null;
	return ok(trainToday(decision, workout?.ok ? workout.value.name : null));
}
