// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Observation } from '../model';
import { computePerformance } from '../performance/compute';
import { bestSpans } from './efforts';

const sample = (second: number, power: number | null): Observation => ({
	at: 7_000 + second * 1000,
	power,
	hr: null,
	cadence: null,
	speedMps: null,
	grade: null
});

describe('bestSpans', () => {
	it('finds where the best average happened, in session-clock seconds', () => {
		const samples = Array.from({ length: 60 }, (_, i) => sample(i, i >= 20 && i < 30 ? 400 : 100));
		expect(bestSpans(samples, [5, 10, 20])).toEqual([
			{ seconds: 5, value: 400, from: 20, to: 25 },
			{ seconds: 10, value: 400, from: 20, to: 30 },
			{ seconds: 20, value: 250, from: 10, to: 30 }
		]);
	});

	it('never spans a dropout or a pause, and leaves out durations never reached', () => {
		const samples = [
			sample(0, 300),
			sample(1, 300),
			sample(2, null),
			sample(3, 300),
			// A stop: the clock jumps.
			sample(60, 300),
			sample(61, 200)
		];
		expect(bestSpans(samples, [2, 3])).toEqual([{ seconds: 2, value: 300, from: 0, to: 2 }]);
		expect(bestSpans([], [5])).toEqual([]);
	});

	it('agrees with the stored power curve', () => {
		let seed = 42;
		const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
		const samples = Array.from({ length: 1500 }, (_, i) =>
			sample(i, random() < 0.002 ? null : Math.round(120 + random() * 220))
		);
		const stored = computePerformance({ sport: 'ride', samples, thresholds: { ftp: 250 } });
		if (!stored.ok) throw Error(stored.error);
		const curve = stored.value.powerCurve ?? [];
		expect(curve.length).toBeGreaterThan(4);
		const spans = bestSpans(
			samples,
			curve.map(({ seconds }) => seconds)
		);
		spans.forEach((span, i) => expect(span.value).toBeCloseTo(curve[i].value, 6));
		expect(spans).toHaveLength(curve.length);
	});
});
