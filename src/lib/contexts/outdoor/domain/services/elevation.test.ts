// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { elevationFilter } from './elevation';

it('smooths noisy altitude around the truth without inventing missing samples', () => {
	const filter = elevationFilter();
	const truth = Array.from({ length: 60 }, () => 100);
	const noisy = truth.map((value, i) => value + (i % 2 === 0 ? 8 : -8));
	const smoothed = noisy.map((value) => filter.smooth(value));
	// After the filter converges, the estimate sits far closer to the truth than any sample.
	const lateError = Math.abs(smoothed.at(-1)! - truth.at(-1)!);
	const sampleError = Math.abs(noisy.at(-1)! - truth.at(-1)!);
	expect(lateError).toBeLessThan(sampleError / 4);
	expect(filter.smooth(null)).toBeNull();
});

it('follows a real climb and resets its baseline after a gap', () => {
	const filter = elevationFilter({ measurementNoise: 4, processNoise: 1 });
	let last = 0;
	for (let second = 0; second < 40; second++) last = filter.smooth(100 + second)!;
	expect(last).toBeGreaterThan(130);
	filter.reset();
	// A re-seeded filter adopts the new altitude instead of dragging the old baseline along.
	expect(filter.smooth(200)).toBe(200);
});
