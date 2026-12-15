// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Observation } from '../model';
import { lapStats, matchLaps, rangeStats, stepRuns } from './laps';

const sample = (power: number | null, hr: number | null = null, cadence: number | null = null) =>
	({ at: 0, power, hr, cadence, speedMps: null, grade: null }) satisfies Observation;

describe('stepRuns and matchLaps', () => {
	it('splits contiguous steps and ignores seconds without one', () => {
		expect(stepRuns([null, 0, 0, 1, 1, 1, null, 0])).toEqual([
			{ step: 0, from: 1, to: 3 },
			{ step: 1, from: 3, to: 6 },
			{ step: 0, from: 7, to: 8 }
		]);
		expect(stepRuns([])).toEqual([]);
	});

	it('gives a restarted step each of its runs in order and a lap without seconds none', () => {
		const runs = stepRuns([0, 0, 1, 0, 2]);
		expect(matchLaps([0, 1, 0, 3, 2], runs)).toEqual([
			{ step: 0, from: 0, to: 2 },
			{ step: 1, from: 2, to: 3 },
			{ step: 0, from: 3, to: 4 },
			null,
			{ step: 2, from: 4, to: 5 }
		]);
	});
});

describe('rangeStats', () => {
	it('averages only measured readings and reports power coverage', () => {
		const samples = [sample(200, 140, 90), sample(null, 150, null), sample(300, null, 92)];
		expect(rangeStats(samples, [250, 250, null], 0, 3)).toEqual({
			seconds: 3,
			avgPower: 250,
			maxPower: 300,
			avgHr: 145,
			avgCadence: 91,
			avgTarget: 250,
			powerCoverage: 2 / 3
		});
	});

	it('keeps an unmeasured channel null, never zero', () => {
		expect(rangeStats([sample(null)], undefined, 0, 1)).toMatchObject({
			avgPower: null,
			maxPower: null,
			avgHr: null,
			avgTarget: null,
			powerCoverage: 0
		});
		expect(rangeStats([], undefined, 0, 0)).toMatchObject({ seconds: 0, powerCoverage: 0 });
	});
});

it('computes each lap of a ride from its own seconds', () => {
	const samples = [sample(100), sample(110), sample(250), sample(270), sample(120)];
	const steps = [0, 0, 1, 1, 2];
	const targets = [100, 100, 260, 260, 100];
	const [warm, work, skipped, cool] = lapStats(samples, steps, targets, [0, 1, 3, 2]);
	expect(warm).toMatchObject({ seconds: 2, avgPower: 105, avgTarget: 100 });
	expect(work).toMatchObject({ seconds: 2, avgPower: 260, maxPower: 270, avgTarget: 260 });
	expect(skipped).toBeNull();
	expect(cool).toMatchObject({ seconds: 1, avgPower: 120 });
	// Extra step entries beyond the samples are ignored.
	expect(lapStats([sample(1)], [0, 0, 0], undefined, [0])[0]?.seconds).toBe(1);
});
