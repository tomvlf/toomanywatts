// SPDX-License-Identifier: Apache-2.0
/**
 * @file Exports workouts with their steps for the Intervals.icu plan sync. This is the one query
 * that intentionally exposes steps — every other catalog projection exposes IDs, never steps.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Workout, WorkoutStep } from '../../domain/model';
import type { WorkoutLibrary, WorkoutReader } from '../../domain/ports';
import type { ExportStep, WorkoutExportDto } from '../dto';

/**
 * Project one stored step to its export shape: the target kind exactly as authored (a threshold
 * percentage, watts, a pace range in seconds per kilometre or a heart-rate range in bpm), with
 * cadence carried when present and never invented.
 */
function toExportStep(step: WorkoutStep): ExportStep {
	const cadence = step.cadence === undefined ? {} : { cadence: step.cadence };
	if (step.percent !== undefined)
		return { minutes: step.minutes, kind: 'percent', percent: step.percent, ...cadence };
	const { target } = step;
	switch (target.kind) {
		case 'power':
			return { minutes: step.minutes, kind: 'power', watts: target.watts, ...cadence };
		case 'pace':
			return {
				minutes: step.minutes,
				kind: 'pace',
				min: target.min,
				max: target.max,
				...cadence
			};
		case 'hr':
			return {
				minutes: step.minutes,
				kind: 'hr',
				min: target.min,
				max: target.max,
				...cadence
			};
	}
}

/**
 * Read workouts with their steps for export, in the requested order. Local storage answers
 * first; a `library:` ID the local reader misses loads read-only through the library, which the
 * query never writes to. An ID that cannot be resolved — missing locally, absent from the library
 * index, or a library that cannot be opened — is simply absent from the result: the caller diffs
 * the requested IDs and skips those sessions with a reason, so one missing workout never fails
 * the whole call. Duplicate IDs are returned once. A thrown storage error fails the call.
 */
export const readWorkoutExport =
	(reader: WorkoutReader, library?: WorkoutLibrary) =>
	async (ids: readonly ID[]): Promise<Result<readonly WorkoutExportDto[]>> => {
		try {
			const found: WorkoutExportDto[] = [];
			const seen = new Set<ID>();
			for (const id of ids) {
				if (seen.has(id)) continue;
				seen.add(id);
				let workout: Workout | undefined = await reader.get(id);
				if (!workout && library && id.startsWith('library:')) {
					const loaded = await library.get(id);
					if (loaded.ok) workout = loaded.value ?? undefined;
				}
				if (workout)
					found.push({
						id: workout.id,
						name: workout.name,
						sport: workout.sport,
						steps: workout.steps.map(toExportStep)
					});
			}
			return ok(found);
		} catch (error) {
			return err(`Cannot read workout export: ${String(error)}`);
		}
	};
