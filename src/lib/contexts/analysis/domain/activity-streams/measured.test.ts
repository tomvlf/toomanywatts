// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Observation } from '../model';
import { measuredSummary } from './measured';

const ride = (
	powers: readonly (number | null)[],
	extra: Partial<Observation> = {}
): Observation[] =>
	powers.map((power, i) => ({
		at: i * 1000,
		power,
		hr: null,
		cadence: null,
		speedMps: null,
		grade: null,
		...extra
	}));

describe('measuredSummary', () => {
	it('averages, peaks, normalizes and sums work from measured seconds', () => {
		const samples = ride(
			Array.from({ length: 120 }, (_, i) => (i < 60 ? 100 : 300)),
			{
				hr: 140,
				cadence: 90,
				speedMps: 10
			}
		);
		const summary = measuredSummary(samples, 200);
		expect(summary.avgPower).toBe(200);
		expect(summary.maxPower).toBe(300);
		expect(summary.workKj).toBe(24);
		expect(summary.normalizedPower).toBeGreaterThan(200);
		expect(summary.intensity).toBeCloseTo(summary.normalizedPower! / 200);
		expect(summary.variability).toBeCloseTo(summary.normalizedPower! / 200);
		expect(summary).toMatchObject({ avgHr: 140, maxHr: 140, avgCadence: 90, maxSpeed: 36 });
	});

	it('puts each second in one of seven zones, the upper bound inclusive', () => {
		// At 200 W FTP: 110 W is exactly 55% (Z1), 111 W Z2, 210 W exactly 105% (Z4), 301 W Z7.
		const summary = measuredSummary(ride([110, 111, 150, 180, 210, 240, 300, 301, null]), 200);
		expect(summary.zones?.totalMinutes).toBeCloseTo(8 / 60);
		expect(summary.zones?.bands.map((band) => Math.round(band.minutes * 60))).toEqual([
			1, 2, 1, 1, 1, 1, 1
		]);
	});

	it('leaves what was not measured null, and has no zones or IF without FTP', () => {
		const summary = measuredSummary(ride([null, null, null]), null);
		expect(summary).toEqual({
			avgPower: null,
			maxPower: null,
			normalizedPower: null,
			intensity: null,
			variability: null,
			workKj: null,
			avgHr: null,
			maxHr: null,
			avgCadence: null,
			maxSpeed: null,
			zones: null
		});
		expect(measuredSummary(ride([200, 200]), null).zones).toBeNull();
		expect(measuredSummary(ride([200, 200]), null).intensity).toBeNull();
	});

	it('counts a second once when readings arrive faster than 1 Hz', () => {
		const samples = ride([100, 300]).flatMap((s) => [s, { ...s, at: s.at + 500, power: 999 }]);
		expect(measuredSummary(samples, 200).maxPower).toBe(300);
	});
});
