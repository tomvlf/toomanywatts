// SPDX-License-Identifier: Apache-2.0
import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { Difficulty } from '../application/dto';

/**
 * The catalog page's filter settings as its customize drawer edits them: select values as
 * strings, empty meaning "any". Sport is always chosen; the rest narrow the list.
 */
export interface CatalogFilterState {
	sport: SportId;
	difficulty: '' | Difficulty;
	maxDuration: '' | `${number}`;
}

/** The library filters before the athlete changes any. */
export const defaultCatalogFilters: CatalogFilterState = {
	sport: 'ride',
	difficulty: '',
	maxDuration: ''
};

/** The plural a summary names a sport by, e.g. "Rides"; an unknown ID is shown as is. */
const sportPlural = (sport: SportId, registry?: SportRegistry) => {
	const found = getSport(sport, registry);
	return found.ok ? `${found.value.label}s` : sport;
};

const difficultyLabels: Record<Difficulty, string> = {
	easy: 'Easy',
	moderate: 'Moderate',
	hard: 'Hard'
};

/** How many narrowing filters are set, beyond the always-chosen sport. */
export function activeFilterCount(state: CatalogFilterState): number {
	return (state.difficulty ? 1 : 0) + (state.maxDuration ? 1 : 0);
}

/** Format a duration cap in minutes as the drawer's options name it. */
export function formatDurationCap(minutes: number): string {
	if (minutes % 60 === 0 && minutes >= 120) return `${minutes / 60} hours`;
	return `${minutes} min`;
}

/** One-line summary for the drawer's opener, e.g. "Rides · Hard · up to 60 min". */
export function describeFilters(state: CatalogFilterState, registry?: SportRegistry): string {
	const parts: string[] = [sportPlural(state.sport, registry)];
	if (state.difficulty) parts.push(difficultyLabels[state.difficulty]);
	if (state.maxDuration) parts.push(`up to ${formatDurationCap(Number(state.maxDuration))}`);
	return parts.join(' · ');
}

/** The `ListCatalog` filter for these settings; unset filters are left out, never zeroed. */
export function toCatalogFilter(state: CatalogFilterState): {
	sport: SportId;
	difficulty?: Difficulty;
	maxDuration?: number;
} {
	return {
		sport: state.sport,
		...(state.difficulty && { difficulty: state.difficulty }),
		...(state.maxDuration && { maxDuration: Number(state.maxDuration) })
	};
}
