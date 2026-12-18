// SPDX-License-Identifier: Apache-2.0
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Difficulty, Emphasis } from '../../domain/model';
import type { WorkoutLibrary, WorkoutReader } from '../../domain/ports';
import type { WorkoutCatalogDto } from '../dto';
import { readWorkoutCatalogStatus } from '../queries/workout-catalog';

/** How to narrow the workout library. */
export type CatalogFilter = Readonly<{
	sport: SportId;
	difficulty?: Difficulty;
	emphasis?: Emphasis;
	minDuration?: number;
	maxDuration?: number;
	/** Sort by closeness to this load; rows without a calibrated estimate sort last. */
	targetTss?: number;
}>;

const valid = (value: number | undefined) =>
	value === undefined || (Number.isFinite(value) && value >= 0);

/**
 * Filter the merged local and library catalog. A requested difficulty or emphasis never
 * matches an unclassified workout. Order is deterministic: target-load distance, then ID.
 */
export const ListCatalog =
	(reader: WorkoutReader, library?: WorkoutLibrary) =>
	async (filter: CatalogFilter): Promise<Result<WorkoutCatalogDto>> => {
		const { minDuration, maxDuration, targetTss } = filter;
		if (!valid(minDuration) || !valid(maxDuration) || !valid(targetTss))
			return err('Catalog filters must be finite, non-negative numbers.');
		if (minDuration !== undefined && maxDuration !== undefined && minDuration > maxDuration)
			return err('Minimum duration cannot exceed maximum duration.');
		const catalog = await readWorkoutCatalogStatus(reader, library)();
		if (!catalog.ok) return catalog;
		const sport = sportId(filter.sport);
		const items = catalog.value.items.filter(
			(item) =>
				sportId(item.sport) === sport &&
				(filter.difficulty === undefined || item.difficulty === filter.difficulty) &&
				(filter.emphasis === undefined || item.emphasis === filter.emphasis) &&
				(minDuration === undefined || item.minutes >= minDuration) &&
				(maxDuration === undefined || item.minutes <= maxDuration)
		);
		if (targetTss !== undefined) {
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
