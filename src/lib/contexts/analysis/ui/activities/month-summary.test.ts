// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { periodAt, type ActivityListItemDto } from '../../application/queries/activity-calendar';
import { formatClimb, formatKm, formatSpan, periodSummary, yearSummary } from './month-summary';

const item = (
	id: string,
	day: string,
	extra: Partial<ActivityListItemDto> = {}
): ActivityListItemDto => ({
	id,
	name: null,
	sport: 'ride',
	sportLabel: 'Ride',
	kind: null,
	kindLabel: 'Ride',
	recordedAt: Date.parse(`${day}T12:00:00Z`),
	// As the activity list reads it: moving time when that was measured.
	durationMinutes: extra.movingSeconds == null ? null : extra.movingSeconds / 60,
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

describe('yearSummary', () => {
	const ride = { distanceM: 40_000, movingSeconds: 3600, elevationGainM: 300, tss: 50 };
	const items = [
		item('a', '2026-03-02', ride),
		item('b', '2026-03-02', {
			...ride,
			kind: 'indoor',
			kindLabel: 'Indoor ride',
			movingSeconds: 10_800
		}),
		item('c', '2026-03-20', { distanceM: 10_000 }),
		item('sim', '2026-03-21', { ...ride, simulated: true }),
		item('old', '2025-12-31', ride),
		item('undated', '2026-03-03', { ...ride, recordedAt: null })
	];

	it('sums each month and the year, counting values an activity lacks as missing', () => {
		const summary = yearSummary(items, 2026, '2026-12-18', dayOf);
		expect(summary.totals.activities).toBe(3);
		expect(summary.totals.distanceM).toEqual({ sum: 90_000, missing: 0 });
		expect(summary.totals.tss).toEqual({ sum: 100, missing: 1 });
		const march = summary.months.find((month) => month.first === '2026-03-01')!;
		expect(march.totals.movingSeconds).toEqual({ sum: 14_400, missing: 1 });
		expect(march.activeCount).toBe(2);
		expect(march.activeDays).toHaveLength(31);
		expect(march.activeDays[1]).toBe(true);
		expect(march.activeDays[20]).toBe(false);
	});

	it('splits a month by kind, largest moving time first, with its share', () => {
		const march = yearSummary(items, 2026, '2026-12-18', dayOf).months.find(
			(month) => month.first === '2026-03-01'
		)!;
		expect(march.kinds.map((kind) => [kind.label, kind.totals.activities, kind.share])).toEqual([
			['Indoor ride', 1, 0.75],
			['Ride', 2, 0.25]
		]);
	});

	it('lists months newest first and stops at the current month', () => {
		const current = yearSummary(items, 2026, '2026-04-10', dayOf);
		expect(current.months.map((month) => month.first)).toEqual([
			'2026-04-01',
			'2026-03-01',
			'2026-02-01',
			'2026-01-01'
		]);
		expect(current.months[0].totals.distanceM.sum).toBeNull();
		expect(current.months[2].activeDays).toHaveLength(28);
		expect(yearSummary(items, 2025, '2026-04-10', dayOf).months).toHaveLength(12);
		expect(yearSummary(items, 2027, '2026-04-10', dayOf).months).toHaveLength(0);
	});

	it('has no share when no activity of the month measured moving time', () => {
		const month = yearSummary([item('x', '2026-01-05')], 2026, '2026-01-31', dayOf).months[0];
		expect(month.kinds[0].share).toBeNull();
	});
});

describe('periodSummary', () => {
	it('sums a week over New Year, leaving simulations and undated activities out', () => {
		const week = periodAt('week', '2027-01-01'); // 2026-12-28 to 2027-01-03
		const items = [
			item('a', '2026-12-30', { movingSeconds: 3600, distanceM: 30_000, tss: 40 }),
			item('b', '2027-01-02', { durationMinutes: 45, distanceM: 20_000 }),
			item('sim', '2026-12-31', { movingSeconds: 7200, simulated: true }),
			item('undated', '2026-12-29', { movingSeconds: 1800, recordedAt: null }),
			item('outside', '2026-12-20', { movingSeconds: 9999 })
		];
		const summary = periodSummary(items, week, dayOf);
		expect(summary.totals.activities).toBe(2);
		expect(summary.totals.movingSeconds).toEqual({ sum: (60 + 45) * 60, missing: 0 });
		expect(summary.totals.distanceM).toEqual({ sum: 50_000, missing: 0 });
		expect(summary.totals.tss).toEqual({ sum: 40, missing: 1 });
		expect(summary.activeDays.size).toBe(2);
		expect(summary.activeDays.has('2026-12-30')).toBe(true);
		expect(summary.activeDays.has('2027-01-02')).toBe(true);
	});

	it('counts distance as missing for an outdoor ride but not for an indoor one', () => {
		const month = periodAt('month', '2026-06-15');
		const items = [
			item('outdoor', '2026-06-10', { sport: 'ride', kind: null, distanceM: null }),
			item('indoor', '2026-06-11', { sport: 'ride', kind: 'indoor', distanceM: null }),
			item('run', '2026-06-12', { sport: 'run', kind: null, distanceM: null })
		];
		const summary = periodSummary(items, month, dayOf);
		// Outdoor ride and run expect distance; indoor ride does not.
		expect(summary.totals.distanceM).toEqual({ sum: null, missing: 2 });
		expect(summary.totals.elevationGainM).toEqual({ sum: null, missing: 2 });
	});

	it('sums a present distance even for an indoor activity', () => {
		const month = periodAt('month', '2026-06-15');
		const items = [
			item('indoor', '2026-06-10', {
				sport: 'ride',
				kind: 'indoor',
				distanceM: 25_000,
				elevationGainM: 0
			})
		];
		const summary = periodSummary(items, month, dayOf);
		expect(summary.totals.distanceM).toEqual({ sum: 25_000, missing: 0 });
		expect(summary.totals.elevationGainM).toEqual({ sum: 0, missing: 0 });
	});

	it('returns null, not 0, when nothing was measured', () => {
		const week = periodAt('week', '2026-06-15');
		const items = [
			item('x', '2026-06-16', {
				distanceM: null,
				movingSeconds: null,
				durationMinutes: null,
				tss: null
			})
		];
		const summary = periodSummary(items, week, dayOf);
		expect(summary.totals.activities).toBe(1);
		expect(summary.totals.distanceM.sum).toBeNull();
		expect(summary.totals.movingSeconds.sum).toBeNull();
		expect(summary.totals.elevationGainM.sum).toBeNull();
		expect(summary.totals.tss.sum).toBeNull();
	});

	it('splits by kind with shares of the D2 time', () => {
		const month = periodAt('month', '2026-06-15');
		const items = [
			item('a', '2026-06-10', { kindLabel: 'Ride', movingSeconds: 3600 }),
			item('b', '2026-06-11', { kindLabel: 'Indoor ride', kind: 'indoor', durationMinutes: 90 }),
			item('c', '2026-06-12', { kindLabel: 'Ride', movingSeconds: 1800 })
		];
		const summary = periodSummary(items, month, dayOf);
		// Total time: 60 + 90 + 30 = 180 min = 10800 s
		expect(summary.totals.movingSeconds.sum).toBe(10_800);
		// Ride: 60+30=90 min over 2 activities; Indoor ride: 90 min over 1. Equal time,
		// so the tiebreak is activity count: Ride first.
		expect(summary.kinds.map((k) => [k.label, k.share])).toEqual([
			['Ride', 90 / 180],
			['Indoor ride', 90 / 180]
		]);
	});

	it('returns empty totals for a period with no activities', () => {
		const year = periodAt('year', '2020-06-15');
		const summary = periodSummary([], year, dayOf);
		expect(summary.totals.activities).toBe(0);
		expect(summary.totals.movingSeconds.sum).toBeNull();
		expect(summary.activeDays.size).toBe(0);
		expect(summary.kinds).toEqual([]);
	});
});

describe('formatting', () => {
	it('writes missing values as --', () => {
		expect(formatKm(null)).toBe('--');
		expect(formatClimb(null)).toBe('--');
		expect(formatSpan(null)).toBe('--');
	});

	it('writes a time in hours and minutes', () => {
		expect(formatSpan(45 * 60)).toBe('45 min');
		expect(formatSpan(22 * 3600 + 2 * 60)).toBe('22 h 02');
		expect(formatSpan(33 * 3600 + 37 * 60)).toBe('33 h 37');
		expect(formatKm(737_400)).toBe('737');
	});
});
