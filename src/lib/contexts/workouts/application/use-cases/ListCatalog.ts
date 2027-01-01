// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the workouts that match some wishes.
 */

import { sportId, type SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Difficulty, Emphasis } from '../../domain/model';
import type { WorkoutLibrary, WorkoutReader } from '../../domain/ports';
import type { PaceSecondsReader } from '../../domain/services/distance';
import type { WorkoutCatalogDto } from '../dto';
import { readWorkoutCatalogStatus } from '../queries/workout-catalog';

/** How to narrow the workout library. */
export type CatalogFilter = Readonly<{
	/** Only this sport. */
	sport: SportId;
	/** Only this hard; missing means any. */
	difficulty?: Difficulty;
	/** Only this kind of effort; missing means any. */
	emphasis?: Emphasis;
	/** At least so many minutes. */
	minDuration?: number;
	/** At most so many minutes. */
	maxDuration?: number;
	/** Sort by closeness to this load; rows without a calibrated estimate sort last. */
	targetTss?: number;
}>;

/** Whether a wish is missing or a sensible number. */
const valid = (value: number | undefined) =>
	value === undefined || (Number.isFinite(value) && value >= 0);

/**
 * Filter the merged local and library catalog. A requested difficulty or emphasis never
 * matches an unclassified workout. Order is deterministic: target-load distance, then ID.
 */
export const ListCatalog =
	(reader: WorkoutReader, library?: WorkoutLibrary, readPace?: PaceSecondsReader) =>
	async (filter: CatalogFilter): Promise<Result<WorkoutCatalogDto>> => {
		const { minDuration, maxDuration, targetTss } = filter;
		if (!valid(minDuration) || !valid(maxDuration) || !valid(targetTss))
			return err('Catalog filters must be finite, non-negative numbers.');
		if (minDuration !== undefined && maxDuration !== undefined && minDuration > maxDuration)
			return err('Minimum duration cannot exceed maximum duration.');
		const catalog = await readWorkoutCatalogStatus(reader, library, readPace)();
		if (!catalog.ok) return catalog;
		const sport = sportId(filter.sport);
		const items = catalog.value.items.filter(
			(item) =>
				sportId(item.sport) === sport &&
				(filter.difficulty === undefined || item.difficulty === filter.difficulty) &&
				(filter.emphasis === undefined || item.emphasis === filter.emphasis) &&
				(item.minutes !== null || (minDuration === undefined && maxDuration === undefined)) &&
				(minDuration === undefined || (item.minutes !== null && item.minutes >= minDuration)) &&
				(maxDuration === undefined || (item.minutes !== null && item.minutes <= maxDuration))
		);
		if (targetTss !== undefined) {
			/** How far the training load is from the wished load; unknown loads come last. */
			const distance = (tss: number | null) =>
				tss === null ? Number.POSITIVE_INFINITY : Math.abs(tss - targetTss);
			items.sort(
				(a, b) =>
					distance(a.estimatedTss) - distance(b.estimatedTss) ||
					(a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
			);
		}
		return ok({ items, library: catalog.value.library });
	};
