// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { powerAt } from './road-physics';

describe('powerAt', () => {
	it('needs more power for more speed', () => {
		const watts = [10, 20, 30, 40, 50].map((v) => powerAt(v, 0, 84));
		for (let i = 1; i < watts.length; i++) expect(watts[i]!).toBeGreaterThan(watts[i - 1]!);
	});

	it('needs more power on a steeper grade', () => {
		const watts = [-2, 0, 2, 5, 10].map((g) => powerAt(15, g, 84));
		for (let i = 1; i < watts.length; i++) expect(watts[i]!).toBeGreaterThan(watts[i - 1]!);
	});

	it('gives a plausible flat-road power', () => {
		// 84 kg at 30 km/h on the flat with CdA 0.28: about 97 W drag, 27 W rolling, plus losses.
		expect(powerAt(30, 0, 84)).toBeGreaterThan(115);
		expect(powerAt(30, 0, 84)).toBeLessThan(145);
	});

	it('reads 0 W where a descent needs no pedalling', () => {
		expect(powerAt(20, -10, 84)).toBe(0);
	});

	it('gives null for a missing speed or mass, never a guess', () => {
		expect(powerAt(null, 2, 84)).toBeNull();
		expect(powerAt(20, 2, null)).toBeNull();
		expect(powerAt(20, 2, 0)).toBeNull();
		expect(powerAt(Number.NaN, 2, 84)).toBeNull();
	});
});
