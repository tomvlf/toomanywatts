// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	activeFilterCount,
	defaultCatalogFilters,
	describeFilters,
	formatDurationCap,
	toCatalogFilter
} from './catalog-filters';

it('counts only narrowing filters, never the always-chosen sport', () => {
	expect(activeFilterCount(defaultCatalogFilters)).toBe(0);
	expect(activeFilterCount({ sport: 'run', difficulty: '', maxDuration: '' })).toBe(0);
	expect(activeFilterCount({ sport: 'ride', difficulty: 'hard', maxDuration: '' })).toBe(1);
	expect(activeFilterCount({ sport: 'ride', difficulty: 'easy', maxDuration: '60' })).toBe(2);
});

it('summarises the settings in the order the drawer lists them', () => {
	expect(describeFilters(defaultCatalogFilters)).toBe('Rides');
	expect(describeFilters({ sport: 'run', difficulty: 'moderate', maxDuration: '' })).toBe(
		'Runs · Moderate'
	);
	expect(describeFilters({ sport: 'ride', difficulty: 'hard', maxDuration: '60' })).toBe(
		'Rides · Hard · up to 60 min'
	);
	expect(describeFilters({ sport: 'ride', difficulty: '', maxDuration: '120' })).toBe(
		'Rides · up to 2 hours'
	);
});

it('names duration caps as the drawer options do', () => {
	expect(formatDurationCap(45)).toBe('45 min');
	expect(formatDurationCap(60)).toBe('60 min');
	expect(formatDurationCap(90)).toBe('90 min');
	expect(formatDurationCap(120)).toBe('2 hours');
});

it('leaves unset filters out of the query instead of sending zero', () => {
	expect(toCatalogFilter(defaultCatalogFilters)).toStrictEqual({ sport: 'ride' });
	expect(toCatalogFilter({ sport: 'run', difficulty: 'easy', maxDuration: '90' })).toStrictEqual({
		sport: 'run',
		difficulty: 'easy',
		maxDuration: 90
	});
});
