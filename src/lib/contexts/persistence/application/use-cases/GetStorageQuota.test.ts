// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { memoryPersistRequestLog, memoryStorageQuota } from '../../domain/memory';
import { GetStorageQuota } from './GetStorageQuota';

const estimate = { usageBytes: 2_000_000, quotaBytes: 8_000_000 };
const clock = fixedClock(1_765_000_000_000);
const quota = (storage: ReturnType<typeof memoryStorageQuota>, log = memoryPersistRequestLog()) =>
	GetStorageQuota(storage, log, clock);

it('reads estimates without requesting persistence until explicitly asked', async () => {
	const storage = memoryStorageQuota(estimate);
	const persist = vi.spyOn(storage, 'persist');
	const get = quota(storage);

	expect(await get()).toEqual(ok({ ...estimate, persistent: false, lastRequest: null }));
	expect(persist).not.toHaveBeenCalled();
	const granted = { granted: true, at: clock.now() };
	expect(await get(true)).toEqual(ok({ ...estimate, persistent: true, lastRequest: granted }));
	expect(persist).toHaveBeenCalledOnce();
	expect(await get()).toEqual(ok({ ...estimate, persistent: true, lastRequest: granted }));
});

it('distinguishes a denied request and missing estimates from granted persistence and zero bytes', async () => {
	const get = quota(memoryStorageQuota({ usageBytes: null, quotaBytes: null }, { grant: false }));
	expect(await get(true)).toEqual(
		ok({
			usageBytes: null,
			quotaBytes: null,
			persistent: false,
			lastRequest: { granted: false, at: clock.now() }
		})
	);
});

it('reports browser errors instead of inventing a quota', async () => {
	const failure = err('Storage estimate failed.');
	const get = GetStorageQuota(
		{ ...memoryStorageQuota(estimate), estimate: async () => failure },
		memoryPersistRequestLog(),
		clock
	);
	expect(await get()).toEqual(failure);
});

it('reports a remembered request it cannot read', async () => {
	const log = { ...memoryPersistRequestLog(), read: () => err('Storage blocked.') };
	expect(await GetStorageQuota(memoryStorageQuota(estimate), log, clock)()).toEqual(
		err('Storage blocked.')
	);
});
