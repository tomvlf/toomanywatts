// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import { memoryClimbWishRepository } from '../../../domain/memory';
import { WishForClimb } from './WishForClimb';

const clock = { now: () => 5 };

it('puts a climb on the list and takes it off again', async () => {
	const wishes = memoryClimbWishRepository();
	const wish = WishForClimb({ wishes, clock });
	expect(await wish('osm:paterberg', true)).toMatchObject({ ok: true });
	expect(await wishes.list()).toEqual([{ id: 'osm:paterberg', savedAt: 5 }]);
	expect(await wish('osm:paterberg', false)).toMatchObject({ ok: true });
	expect(await wishes.list()).toEqual([]);
});

it('reports a write that failed', async () => {
	const wishes = { ...memoryClimbWishRepository(), save: async () => err('The device is full.') };
	expect(await WishForClimb({ wishes, clock })('osm:paterberg', true)).toEqual({
		ok: false,
		error: 'The device is full.'
	});
});
