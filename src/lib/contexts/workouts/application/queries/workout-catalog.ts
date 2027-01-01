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
import {
	catalogMetrics,
	isDistanceStep,
	swimSport,
	workoutMetrics,
	type PaceSecondsReader
} from '../../domain/services/distance';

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
function toCatalogItem(
	workout: Workout,
	paceSeconds: number | null
): Result<WorkoutCatalogItemDto> {
	if (!workout.id.trim()) return err('Workout catalog contains an empty workout ID.');
	if (workout.steps.length === 0)
		return err(`Workout ${workout.id} has no steps for a catalog duration.`);

	for (const [index, step] of workout.steps.entries()) {
		if (isDistanceStep(step)) {
			if (
				!swimSport(workout.sport) ||
				!Number.isSafeInteger(step.metres) ||
				step.metres <= 0 ||
				!Number.isFinite(step.percent) ||
				step.percent <= 0 ||
				(step.restSeconds !== undefined && step.restSeconds < 0)
			)
				return err(`Workout ${workout.id} step ${index + 1} has an invalid distance.`);
		} else if (!Number.isFinite(step.minutes) || step.minutes <= 0)
			return err(`Workout ${workout.id} step ${index + 1} has an invalid duration in minutes.`);
	}
	const metrics = workoutMetrics(workout, paceSeconds);
	const swim = swimSport(workout.sport);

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
		minutes: metrics.minutes,
		trainingIntensity,
		estimatedTss: swim ? metrics.tss : null,
		if: null,
		loadMethod: swim && metrics.tss !== null ? 'sTSS' : null,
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
const fromLibrary = (entry: CatalogEntry, paceSeconds: number | null): WorkoutCatalogItemDto => {
	const metrics = catalogMetrics(entry, paceSeconds);
	return {
		id: entry.id,
		sport: entry.sport,
		title: entry.title,
		minutes: metrics.minutes,
		...(entry.planningMinutes !== undefined && { planningMinutes: entry.planningMinutes }),
		trainingIntensity: coachIntensity(entry.difficulty),
		estimatedTss: metrics.tss,
		if: entry.if,
		loadMethod: metrics.tss === null ? null : entry.loadMethod,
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
	};
};

/**
 * Merge local workouts with the calibrated library. Local storage failures and malformed
 * local rows fail the whole query. An unreachable library is reported in `library` and the
 * local rows are still returned, so planning keeps working offline with built-ins.
 * A local copy of a library workout yields to the library row, which carries calibration.
 */
export const readWorkoutCatalogStatus =
	(reader: WorkoutReader, library?: WorkoutLibrary, readPace?: PaceSecondsReader) =>
	async (): Promise<Result<WorkoutCatalogDto>> => {
		const pace = readPace ? await readPace() : ok(null);
		if (!pace.ok) return pace;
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
			const item = toCatalogItem(workout, pace.value);
			if (!item.ok) return item;
			items.push(item.value);
		}
		if (index.ok) items.push(...index.value.map((entry) => fromLibrary(entry, pace.value)));
		return ok({
			items,
			library: index.ok ? { available: true } : { available: false, error: index.error }
		});
	};

/** Provide the read-only catalog projection used by Coaching plan and adaptation flows. */
export const readWorkoutCatalog = (
	reader: WorkoutReader,
	library?: WorkoutLibrary,
	readPace?: PaceSecondsReader
) => {
	const read = readWorkoutCatalogStatus(reader, library, readPace);
	return async (): Promise<Result<readonly WorkoutCatalogItemDto[]>> => {
		const result = await read();
		return result.ok ? ok(result.value.items) : result;
	};
};
