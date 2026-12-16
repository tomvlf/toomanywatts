// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	activeFilterCount,
	defaultClimbFilters,
	describeClimbFilters,
	toClimbFilter
} from './climb-filters';

describe('climb overview filters', () => {
	it('counts only drawer values that narrow the local list', () => {
		expect(activeFilterCount(defaultClimbFilters)).toBe(0);
		expect(
			activeFilterCount({
				search: 'Alpe',
				category: 'Cat 1',
				minDistance: '5',
				maxDistance: '',
				named: 'all'
			})
		).toBe(3);
	});

	it('converts kilometre bounds to metres and uncategorized to a null category', () => {
		expect(
			toClimbFilter({
				search: '  ridge ',
				category: 'none',
				minDistance: '2.5',
				maxDistance: '12',
				named: 'all'
			})
		).toEqual({
			search: 'ridge',
			category: null,
			minDistanceM: 2500,
			maxDistanceM: 12000
		});
		expect(toClimbFilter(defaultClimbFilters)).toEqual({});
	});

	it('names active drawer choices without implying a result is present', () => {
		expect(describeClimbFilters(defaultClimbFilters)).toBe('All climbs');
		expect(
			describeClimbFilters({
				search: 'ridge',
				category: 'HC',
				minDistance: '3',
				maxDistance: '',
				named: 'all'
			})
		).toBe('Name: ridge · HC · from 3 km');
	});
});
