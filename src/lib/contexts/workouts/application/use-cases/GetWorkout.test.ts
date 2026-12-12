// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { memoryReader } from '$lib/shared-kernel/types';
import { builtins } from '../../domain/model';
import { GetWorkout } from './GetWorkout';
const get = GetWorkout(memoryReader(builtins));
it('returns a failure when storage rejects the lookup', async () => {
	const broken = GetWorkout({
		...memoryReader([]),
		get: () => Promise.reject(new Error('blocked'))
	});
	expect(await broken('tempo')).toMatchObject({
		ok: false,
		error: expect.stringContaining('blocked')
	});
});
it('selects a workout by stable ID', async () => {
	expect(await get('tempo')).toMatchObject({
		ok: true,
		value: { name: 'Tempo repeats', minutes: 35 }
	});
});
it('reports missing IDs', async () => {
	expect(await get('unknown')).toEqual({ ok: false, error: 'Workout not found.' });
});
