// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { curveTakeaway, ofBest } from './curve';

const row = (seconds: number, value: number, best: number | null) => ({
	seconds,
	value,
	best,
	bestId: best === null ? null : 'x',
	bestAt: best === null ? null : 0
});

it('states new bests, else the closest duration, else that there is nothing to compare', () => {
	expect(curveTakeaway([row(5, 900, 800), row(60, 400, 420), row(300, 310, 300)], 42)).toBe(
		'Higher than anything in the 42 days before at 5 s, 5 min.'
	);
	expect(curveTakeaway([row(5, 700, 800), row(60, 400, 420)], 42)).toBe(
		'Closest to your best of the 42 days before at 1 min: 95%.'
	);
	expect(curveTakeaway([row(5, 700, null)], 42)).toBe(
		'No earlier ride in the 42 days before to compare with.'
	);
	expect(ofBest(row(5, 700, null))).toBeNull();
	expect(ofBest(row(5, 700, 800))).toBe(88);
});
