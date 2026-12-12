// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryStorageQuota } from '../../domain/memory';
import { GetStorageQuota } from './GetStorageQuota';

const estimate = { usageBytes: 2_000_000, quotaBytes: 8_000_000 };

it('reads estimates without requesting persistence until explicitly asked', async () => {
	const storage = memoryStorageQuota(estimate);
	const persist = vi.spyOn(storage, 'persist');
	const get = GetStorageQuota(storage);

	expect(await get()).toEqual(ok({ ...estimate, persistent: false }));
	expect(persist).not.toHaveBeenCalled();
	expect(await get(true)).toEqual(ok({ ...estimate, persistent: true }));
	expect(persist).toHaveBeenCalledOnce();
	expect(await get()).toEqual(ok({ ...estimate, persistent: true }));
});

it('distinguishes a denied request and missing estimates from granted persistence and zero bytes', async () => {
	const get = GetStorageQuota(
		memoryStorageQuota({ usageBytes: null, quotaBytes: null }, { grant: false })
	);
	expect(await get(true)).toEqual(ok({ usageBytes: null, quotaBytes: null, persistent: false }));
});

it('reports browser errors instead of inventing a quota', async () => {
	const failure = err('Storage estimate failed.');
	const get = GetStorageQuota({
		...memoryStorageQuota(estimate),
		estimate: async () => failure
	});
	expect(await get()).toEqual(failure);
});
