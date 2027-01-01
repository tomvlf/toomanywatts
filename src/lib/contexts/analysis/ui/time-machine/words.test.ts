// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import type { Figure } from '../../application/queries/time-machine';
import {
	dateText,
	gapText,
	monthNames,
	outputText,
	placeText,
	rows,
	thanText,
	thenText,
	timeText
} from './words';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

it('names each month of the hill once', () => {
	expect(monthNames(day('2025-12-31'), 365)).toHaveLength(12);
	expect(monthNames(day('2026-08-01'), 85).map(({ name }) => name)).toEqual([
		'August',
		'September',
		'October'
	]);
});

it('names the other day', () => {
	const today = day('2026-12-25');
	expect(thenText(day('2025-12-25'), today)).toBe('A year ago');
	expect(thenText(day('2026-03-01'), today)).toBe('1 March');
	expect(dateText(day('2026-03-14'), true)).toBe('14 March 2026');
});

it('writes times', () => {
	expect([5, 65, 3599.6, 5649].map(timeText)).toEqual(['0:05', '1:05', '1:00:00', '1:34:09']);
	expect(timeText(null)).toBe('--');
});

describe('the numbers', () => {
	const ride = (values: (number | null)[], todaysWeight = false): Figure[] => [
		{ kind: 'fitness', value: values[0]! },
		{ kind: 'hours', value: values[1]! },
		{ kind: 'threshold', value: values[2]! },
		{ kind: 'perKg', value: values[3]!, todaysWeight },
		{ kind: 'best', seconds: 5, value: values[4]! },
		{ kind: 'best', seconds: 60, value: values[5]! }
	];
	it('reads each value and says who won', () => {
		const list = rows(
			ride([50.2, 6.84, 255, 3.512, 845, null]),
			ride([49.8, 4.1, 260, 3.514, 802, 450]),
			'watts'
		);
		expect(list.map(({ name, now, then, won }) => [name, now, then, won])).toEqual([
			// Two values that read the same are level.
			['Fitness', '50', '50', null],
			['Hours a week', '6.8', '4.1', 'now'],
			['FTP', '255', '260', 'then'],
			['W per kg', '3.51', '3.51', null],
			['Sprint', '845', '802', 'now'],
			['1 min', '--', '450', null]
		]);
		expect(list.at(-1)!.by).toBe(0);
		expect(list[1]!.by).toBe(20);
	});
	it('says when the other day borrows today’s weight', () => {
		const now = ride([50, 7, 255, 3.51, 845, 450]);
		const then = ride([40, 5, 240, 3.31, 800, 430], true);
		expect(rows(now, then, 'watts')[3]).toMatchObject({ name: 'W per today’s kg', won: 'now' });
	});
	it('shows speed as pace, where the faster one wins', () => {
		const run = (threshold: number, best: number): Figure[] => [
			{ kind: 'threshold', value: 1000 / threshold },
			{ kind: 'best', seconds: 1200, value: 1000 / best }
		];
		const list = rows(run(300, 280), run(312, 279), 'pace');
		expect(list).toMatchObject([
			{ name: 'Pace', now: '5:00', then: '5:12', won: 'now' },
			{ name: '20 min', now: '4:40', then: '4:39', won: 'then' }
		]);
	});
});

describe('climbs and races', () => {
	it('says what is estimated', () => {
		const place = { id: 'x', name: 'x' };
		expect(placeText({ ...place, metres: 21000, up: 1569 })).toBe('21 km, 1569 m up, estimate');
		expect(placeText({ ...place, metres: 1391, up: 128 })).toBe('1.4 km, 128 m up, estimate');
		expect(placeText({ ...place, metres: 5000, up: null })).toBe('Estimate');
	});
	it('says who is faster and by how much', () => {
		expect(gapText(100, 165.4)).toBe('+1:05');
		expect(gapText(100, 100.3)).toBe('');
		expect(gapText(null, 100)).toBe('');
	});
});

it('writes watts and paces', () => {
	expect(outputText(261.6, 'watts')).toBe('262 W');
	expect(outputText(1000 / 290, 'pace')).toBe('4:50 /km');
	expect(outputText(null, 'watts')).toBe('--');
});

it('tells June and July apart in French', () => {
	setLocale('fr');
	try {
		expect(monthNames(day('2026-06-01'), 60).map(({ short }) => short)).toEqual(['juin', 'juil.']);
		expect(thanText(day('2026-07-14'), day('2026-12-31'))).toBe('14 juil.');
	} finally {
		setLocale('en');
	}
});
