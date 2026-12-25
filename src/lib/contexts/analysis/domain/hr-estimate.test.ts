// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { HrPowerPoint, Observation } from './model';
import {
	estimateFromBestHr,
	estimateHrAtFtp,
	estimateHrAtPace,
	steadyHrSpeed,
	steadyHrPower,
	type HrHistory
} from './hr-estimate';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const now = day('2026-12-19');

const second = (i: number, power: number | null, hr: number | null): Observation => ({
	at: i * 1000,
	power,
	speedMps: null,
	grade: null,
	hr,
	cadence: null
});

describe('steadyHrPower', () => {
	it('pairs the mean power of a steady 5 minutes with heart rate after the 2-minute lag', () => {
		// HR climbs from 120 to 150 over the first 2 minutes, then holds at 150.
		const samples = Array.from({ length: 300 }, (_, i) =>
			second(i, 200, i < 120 ? 120 + i / 4 : 150)
		);
		expect(steadyHrPower(samples)).toEqual([{ watts: 200, hr: 150 }]);
	});

	it('finds disjoint stretches and skips surges, gaps, coasting and sensor errors', () => {
		const steady = Array.from({ length: 600 }, (_, i) => second(i, 180, 140));
		expect(steadyHrPower(steady)).toHaveLength(2);
		const surge = steady
			.slice(0, 300)
			.map((s, i) => (i >= 100 && i < 130 ? { ...s, power: 400 } : s));
		expect(steadyHrPower(surge)).toEqual([]);
		const gap = steady.slice(0, 300).map((s, i) => (i >= 150 ? { ...s, at: s.at + 5000 } : s));
		expect(steadyHrPower(gap)).toEqual([]);
		const missing = steady.slice(0, 300).map((s, i) => (i === 200 ? { ...s, hr: null } : s));
		expect(steadyHrPower(missing)).toEqual([]);
		const spike = steady.slice(0, 300).map((s, i) => (i === 200 ? { ...s, hr: 255 } : s));
		expect(steadyHrPower(spike)).toEqual([]);
		expect(steadyHrPower(steady.map((s) => ({ ...s, power: 30 })))).toEqual([]);
	});
});

/** HR = 60 + 0.4 × watts, so 175 bpm at 287.5 W; a little noise alternates. */
const points = (watts: number[]): HrPowerPoint[] =>
	watts.map((w, i) => ({ watts: w, hr: 60 + 0.4 * w + (i % 2 ? 1 : -1) }));
const ride = (id: string, date: string, watts: number[]): HrHistory => ({
	recordingId: id,
	at: day(date),
	hrPower: points(watts)
});

describe('estimateHrAtFtp', () => {
	it('reads heart rate at FTP off the line through recent steady stretches, rounded down', () => {
		const result = estimateHrAtFtp(
			[
				ride('a', '2026-11-01', [150, 170, 190, 210]),
				ride('b', '2026-12-10', [200, 220, 240, 250]),
				ride('old', '2026-08-01', [100, 100, 100, 100, 100, 100, 100, 100])
			],
			280,
			now
		);
		expect(result).toMatchObject({
			ok: true,
			value: {
				source: 'hr-at-ftp',
				hr: 172,
				effectiveFrom: day('2026-11-01'),
				recordingIds: ['a', 'b'],
				ftp: 280,
				points: 8
			}
		});
		expect(result.ok && result.value.r2).toBeGreaterThan(0.9);
	});

	it('explains why there is no estimate', () => {
		const few = estimateHrAtFtp([ride('a', '2026-12-01', [200, 250])], 280, now);
		expect(few).toMatchObject({ ok: false, error: expect.stringContaining('found 2') });
		const easy = estimateHrAtFtp(
			[ride('a', '2026-12-01', [120, 130, 140, 150, 160, 170, 180, 190])],
			280,
			now
		);
		expect(easy).toMatchObject({ ok: false, error: expect.stringContaining('190 W') });
		const flat = estimateHrAtFtp([ride('a', '2026-12-01', Array(8).fill(250))], 280, now);
		expect(flat).toMatchObject({ ok: false, error: expect.stringContaining('same effort') });
		const noisy: HrHistory = {
			recordingId: 'n',
			at: day('2026-12-01'),
			hrPower: [150, 170, 190, 210, 230, 250, 260, 270].map((watts, i) => ({
				watts,
				hr: i % 2 ? 180 : 120
			}))
		};
		expect(estimateHrAtFtp([noisy], 280, now)).toMatchObject({
			ok: false,
			error: expect.stringContaining('r²')
		});
		expect(estimateHrAtFtp([], 0, now)).toMatchObject({ ok: false });
	});
});

describe('steadyHrSpeed', () => {
	it('uses hill-adjusted speed and skips seconds without grade or slower than 12:00/km', () => {
		const level = Array.from({ length: 300 }, (_, i): Observation => ({
			...second(i, null, 160),
			speedMps: 3.5,
			grade: 0
		}));
		const adjusted = (s: Observation) =>
			s.speedMps === null || s.grade === null ? null : s.speedMps * (1 + s.grade * 5);
		expect(steadyHrSpeed(level, adjusted)).toEqual([{ mps: 3.5, hr: 160 }]);
		const uphill = level.map((s) => ({ ...s, speedMps: 3, grade: 0.05 }));
		expect(steadyHrSpeed(uphill, adjusted)).toEqual([{ mps: 3.75, hr: 160 }]);
		expect(
			steadyHrSpeed(
				level.map((s, i) => (i === 10 ? { ...s, grade: null } : s)),
				adjusted
			)
		).toEqual([]);
		expect(
			steadyHrSpeed(
				level.map((s) => ({ ...s, speedMps: 1.2 })),
				adjusted
			)
		).toEqual([]);
		// GPS noise up to 20% on a 30-second mean still counts as steady.
		const noisy = level.map((s, i) => ({ ...s, speedMps: Math.floor(i / 30) % 2 ? 3.9 : 3.1 }));
		expect(steadyHrSpeed(noisy, adjusted)).toHaveLength(1);
	});
});

describe('estimateHrAtPace', () => {
	/** HR = 40 + 30 × m/s: 4:10/km is 4 m/s, so 160 bpm. */
	const run = (id: string, date: string, speeds: number[]): HrHistory => ({
		recordingId: id,
		at: day(date),
		hrSpeed: speeds.map((mps, i) => ({ mps, hr: 40 + 30 * mps + (i % 2 ? 0.5 : -0.5) }))
	});

	it('reads heart rate at threshold speed off the line through recent steady runs', () => {
		const result = estimateHrAtPace(
			[run('a', '2026-11-20', [2.8, 3, 3.2, 3.4]), run('b', '2026-12-12', [3, 3.3, 3.6, 3.8])],
			250,
			now
		);
		expect(result).toMatchObject({
			ok: true,
			value: {
				source: 'hr-at-threshold-pace',
				hr: 160,
				effectiveFrom: day('2026-11-20'),
				recordingIds: ['a', 'b'],
				ftp: null,
				paceSeconds: 250,
				points: 8
			}
		});
	});

	it('explains why there is no estimate, in pace', () => {
		const easy = estimateHrAtPace([run('a', '2026-12-01', Array(8).fill(2.5))], 250, now);
		expect(easy).toMatchObject({ ok: false, error: expect.stringContaining('5:33/km') });
		expect(estimateHrAtPace([run('a', '2026-12-01', [3.5])], 250, now)).toMatchObject({
			ok: false,
			error: expect.stringContaining('Heart rate at threshold pace needs 8')
		});
		expect(estimateHrAtPace([], 0, now)).toMatchObject({ ok: false });
	});
});

describe('estimateFromBestHr', () => {
	const curve = (id: string, date: string, hr: number): HrHistory => ({
		recordingId: id,
		at: day(date),
		hrCurve: [{ seconds: 1200, value: hr }]
	});

	it('takes 95% of the best 20-minute heart rate of the last 90 days, dated on that ride', () => {
		expect(
			estimateFromBestHr(
				[
					curve('a', '2026-11-01', 168),
					curve('b', '2026-12-05', 174.6),
					curve('old', '2026-06-01', 190)
				],
				now
			)
		).toEqual({
			ok: true,
			value: {
				source: 'best-20-minutes',
				hr: 165,
				effectiveFrom: day('2026-12-05'),
				recordingIds: ['b'],
				ftp: null,
				paceSeconds: null,
				points: null,
				r2: null,
				bestHr: 175
			}
		});
	});

	it('reports no 20-minute heart rate or an implausible one', () => {
		expect(estimateFromBestHr([], now)).toMatchObject({ ok: false });
		expect(estimateFromBestHr([curve('a', '2026-12-01', 90)], now)).toMatchObject({
			ok: false,
			error: expect.stringContaining('plausible')
		});
	});
});
