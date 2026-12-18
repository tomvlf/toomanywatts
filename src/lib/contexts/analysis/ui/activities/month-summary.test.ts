// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityListItemDto } from '../../application/queries/activity-calendar';
import { formatClimb, formatKm, formatSpan, yearSummary } from './month-summary';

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

describe('formatting', () => {
	it('writes missing values as --', () => {
		expect(formatKm(null)).toBe('--');
		expect(formatClimb(null)).toBe('--');
		expect(formatSpan(null)).toBe('--');
	});

	it('writes spans in days, hours and minutes', () => {
		expect(formatSpan(45 * 60)).toBe('45m');
		expect(formatSpan(22 * 3600 + 2 * 60)).toBe('22h 2m');
		expect(formatSpan(33 * 3600 + 37 * 60)).toBe('1d 9h 37m');
		expect(formatKm(737_400)).toBe((737).toLocaleString());
	});
});
