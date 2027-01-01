// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { rowingSpeed } from './rowing';

it('agrees with the example Concept2 gives: 2:05 per 500 m is 179.2 W', () => {
	expect(500 / rowingSpeed(179.2)!).toBeCloseTo(125, 6);
});

it('has no speed without watts', () => {
	expect([0, -5, Number.NaN].map(rowingSpeed)).toEqual([null, null, null]);
});
