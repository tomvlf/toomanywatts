// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { sampleSummary, trainedMinutes, withTrack } from './activity-summary';
import type { Observation } from './model';

const sample = (at: number, fields: Partial<Observation> = {}): Observation => ({
	at,
	power: null,
	speedMps: null,
	grade: null,
	hr: null,
	cadence: null,
	...fields
});

describe('sampleSummary', () => {
	it('integrates speed, power and heart rate over time', () => {
		const samples = [0, 1000, 2000, 3000].map((at) =>
			sample(at, { speedMps: 10, power: 200, hr: 140 })
		);
		expect(sampleSummary(samples)).toEqual({
			distanceM: 40,
			movingSeconds: 4,
			elevationGainM: null,
			avgSpeedKmh: 36,
			avgHr: 140,
			avgPower: 200,
			workKj: 1,
			source: 'samples'
		});
	});

	it('weights sparse readings by their gap and never bridges a dropout', () => {
		const samples = [
			sample(0, { speedMps: 5 }),
			sample(3000, { speedMps: 5 }),
			sample(60_000, { speedMps: 5 })
		];
		expect(sampleSummary(samples).distanceM).toBe(20);
	});

	it('keeps standing still out of moving time but in averages', () => {
		const samples = [
			sample(0, { speedMps: 0, power: 0 }),
			sample(1000, { speedMps: 8, power: 300 })
		];
		const summary = sampleSummary(samples);
		expect(summary.movingSeconds).toBe(1);
		expect(summary.avgPower).toBe(150);
		expect(summary.avgSpeedKmh).toBeCloseTo(28.8);
	});

	it('climbs only on positive grade', () => {
		const samples = [
			sample(0, { speedMps: 10, grade: 0.05 }),
			sample(1000, { speedMps: 10, grade: -0.05 })
		];
		expect(sampleSummary(samples).elevationGainM).toBe(1);
	});

	it('leaves everything unmeasured null', () => {
		const summary = sampleSummary([sample(0), sample(1000)]);
		expect(summary).toMatchObject({
			distanceM: null,
			movingSeconds: null,
			elevationGainM: null,
			avgSpeedKmh: null,
			avgHr: null,
			avgPower: null,
			workKj: null
		});
	});
});

describe('withTrack', () => {
	const fromSamples = sampleSummary([0, 1000].map((at) => sample(at, { speedMps: 3, hr: 120 })));

	it('takes distance, moving time and ascent from the track', () => {
		const merged = withTrack(fromSamples, {
			distance: 36_000,
			elevationGain: 250.4,
			movingTime: 3_600_000,
			hasElevation: true
		});
		expect(merged).toEqual({
			distanceM: 36_000,
			movingSeconds: 3600,
			elevationGainM: 250,
			avgSpeedKmh: 36,
			avgHr: 120,
			avgPower: null,
			workKj: null,
			source: 'track'
		});
	});

	it('keeps ascent unknown when the track has no altitude', () => {
		const merged = withTrack(null, {
			distance: 1000,
			elevationGain: 0,
			movingTime: 100_000,
			hasElevation: false
		});
		expect(merged?.elevationGainM).toBeNull();
		expect(merged?.avgHr).toBeNull();
	});

	it('ignores a track that covered no distance', () => {
		const empty = { distance: 0, elevationGain: 0, movingTime: 0, hasElevation: false };
		expect(withTrack(fromSamples, empty)).toBe(fromSamples);
		expect(withTrack(null, null)).toBeNull();
	});
});

describe('trainedMinutes', () => {
	it('takes the moving time, so a café stop in an imported file is no training', () => {
		expect(trainedMinutes({ durationMinutes: 240, summary: { movingSeconds: 10_800 } })).toBe(180);
	});

	it('falls back to the whole duration when no movement was measured', () => {
		expect(trainedMinutes({ durationMinutes: 45 })).toBe(45);
		expect(trainedMinutes({ durationMinutes: 45, summary: null })).toBe(45);
		expect(trainedMinutes({ durationMinutes: 45, summary: { movingSeconds: null } })).toBe(45);
		// An indoor bike may write a speed of 0 for the whole ride.
		expect(trainedMinutes({ durationMinutes: 45, summary: { movingSeconds: 0 } })).toBe(45);
		expect(trainedMinutes({})).toBeNull();
	});
});
