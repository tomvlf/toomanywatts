// SPDX-License-Identifier: Apache-2.0
import type { Difficulty, Emphasis, WorkoutCatalogItemDto } from '../application/dto';

/** UI filter state for the reference-style library rail and mobile filter disclosure. */
export type LibraryFilterState = Readonly<{
	search: string;
	category: '' | Emphasis;
	type: '' | 'local' | 'library';
	sport: '' | 'ride' | 'run';
	difficulty: '' | Difficulty;
	duration: '' | '30' | '45' | '60' | '90' | '120';
	sort: 'library' | 'name' | 'duration' | 'tss';
}>;

/** Default library view: every sport, category and source in generated library order. */
export const defaultLibraryFilters: LibraryFilterState = {
	search: '',
	category: '',
	type: '',
	sport: '',
	difficulty: '',
	duration: '',
	sort: 'library'
};

const emphasisLabels: Record<Emphasis, string> = {
	recovery: 'Recovery',
	endurance: 'Endurance',
	tempo: 'Tempo',
	sweetspot: 'Sweet spot',
	threshold: 'Threshold',
	vo2: 'VO2 max',
	anaerobic: 'Anaerobic',
	test: 'Fitness test'
};

/** Count every active narrowing option for the filter summary and reset affordance. */
export function activeLibraryFilterCount(state: LibraryFilterState): number {
	return (
		(state.search.trim() ? 1 : 0) +
		(state.category ? 1 : 0) +
		(state.type ? 1 : 0) +
		(state.sport ? 1 : 0) +
		(state.difficulty ? 1 : 0) +
		(state.duration ? 1 : 0)
	);
}

/** Describe the active library view in one compact toolbar sentence. */
export function describeLibraryFilters(state: LibraryFilterState): string {
	const parts: string[] = [];
	if (state.sport) parts.push(state.sport === 'ride' ? 'Rides' : 'Runs');
	else parts.push('All sports');
	if (state.category) parts.push(emphasisLabels[state.category]);
	if (state.difficulty) parts.push(state.difficulty[0].toUpperCase() + state.difficulty.slice(1));
	if (state.type) parts.push(state.type === 'local' ? 'Local' : 'Library');
	if (state.search.trim()) parts.push(`Name: ${state.search.trim()}`);
	if (state.duration) {
		const minutes = Number(state.duration);
		parts.push(minutes === 120 ? '2 hours or less' : `up to ${minutes} min`);
	}
	return parts.join(' · ');
}

/** One duration range maps the rail option to a known catalogue minimum/maximum. */
function matchesDuration(item: WorkoutCatalogItemDto, duration: LibraryFilterState['duration']) {
	if (!duration) return true;
	if (duration === '30') return item.minutes < 30;
	if (duration === '45') return item.minutes >= 30 && item.minutes <= 45;
	if (duration === '60') return item.minutes > 45 && item.minutes <= 60;
	if (duration === '90') return item.minutes > 60 && item.minutes <= 90;
	return item.minutes > 90 && item.minutes <= 120;
}

/** Filter merged ride/run rows locally after the application projection is fetched. */
export function filterLibraryItems(
	items: readonly WorkoutCatalogItemDto[],
	state: LibraryFilterState
): readonly WorkoutCatalogItemDto[] {
	const search = state.search.trim().toLocaleLowerCase();
	const filtered = items.filter(
		(item) =>
			(!search ||
				item.title.toLocaleLowerCase().includes(search) ||
				(item.emphasis && emphasisLabels[item.emphasis].toLocaleLowerCase().includes(search))) &&
			(!state.category || item.emphasis === state.category) &&
			(!state.type || item.source === state.type) &&
			(!state.sport || item.sport === state.sport) &&
			(!state.difficulty || item.difficulty === state.difficulty) &&
			matchesDuration(item, state.duration)
	);
	return [...filtered].sort((a, b) => {
		switch (state.sort) {
			case 'name':
				return a.title.localeCompare(b.title);
			case 'duration':
				return a.minutes - b.minutes || a.title.localeCompare(b.title);
			case 'tss':
				if (a.estimatedTss == null && b.estimatedTss == null)
					return a.title.localeCompare(b.title);
				if (a.estimatedTss == null) return 1;
				if (b.estimatedTss == null) return -1;
				return b.estimatedTss - a.estimatedTss || a.title.localeCompare(b.title);
			default:
				return a.id.localeCompare(b.id) * 0 + 0;
		}
	});
}
