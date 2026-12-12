// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { memoryReader } from '$lib/shared-kernel/types';
import { builtins } from '../../domain/model';
import { ListWorkouts } from './ListWorkouts';
it('totals the duration of all blocks', async () => {
	const result = await ListWorkouts(memoryReader(builtins))();
	expect(result.ok && result.value.map((item) => item.minutes)).toEqual([30, 60, 35]);
});
it('does not present storage failure as an empty library', async () => {
	const result = await ListWorkouts({
		...memoryReader([]),
		list: () => Promise.reject(new Error('blocked'))
	})();
	expect(result).toEqual({ ok: false, error: expect.stringContaining('blocked') });
});
