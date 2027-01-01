// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists all workouts, the athlete's own and those of the library, for the coach.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	builtins,
	coachIntensity,
	type CatalogEntry,
	type Workout,
	type WorkoutSurface,
	type WorkoutTerrain
} from '../../domain/model';
import type { WorkoutLibrary, WorkoutReader } from '../../domain/ports';
import type { WorkoutCatalogDto, WorkoutCatalogItemDto } from '../dto';

/** The surfaces a workout may name. */
const SURFACES: readonly WorkoutSurface[] = ['road', 'gravel', 'mtb'];
/** The kinds of land a workout may name. */
const TERRAINS: readonly WorkoutTerrain[] = ['flat', 'rolling', 'mountain'];

/**
 * Validate and project one stored workout. Duration is the sum of positive step minutes;
 * intensity must be explicitly authored and TSS is null because local workouts are not
 * calibrated. Specificity metadata is projected only as authored on the row; it is never
 * inferred. Malformed metadata fails the query instead of reaching Coaching with invented
 * specificity.
 */
function toCatalogItem(workout: Workout): Result<WorkoutCatalogItemDto> {
	if (!workout.id.trim()) return err('Workout catalog contains an empty workout ID.');
	if (workout.steps.length === 0)
		return err(`Workout ${workout.id} has no steps for a catalog duration.`);

	let minutes = 0;
	for (const [index, step] of workout.steps.entries()) {
		if (!Number.isFinite(step.minutes) || step.minutes <= 0)
			return err(`Workout ${workout.id} step ${index + 1} has an invalid duration in minutes.`);
		minutes += step.minutes;
	}

	// Older local rows may lack the additive field; only canonical built-in IDs inherit authored metadata.
	const trainingIntensity =
		workout.trainingIntensity === undefined
			? (builtins.find((builtin) => builtin.id === workout.id)?.trainingIntensity ?? null)
			: workout.trainingIntensity;

	const surface = workout.surface ?? null;
	if (surface !== null && !SURFACES.includes(surface))
		return err(`Workout ${workout.id} has an invalid surface metadata value.`);
	const terrain = workout.terrain ?? null;
	if (terrain !== null && !TERRAINS.includes(terrain))
		return err(`Workout ${workout.id} has an invalid terrain metadata value.`);
	const elevationM = workout.elevationM ?? null;
	if (elevationM !== null && (!Number.isFinite(elevationM) || elevationM <= 0))
		return err(`Workout ${workout.id} has an invalid elevationM metadata value.`);
	const scalableMinutes = workout.scalableMinutes ?? null;
	if (scalableMinutes !== null && !scalableMinutes.every((m) => Number.isFinite(m) && m > 0))
		return err(`Workout ${workout.id} has an invalid scalableMinutes variant.`);

	return ok({
		id: workout.id,
		sport: workout.sport,
		title: workout.name,
		minutes,
		trainingIntensity,
		estimatedTss: null,
		if: null,
		loadMethod: null,
		difficulty: null,
		emphasis: null,
		source: 'local',
		surface,
		terrain,
		elevationM,
		scalableMinutes
	});
}

/** One library row in the form the coach reads. */
const fromLibrary = (entry: CatalogEntry): WorkoutCatalogItemDto => ({
	id: entry.id,
	sport: entry.sport,
	title: entry.title,
	minutes: entry.durationMin,
	trainingIntensity: coachIntensity(entry.difficulty),
	estimatedTss: entry.tssAtFtp,
	if: entry.if,
	loadMethod: entry.tssAtFtp === null ? null : entry.loadMethod,
	difficulty: entry.difficulty,
	emphasis: entry.emphasis,
	source: 'library',
	// Library templates are indoor %FTP / %-of-threshold workouts; outdoor specificity is
	// never inferred from them, so their specificity metadata stays null.
	surface: null,
	terrain: null,
	elevationM: null,
	scalableMinutes: null,
	...(entry.copyOf && { copyOf: entry.copyOf })
});

/**
 * Merge local workouts with the calibrated library. Local storage failures and malformed
 * local rows fail the whole query. An unreachable library is reported in `library` and the
 * local rows are still returned, so planning keeps working offline with built-ins.
 * A local copy of a library workout yields to the library row, which carries calibration.
 */
export const readWorkoutCatalogStatus =
	(reader: WorkoutReader, library?: WorkoutLibrary) =>
	async (): Promise<Result<WorkoutCatalogDto>> => {
		let workouts: readonly Workout[];
		try {
			workouts = await reader.list();
		} catch (error) {
			return err(`Cannot read workout catalog: ${String(error)}`);
		}
		const index = library ? await library.index() : ok([]);
		const libraryIds = new Set(index.ok ? index.value.map((entry) => entry.id) : []);

		// Preserve local order, then the deterministic generated order; expose IDs, never steps.
		const items: WorkoutCatalogItemDto[] = [];
		for (const workout of workouts) {
			if (libraryIds.has(workout.id)) continue;
			const item = toCatalogItem(workout);
			if (!item.ok) return item;
			items.push(item.value);
		}
		if (index.ok) items.push(...index.value.map(fromLibrary));
		return ok({
			items,
			library: index.ok ? { available: true } : { available: false, error: index.error }
		});
	};

/** Provide the read-only catalog projection used by Coaching plan and adaptation flows. */
export const readWorkoutCatalog = (reader: WorkoutReader, library?: WorkoutLibrary) => {
	const read = readWorkoutCatalogStatus(reader, library);
	return async (): Promise<Result<readonly WorkoutCatalogItemDto[]>> => {
		const result = await read();
		return result.ok ? ok(result.value.items) : result;
	};
};
