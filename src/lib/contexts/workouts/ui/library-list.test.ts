// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { WorkoutCatalogItemDto } from '../application/dto';
import {
	activeLibraryFilterCount,
	defaultLibraryFilters,
	describeLibraryFilters,
	filterLibraryItems
} from './library-list';

const ride = (over: Partial<WorkoutCatalogItemDto>): WorkoutCatalogItemDto => ({
	id: 'ride-a',
	sport: 'ride',
	title: 'Dijon',
	minutes: 57,
	trainingIntensity: 'hard',
	estimatedTss: 82,
	if: 0.95,
	loadMethod: 'powerTSS',
	difficulty: 'hard',
	emphasis: 'vo2',
	source: 'library',
	...over
});

describe('library list', () => {
	it('counts and describes actual narrowing fields', () => {
		expect(activeLibraryFilterCount(defaultLibraryFilters)).toBe(0);
		const state = {
			...defaultLibraryFilters,
			search: 'dijon',
			category: 'vo2' as const,
			sport: 'ride' as const,
			difficulty: 'hard' as const
		};
		expect(activeLibraryFilterCount(state)).toBe(4);
		expect(describeLibraryFilters(state)).toBe('Rides · VO2 max · Hard · Name: dijon');
	});

	it('filters by keyword, category, source, sport, difficulty and duration', () => {
		const items = [
			ride({}),
			ride({ id: 'run-a', sport: 'run', title: 'Tempo run', minutes: 35, emphasis: 'tempo', difficulty: 'easy', estimatedTss: 40, source: 'library' })
		];
		expect(
			filterLibraryItems(items, {
				...defaultLibraryFilters,
				search: 'tempo',
				sport: 'run',
				difficulty: 'easy',
				category: 'tempo',
				duration: '45'
			}).map((item) => item.id)
		).toEqual(['run-a']);
	});

	it('sorts by duration and TSS with null load last', () => {
		const items = [
			ride({ id: 'long', title: 'Long', minutes: 90, estimatedTss: null, source: 'local' }),
			ride({ id: 'short', title: 'Short', minutes: 30, estimatedTss: 40 }),
			ride({ id: 'medium', title: 'Medium', minutes: 60, estimatedTss: 70 })
		];
		expect(filterLibraryItems(items, { ...defaultLibraryFilters, sort: 'duration' }).map((item) => item.id)).toEqual([
			'short',
			'medium',
			'long'
		]);
		expect(filterLibraryItems(items, { ...defaultLibraryFilters, sort: 'tss' }).map((item) => item.id)).toEqual([
			'medium',
			'short',
			'long'
		]);
	});
});
