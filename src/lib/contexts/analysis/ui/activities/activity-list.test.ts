// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityListItemDto } from '../../application/queries/activity-calendar';
import {
	LIST_START,
	NO_FILTERS,
	PAGE_ROWS,
	activeFilterCount,
	activityTitle,
	columnTotals,
	drawMore,
	filterActivities,
	formatCell,
	rowsDrawn,
	rowsShown,
	sortActivities,
	visibleColumns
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

	it('excludes an undated activity from a day range', () => {
		const undated = item('undated', { recordedAt: null });
		expect(filterActivities([undated], { ...NO_FILTERS, from: '2026-05-02' }, dayOf)).toEqual([]);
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

	it('sorts every numeric column, missing values last', () => {
		const rows = [
			item('a', {
				recordedAt: 2000,
				avgSpeedKmh: 30,
				avgHr: 150,
				avgPower: 200,
				best5sWatts: 900,
				best5sWattsPerKg: 4.5
			}),
			item('b'),
			item('c', {
				recordedAt: 1000,
				avgSpeedKmh: 20,
				avgHr: 130,
				avgPower: 150,
				best5sWatts: 700,
				best5sWattsPerKg: 3.5
			})
		];
		const ids = (key: Parameters<typeof sortActivities>[1]) =>
			sortActivities(rows, key, false).map((row) => row.id);
		expect(ids('date')).toEqual(['c', 'a', 'b']);
		expect(ids('speed')).toEqual(['c', 'a', 'b']);
		expect(ids('hr')).toEqual(['c', 'a', 'b']);
		expect(ids('power')).toEqual(['c', 'a', 'b']);
		expect(ids('best5s')).toEqual(['c', 'a', 'b']);
		expect(ids('best5sKg')).toEqual(['c', 'a', 'b']);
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
		expect(formatCell('distance', 46_420).value).toBe((46.42).toLocaleString('en-GB'));
		expect(formatCell('distance', 346_000).value).toBe((346).toLocaleString('en-GB'));
		expect(formatCell('distance', 46_420, true).value).toBe((46).toLocaleString('en-GB'));
	});

	it('writes moving time as a clock, and hours in totals', () => {
		expect(formatCell('moving', 1201)).toEqual({ value: '20:01', unit: '' });
		expect(formatCell('moving', 48_740)).toEqual({ value: '13:32:20', unit: '' });
		expect(formatCell('moving', 7200, true)).toEqual({ value: '2', unit: 'h' });
	});

	it('formats every remaining column with its unit', () => {
		expect(formatCell('elevation', 1097)).toEqual({
			value: (1097).toLocaleString('en-GB'),
			unit: 'm'
		});
		expect(formatCell('speed', 32.4)).toEqual({
			value: (32.4).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
			unit: 'km/h'
		});
		expect(formatCell('hr', 150)).toEqual({ value: (150).toLocaleString('en-GB'), unit: 'bpm' });
		expect(formatCell('work', 1234)).toEqual({ value: (1234).toLocaleString('en-GB'), unit: 'kJ' });
		expect(formatCell('best5sKg', 4.5)).toEqual({
			value: (4.5).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
			unit: 'W/kg'
		});
		expect(formatCell('load', 82)).toEqual({ value: (82).toLocaleString('en-GB'), unit: '' });
		// Date and title are not numeric cells: the raw value as text.
		expect(formatCell('date', 42)).toEqual({ value: '42', unit: '' });
		expect(formatCell('title', 42)).toEqual({ value: '42', unit: '' });
	});
});

describe('columns', () => {
	it('always keeps date and title', () => {
		expect(visibleColumns(['hr']).map((column) => column.key)).toEqual(['date', 'title', 'hr']);
	});
});

describe('place in the list', () => {
	it('counts the rows shown only for the filters they were shown under', () => {
		const further = { ...LIST_START, filters: 'ride', shown: 300 };
		expect(rowsShown(further, 'ride')).toBe(300);
		expect(rowsShown(further, 'run')).toBe(PAGE_ROWS);
		expect(rowsShown(LIST_START, 'ride')).toBe(PAGE_ROWS);
	});

	it('opens with the rows that fill the screen and adds the others in steps', () => {
		expect(rowsDrawn(LIST_START, '', 800)).toBe(20);
		let place = LIST_START;
		let steps = 0;
		for (let drawn = 20; drawn < PAGE_ROWS; drawn = rowsDrawn(place, '', 800), steps++)
			place = drawMore(place, '', drawn);
		expect(rowsDrawn(place, '', 800)).toBe(PAGE_ROWS);
		expect(steps).toBe(8);
	});

	it('draws a place Back returns to in full, and starts over under other filters', () => {
		const before = { ...LIST_START, filters: 'ride', shown: 300, drawn: 300 };
		expect(rowsDrawn(before, 'ride', 800)).toBe(300);
		expect(rowsDrawn(before, 'run', 800)).toBe(20);
		expect(drawMore(before, 'run', 20)).toMatchObject({ filters: 'run', shown: 100, drawn: 30 });
	});
});
