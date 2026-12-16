// SPDX-License-Identifier: Apache-2.0
import type { ClimbListFilter } from '../../application/dto';

/** Filter state for the climbs customize drawer; empty strings mean no bound was entered. */
export type ClimbFilterState = {
	search: string;
	category: 'HC' | 'Cat 1' | 'Cat 2' | 'Cat 3' | 'Cat 4' | 'all' | 'none';
	minDistance: string;
	maxDistance: string;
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

/** Count only actual narrowing filters, not the default category choice. */
export function activeFilterCount(filters: ClimbFilterState): number {
	return (
		(filters.search.trim() ? 1 : 0) +
		(filters.category !== 'all' ? 1 : 0) +
		(filters.minDistance !== '' ? 1 : 0) +
		(filters.maxDistance !== '' ? 1 : 0) +
		(filters.named !== 'all' ? 1 : 0)
	);
}

/** Convert drawer text values into finite metre and nullable-category query values. */
export function toClimbFilter(filters: ClimbFilterState): ClimbListFilter {
	const minDistanceM =
		filters.minDistance !== '' && Number.isFinite(Number(filters.minDistance))
			? Number(filters.minDistance) * 1000
			: undefined;
	const maxDistanceM =
		filters.maxDistance !== '' && Number.isFinite(Number(filters.maxDistance))
			? Number(filters.maxDistance) * 1000
			: undefined;
	return {
		...(filters.search.trim() ? { search: filters.search.trim() } : {}),
		...(filters.category !== 'all'
			? { category: filters.category === 'none' ? null : filters.category }
			: {}),
		...(minDistanceM != null && minDistanceM >= 0 ? { minDistanceM } : {}),
		...(maxDistanceM != null && maxDistanceM >= 0 ? { maxDistanceM } : {}),
		...(filters.named !== 'all' ? { named: filters.named === 'yes' } : {})
	};
}

/** Human-readable active state for the page toolbar, avoiding zero-filled assumptions. */
export function describeClimbFilters(filters: ClimbFilterState): string {
	const labels: string[] = [];
	if (filters.search.trim()) labels.push(`Name: ${filters.search.trim()}`);
	if (filters.category !== 'all') {
		labels.push(filters.category === 'none' ? 'Uncategorized' : filters.category);
	}
	if (filters.minDistance !== '') labels.push(`from ${filters.minDistance} km`);
	if (filters.maxDistance !== '') labels.push(`up to ${filters.maxDistance} km`);
	if (filters.named !== 'all') labels.push(filters.named === 'yes' ? 'Named' : 'Unnamed');
	return labels.length ? labels.join(' · ') : 'All climbs';
}
