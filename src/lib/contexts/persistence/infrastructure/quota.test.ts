// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { browserStorageQuota } from './quota';

it('preserves zero usage, and represents missing capacity as unknown', async () => {
	const storage = browserStorageQuota({
		estimate: async () => ({ usage: 0 }),
		persisted: vi.fn(),
		persist: vi.fn()
	});
	expect(await storage.estimate()).toEqual({
		ok: true,
		value: { usageBytes: 0, quotaBytes: null }
	});
});

it('reports a rejected browser persistence request with the cause', async () => {
	const storage = browserStorageQuota({
		estimate: vi.fn(),
		persisted: vi.fn(),
		persist: async () => {
			throw new DOMException('Storage access is blocked.', 'SecurityError');
		}
	});
	expect(await storage.persist()).toEqual({
		ok: false,
		error: 'Requesting persistent storage failed. Storage access is blocked.'
	});
});
