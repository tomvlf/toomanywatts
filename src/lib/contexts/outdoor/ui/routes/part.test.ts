// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { metresAt, movePart, stepsOf } from './part';

it('reaches the exact end of a route that is no whole number of steps', () => {
	expect(stepsOf(42_130)).toBe(422);
	expect(metresAt(422, 42_130)).toBe(42_130);
	expect(metresAt(421, 42_130)).toBe(42_100);
});

it('keeps the handles 500 m apart, whichever one moves', () => {
	const part = { from: 100, to: 200 };
	expect(movePart(part, 'from', 150)).toEqual({ from: 150, to: 200 });
	expect(movePart(part, 'from', 260)).toEqual({ from: 195, to: 200 });
	expect(movePart(part, 'to', 40)).toEqual({ from: 100, to: 105 });
	expect(movePart({ from: 0, to: 5 }, 'from', 3)).toEqual({ from: 0, to: 5 });
});
