// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { blocksOf } from './outline';

it('reads the steps of a library outline, and none without a readable one', () => {
	expect(blocksOf({ outline: '60@60 30@90', sport: 'ride' })).toMatchObject([
		{ seconds: 60, from: 60, to: 60, zone: 2 },
		{ seconds: 30, from: 90, to: 90, zone: 3 }
	]);
	expect(blocksOf({ outline: null, sport: 'ride' })).toEqual([]);
	expect(blocksOf({ outline: 'oops', sport: 'ride' })).toEqual([]);
});
