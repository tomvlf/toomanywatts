// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { memoryPersistRequestLog, memoryStorageQuota } from '../../domain/memory';
import { EnsurePersistentStorage } from './EnsurePersistentStorage';

const estimate = { usageBytes: 1, quotaBytes: 2 };
const clock = fixedClock(1_765_000_000_000);

it('asks once at launch while storage is not persistent and remembers the grant', async () => {
	const storage = memoryStorageQuota(estimate);
	const persist = vi.spyOn(storage, 'persist');
	const log = memoryPersistRequestLog();
	expect(await EnsurePersistentStorage(storage, log, clock)()).toEqual(ok(true));
	expect(persist).toHaveBeenCalledOnce();
	expect(log.read()).toEqual(ok({ granted: true, at: clock.now() }));
});

it('remembers a refusal with its date', async () => {
	const log = memoryPersistRequestLog();
	const ensure = EnsurePersistentStorage(
		memoryStorageQuota(estimate, { grant: false }),
		log,
		clock
	);
	expect(await ensure()).toEqual(ok(false));
	expect(log.read()).toEqual(ok({ granted: false, at: clock.now() }));
});

it('does not ask again when storage is already persistent', async () => {
	const storage = memoryStorageQuota(estimate, { persistent: true });
	const persist = vi.spyOn(storage, 'persist');
	const log = memoryPersistRequestLog();
	expect(await EnsurePersistentStorage(storage, log, clock)()).toEqual(ok(true));
	expect(persist).not.toHaveBeenCalled();
	expect(log.read()).toEqual(ok(null));
});

it('reports a browser failure and records no outcome', async () => {
	const failure = err('Requesting persistent storage failed.');
	const log = memoryPersistRequestLog();
	const storage = { ...memoryStorageQuota(estimate), persist: async () => failure };
	expect(await EnsurePersistentStorage(storage, log, clock)()).toEqual(failure);
	expect(log.read()).toEqual(ok(null));
});

it('reports a log that cannot be written', async () => {
	const log = { ...memoryPersistRequestLog(), write: () => err('Storage blocked.') };
	const result = await EnsurePersistentStorage(memoryStorageQuota(estimate), log, clock)();
	expect(result).toEqual(err('Storage blocked.'));
});
