// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isBelievable } from './believable-date';

const now = Date.UTC(2027, 0, 1, 12);

it('believes only dates from 1990 to tomorrow', () => {
	expect(isBelievable(now, now)).toBe(true);
	expect(isBelievable(now + 20 * 3_600_000, now)).toBe(true);
	expect(isBelievable(Date.UTC(1990, 0, 1), now)).toBe(true);
	expect(isBelievable(now + 25 * 3_600_000, now)).toBe(false);
	expect(isBelievable(Date.UTC(1989, 11, 31), now)).toBe(false);
	for (const at of [null, undefined, NaN, Infinity]) expect(isBelievable(at, now)).toBe(false);
});
