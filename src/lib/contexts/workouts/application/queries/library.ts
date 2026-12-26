// SPDX-License-Identifier: Apache-2.0
// The query that serves the library page: library workouts without copies, plus local workouts.
import { sportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { builtins, type CatalogEntry, type Workout } from '../../domain/model';
import type { WorkoutLibrary, WorkoutReader } from '../../domain/ports';
import { outlineOfSteps } from '../../domain/services/outline';
import type { LibraryDto, LibraryWorkoutDto } from '../dto';

/** The built-in workouts, which are listed as "Basics". */
const BASIC_IDS = new Set(builtins.map((b) => b.id));

/** Project one library index row to the page DTO. Copies are skipped by the caller. */
function fromEntry(entry: CatalogEntry, order: number): LibraryWorkoutDto {
	return {
		id: entry.id,
		sport: entry.sport,
		name: entry.name || entry.title,
		minutes: Math.round(entry.durationMin),
		load: entry.tssAtFtp === null ? null : Math.round(entry.tssAtFtp),
		emphasis: entry.emphasis,
		shape: entry.shape,
		effortSeconds: entry.effortSeconds,
		efforts: entry.efforts,
		outline: entry.outline,
		order,
		source: 'library',
		own: false
	};
}

/** Project one stored local workout to the page DTO. */
function fromLocal(workout: Workout, order: number, libraryAvailable: boolean): LibraryWorkoutDto {
	const minutes = Math.round(workout.steps.reduce((sum, s) => sum + s.minutes, 0));
	const isBasic = BASIC_IDS.has(workout.id);
	// Opened library workouts are stored too; hide them while the library is available (5.3).
	const source: LibraryWorkoutDto['source'] = isBasic
		? 'basic'
		: workout.id.startsWith('library:') && libraryAvailable
			? 'library'
			: 'own';
	// A local workout gets an outline only if every step has percent and no absolute target.
	const outline = outlineOfSteps(
		workout.steps.map((s) => ({ minutes: s.minutes, percent: s.percent, target: s.target }))
	);
	return {
		id: workout.id,
		// Built-ins and old rows are stored as `Ride`/`Run`; the page compares registry IDs.
		sport: sportId(workout.sport),
		name: workout.name,
		minutes,
		load: null,
		emphasis: null,
		shape: null,
		effortSeconds: null,
		efforts: null,
		outline,
		order,
		source,
		own: true
	};
}

/**
 * Read the library page data: library workouts (without copies) and local workouts.
 * A failing reader.list() is an err. One unreadable local row is skipped, not fatal.
 * When the library is unavailable, opened library workouts are listed as own (they still open offline).
 */
export const readLibrary =
	(reader: WorkoutReader, library?: WorkoutLibrary) => async (): Promise<Result<LibraryDto>> => {
		let workouts: readonly Workout[];
		try {
			workouts = await reader.list();
		} catch (error) {
			return err(`Cannot read your workouts: ${String(error)}`);
		}

		const indexResult = library ? await library.index() : ok([]);
		const libraryAvailable = indexResult.ok;

		// Build the library rows, skipping copies (D3: copies stay in the index but the page hides them).
		const workoutsDto: LibraryWorkoutDto[] = [];
		const copies = new Map<string, string>();
		if (indexResult.ok) {
			indexResult.value.forEach((entry, order) => {
				if (entry.copyOf) {
					copies.set(entry.id, entry.copyOf);
					return;
				}
				workoutsDto.push(fromEntry(entry, order));
			});
		}

		// Build local rows. Skip IDs that are library rows while the library is available.
		const libraryIds = new Set(indexResult.ok ? indexResult.value.map((e) => e.id) : []);
		const localDto: LibraryWorkoutDto[] = [];
		let localOrder = 0;
		for (const workout of workouts) {
			// A local copy of a library row yields to the library row.
			if (libraryAvailable && libraryIds.has(workout.id)) continue;
			try {
				localDto.push(fromLocal(workout, localOrder++, libraryAvailable));
			} catch {
				// One unreadable local row must not hide the library: skip the row.
				continue;
			}
		}

		return ok({
			workouts: workoutsDto,
			local: localDto,
			copies,
			library: libraryAvailable
				? { available: true }
				: { available: false, error: indexResult.ok ? '' : indexResult.error }
		});
	};
