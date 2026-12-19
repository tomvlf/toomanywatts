// SPDX-License-Identifier: Apache-2.0
import type { ClimbListFilter } from '../../application/dto';

/**
 * A distance bound in km as the drawer holds it: Svelte binds a number input as a number,
 * or null once cleared; an empty string or null means no bound was entered.
 */
export type DistanceInput = string | number | null;

/** Filter state for the climbs customize drawer. */
export type ClimbFilterState = {
	search: string;
	category: 'HC' | 'Cat 1' | 'Cat 2' | 'Cat 3' | 'Cat 4' | 'all' | 'none';
	minDistance: DistanceInput;
	maxDistance: DistanceInput;
	named: 'all' | 'yes' | 'no';
};

/** Initial drawer state: one local list, no narrowing filters. */
export const defaultClimbFilters: ClimbFilterState = {
	search: '',
	category: 'all',
	minDistance: '',
	maxDistance: '',
	named: 'all'
};

/** Kilometres of an entered, finite, non-negative bound; null when there is none. */
export function distanceKm(input: DistanceInput): number | null {
	if (input === null || input === '') return null;
	const km = Number(input);
	return Number.isFinite(km) && km >= 0 ? km : null;
}

/** Count only actual narrowing filters, not the default category choice. */
export function activeFilterCount(filters: ClimbFilterState): number {
	return (
		(filters.search.trim() ? 1 : 0) +
		(filters.category !== 'all' ? 1 : 0) +
		(distanceKm(filters.minDistance) != null ? 1 : 0) +
		(distanceKm(filters.maxDistance) != null ? 1 : 0) +
		(filters.named !== 'all' ? 1 : 0)
	);
}

/** Convert drawer text values into finite metre and nullable-category query values. */
export function toClimbFilter(filters: ClimbFilterState): ClimbListFilter {
	const minKm = distanceKm(filters.minDistance);
	const maxKm = distanceKm(filters.maxDistance);
	return {
		...(filters.search.trim() ? { search: filters.search.trim() } : {}),
		...(filters.category !== 'all'
			? { category: filters.category === 'none' ? null : filters.category }
			: {}),
		...(minKm != null ? { minDistanceM: minKm * 1000 } : {}),
		...(maxKm != null ? { maxDistanceM: maxKm * 1000 } : {}),
		...(filters.named !== 'all' ? { named: filters.named === 'yes' } : {})
	};
}
