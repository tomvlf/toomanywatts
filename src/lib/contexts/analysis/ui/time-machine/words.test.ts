// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Figure } from '../../application/queries/time-machine';
import {
	bandName,
	bandText,
	clock,
	dateText,
	effortAt,
	gapText,
	holdText,
	placeText,
	raceText,
	rows,
	thenText,
	timeText
} from './words';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

it('names the other day', () => {
	const today = day('2026-12-25');
	expect(thenText(day('2025-12-25'), today)).toBe('A year ago');
	expect(thenText(day('2026-03-01'), today)).toBe('1 March');
	expect(dateText(day('2026-03-14'), true)).toBe('14 March 2026');
});

it('writes times', () => {
	expect([5, 65, 3599.6, 5649].map(clock)).toEqual(['0:05', '1:05', '1:00:00', '1:34:09']);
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
		expect(raceText(100, 165, 'A year ago')).toBe('Today is 1:05 faster');
		expect(raceText(165, 100, 'A year ago')).toBe('A year ago is 1:05 faster');
		expect(raceText(100, 100, 'A year ago')).toBe('Equally fast');
		expect(raceText(100, null, 'A year ago')).toBe('');
	});
});

describe('how long', () => {
	const about = (seconds: number) => holdText({ kind: 'about', seconds });
	it('gets coarser as it gets longer', () => {
		expect([0.4, 45, 59.7, 750, 584, 590, 5369, 5400, 6000, 14_400].map(about)).toEqual([
			'1 s',
			'45 s',
			'1 min',
			'13 min',
			'9.5 min',
			'10 min',
			'89 min',
			'1 h 30',
			'1 h 40',
			'4 h'
		]);
	});
	it('says where the curve ends', () => {
		expect(holdText({ kind: 'over', seconds: 14_400 })).toBe('4 h +');
		expect(holdText({ kind: 'over', seconds: 300 })).toBe('5 min +');
		expect(holdText({ kind: 'under', seconds: 5 })).toBe('< 5 s');
		expect(holdText(null)).toBe('--');
	});
	it('names seven bands and their ranges', () => {
		expect([0, 6].map(bandName)).toEqual(['Very easy', 'Sprint']);
		const zone = (low: number | null, high: number | null) => ({ id: '1', name: '', low, high });
		expect(bandText(zone(null, 139), 'watts')).toBe('up to 139');
		expect(bandText(zone(140, 193), 'watts')).toBe('140–193');
		expect(bandText(zone(385, null), 'watts')).toBe('385 and up');
		expect(bandText(zone(null, 387), 'pace')).toBe('6:27 or slower');
		expect(bandText(zone(387, 342), 'pace')).toBe('5:42–6:27');
		expect(bandText(zone(270, null), 'pace')).toBe('4:30 or faster');
	});
	it('reads an effort from the scale', () => {
		const scale = { zones: [], edges: [70, 140, 194] };
		expect(effortAt(scale, 0, 'watts')).toEqual({ band: 0, output: 70, text: '70 W' });
		expect(effortAt(scale, 0.75, 'watts')).toEqual({ band: 1, output: 167, text: '167 W' });
		expect(effortAt(scale, 1, 'watts')).toMatchObject({ band: 1, output: 194 });
		expect(effortAt({ zones: [], edges: [2, 4] }, 1, 'pace').text).toBe('4:10 /km');
	});
});
