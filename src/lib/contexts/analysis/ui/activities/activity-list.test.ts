// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityListItemDto } from '../../application/queries/activity-calendar';
import {
	NO_FILTERS,
	activeFilterCount,
	activityTitle,
	clock,
	columnTotals,
	filterActivities,
	formatCell,
	parseColumns,
	sortActivities,
	visibleColumns,
	DEFAULT_COLUMNS
} from './activity-list';

const item = (id: string, extra: Partial<ActivityListItemDto> = {}): ActivityListItemDto => ({
	id,
	name: null,
	sport: 'ride',
	sportLabel: 'Ride',
	kind: null,
	kindLabel: 'Ride',
	recordedAt: Date.parse('2026-05-16T08:00:00Z'),
	durationMinutes: null,
	tss: null,
	loadMethod: null,
	loadGap: null,
	simulated: false,
	distanceM: null,
	movingSeconds: null,
	elevationGainM: null,
	avgSpeedKmh: null,
	avgHr: null,
	avgPower: null,
	workKj: null,
	best5sWatts: null,
	best5sWattsPerKg: null,
	...extra
});
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

describe('filterActivities', () => {
	const items = [
		item('long', { name: 'Toertje van West-Vlaanderen', distanceM: 346_000, elevationGainM: 1097 }),
		item('commute', { name: 'Commute', distanceM: 5_210, elevationGainM: 27 }),
		item('run', {
			sport: 'run',
			sportLabel: 'Run',
			recordedAt: Date.parse('2026-05-01T07:00:00Z')
		})
	];
	const ids = (filters: Partial<typeof NO_FILTERS>) =>
		filterActivities(items, { ...NO_FILTERS, ...filters }, dayOf).map((row) => row.id);

	it('searches every word in the title and sport, ignoring case', () => {
		expect(ids({ search: 'west TOERTJE' })).toEqual(['long']);
		expect(ids({ search: 'run' })).toEqual(['run']);
		expect(ids({ search: '  ' })).toEqual(['long', 'commute', 'run']);
	});

	it('finds an activity by its kind', () => {
		const gravel = item('gravel', { kind: 'gravel', kindLabel: 'Gravel ride' });
		expect(
			filterActivities([gravel, ...items], { ...NO_FILTERS, search: 'gravel' }, dayOf).map(
				(row) => row.id
			)
		).toEqual(['gravel']);
		expect(activityTitle(gravel)).toBe('Gravel ride');
	});

	it('keeps an inclusive day range', () => {
		expect(ids({ from: '2026-05-02' })).toEqual(['long', 'commute']);
		expect(ids({ to: '2026-05-01' })).toEqual(['run']);
	});

	it('excludes an activity whose filtered value is unknown', () => {
		expect(ids({ minKm: 5 })).toEqual(['long', 'commute']);
		expect(ids({ maxKm: 10 })).toEqual(['commute']);
		expect(ids({ minElevation: 100 })).toEqual(['long']);
	});

	it('counts active filters', () => {
		expect(activeFilterCount(NO_FILTERS)).toBe(0);
		expect(activeFilterCount({ ...NO_FILTERS, search: 'x', minKm: 0 })).toBe(2);
	});
});

describe('sortActivities', () => {
	const items = [
		item('a', { distanceM: 10 }),
		item('b'),
		item('c', { distanceM: 30, name: 'alpha' })
	];

	it('sorts both ways with missing values last', () => {
		expect(sortActivities(items, 'distance', true).map((row) => row.id)).toEqual(['c', 'a', 'b']);
		expect(sortActivities(items, 'distance', false).map((row) => row.id)).toEqual(['a', 'c', 'b']);
	});

	it('sorts titles alphabetically, untitled ones by their sport', () => {
		expect(sortActivities(items, 'title', false).map(activityTitle)).toEqual([
			'alpha',
			'Ride',
			'Ride'
		]);
	});
});

it('totals only measured values of real activities', () => {
	const totals = columnTotals([
		item('a', { distanceM: 1000, movingSeconds: 60 }),
		item('b', { distanceM: 2000 }),
		item('sim', { distanceM: 9000, simulated: true })
	]);
	expect(totals.distance).toEqual({ sum: 3000, counted: 2 });
	expect(totals.moving).toEqual({ sum: 60, counted: 1 });
	expect(totals.work).toEqual({ sum: null, counted: 0 });
	expect(totals).not.toHaveProperty('speed');
});

describe('formatting', () => {
	it('shows -- for a missing value, never zero', () => {
		expect(formatCell('hr', null)).toEqual({ value: '--', unit: '' });
		expect(formatCell('power', 0)).toEqual({ value: '0', unit: 'W' });
	});

	it('keeps more precision for short distances than long ones and totals', () => {
		expect(formatCell('distance', 46_420).value).toBe((46.42).toLocaleString());
		expect(formatCell('distance', 346_000).value).toBe((346).toLocaleString());
		expect(formatCell('distance', 46_420, true).value).toBe((46).toLocaleString());
	});

	it('writes moving time as a clock, and hours in totals', () => {
		expect(clock(1201)).toBe('20:01');
		expect(clock(48_740)).toBe('13:32:20');
		expect(formatCell('moving', 7200, true)).toEqual({ value: '2', unit: 'h' });
	});
});

describe('columns', () => {
	it('always keeps date and title', () => {
		expect(visibleColumns(['hr']).map((column) => column.key)).toEqual(['date', 'title', 'hr']);
	});

	it('reads a stored choice and falls back to the default', () => {
		expect(parseColumns('["hr","bogus"]')).toEqual(['hr']);
		expect(parseColumns('not json')).toEqual([...DEFAULT_COLUMNS]);
		expect(parseColumns(null)).toEqual([...DEFAULT_COLUMNS]);
		expect(parseColumns('{}')).toEqual([...DEFAULT_COLUMNS]);
	});
});
