// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { append, extent, uniqueBy } from './arrays';

const long = Array.from({ length: 300_000 }, (_, index) => index - 1000);

it('appends a list too long to spread into call arguments', () => {
	expect(() => [].push(...(long as never[]))).toThrow(RangeError);
	const target = [1, 2];
	expect(append(target, long)).toBe(target);
	expect(target).toHaveLength(300_002);
	expect(target.at(-1)).toBe(298_999);
});

it('finds the extent of a list too long to spread into Math.min', () => {
	expect(extent(long)).toEqual([-1000, 298_999]);
	expect(extent([4])).toEqual([4, 4]);
	expect(extent([])).toBeNull();
	expect(extent([NaN, 3, NaN, -2])).toEqual([-2, 3]);
	expect(extent([NaN])).toBeNull();
});

it('keeps the first item of every key', () => {
	expect(uniqueBy(['a1', 'b1', 'a2'], (item) => item[0])).toEqual(['a1', 'b1']);
});
