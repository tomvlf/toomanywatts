// SPDX-License-Identifier: Apache-2.0
/**
 * @file Looks up the name and the drawing of a workout in the training plan.
 */

import { libraryName } from '$lib/shared-kernel/library-name';
import { application } from '$lib/composition';
import { workoutProfile } from '$lib/contexts/workouts/module';
import { shapeOf } from '$lib/contexts/workouts/application/queries/workout-shape';
import type { EffortBlock } from '$lib/shared-kernel/effort';

/** A planned workout as Coach and Calendar show it; null blocks: no profile could be read. */
export type PlannedWorkout = Readonly<{
	/** The workout's name; null when it no longer exists. */
	title: string | null;
	/** The steps as drawn on screen. */
	blocks: readonly EffortBlock[] | null;
}>;

/**
 * Title and drawing of a planned workout by stable ID, read once each. A failed read is not
 * kept, so the next look retries.
 */
export function plannedWorkoutReader() {
	const reads = new Map<string, Promise<PlannedWorkout>>();
	return (id: string): Promise<PlannedWorkout> => {
		const known = reads.get(id);
		if (known) return known;
		const read = readPlanned(id).catch((): PlannedWorkout => ({ title: null, blocks: null }));
		reads.set(id, read);
		void read.then(({ title, blocks }) => {
			if (title === null || blocks === null) reads.delete(id);
		});
		return read;
	};
}

/** The titles of many workouts, for a list that only names them. An unknown one is left out. */
export async function workoutTitles(ids: Iterable<string>): Promise<ReadonlyMap<string, string>> {
	const app = await application();
	/** The name of one workout; nothing when it cannot be read. */
	const read = async (id: string) => {
		const found = await app.get(id);
		return found.ok ? ([[id, libraryName(id, found.value.name)]] as const) : [];
	};
	return new Map((await Promise.all([...new Set(ids)].map(read))).flat());
}

/** Read one workout's name and drawing from the workout library. */
async function readPlanned(id: string): Promise<PlannedWorkout> {
	const app = await application();
	const found = await app.get(id);
	if (!found.ok) return { title: null, blocks: null };
	const thresholds = await app.readCurrentThresholds(found.value.sport);
	const values = thresholds.ok ? thresholds.value.thresholds : {};
	const profile = await workoutProfile(id, values.ftp ?? null, values.paceSeconds ?? null);
	return {
		title: libraryName(id, found.value.name),
		blocks: profile.ok ? shapeOf(profile.value) : null
	};
}
