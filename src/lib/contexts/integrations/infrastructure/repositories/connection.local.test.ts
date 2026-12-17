// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import {
	CONNECTION_KEY,
	UPLOADS_KEY,
	localConnectionStore,
	localUploadLedger
} from './connection.local';

function memoryStorage(initial: Record<string, string> = {}) {
	const items = new Map(Object.entries(initial));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	};
}
const stored = {
	athleteId: 'i1',
	athleteName: 'A',
	connectedAt: 1,
	keyHint: 'wxyz',
	key: 'k-wxyz'
};

describe('localConnectionStore', () => {
	it('round-trips the link and clears it', () => {
		const storage = memoryStorage();
		const store = localConnectionStore(() => storage);
		expect(store.read()).toEqual(ok(null));
		expect(store.write(stored)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(stored));
		store.clear();
		expect(storage.items.has(CONNECTION_KEY)).toBe(false);
	});

	it('reads a corrupt or partial entry as not connected, and fills a missing hint', () => {
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: '{' })).read()).toEqual(
			ok(null)
		);
		const partial = JSON.stringify({ key: 'k', connectedAt: 1 });
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: partial })).read()).toEqual(
			ok(null)
		);
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: '7' })).read()).toEqual(
			ok(null)
		);
		const old = JSON.stringify({ key: 'k-1234', athleteId: 'i1', connectedAt: 1, athleteName: '' });
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: old })).read()).toEqual(
			ok({ key: 'k-1234', athleteId: 'i1', connectedAt: 1, athleteName: null, keyHint: '1234' })
		);
	});

	it('reports unavailable or blocked storage', () => {
		const missing = localConnectionStore(() => undefined);
		expect(missing.read().ok).toBe(false);
		expect(missing.write(stored).ok).toBe(false);
		const blocked = localConnectionStore(() => ({
			getItem: () => {
				throw new DOMException('denied', 'SecurityError');
			},
			setItem: () => {
				throw new DOMException('full', 'QuotaExceededError');
			},
			removeItem: () => {}
		}));
		expect(blocked.read().ok).toBe(false);
		expect(blocked.write(stored).ok).toBe(false);
	});
});

describe('localUploadLedger', () => {
	it('keeps the newest upload per activity and athlete and drops malformed rows', () => {
		const storage = memoryStorage({
			[UPLOADS_KEY]: JSON.stringify([
				{ activityId: 'a', athleteId: 'i1', remoteId: 'r1', uploadedAt: 1 },
				{ activityId: 'b', athleteId: 'i1', remoteId: 5, uploadedAt: 1 },
				null
			])
		});
		const ledger = localUploadLedger(() => storage);
		expect(ledger.list()).toEqual(
			ok([{ activityId: 'a', athleteId: 'i1', remoteId: 'r1', uploadedAt: 1 }])
		);
		ledger.record({ activityId: 'a', athleteId: 'i1', remoteId: null, uploadedAt: 2 });
		expect(ledger.list()).toEqual(
			ok([{ activityId: 'a', athleteId: 'i1', remoteId: null, uploadedAt: 2 }])
		);
		expect(localUploadLedger(() => memoryStorage({ [UPLOADS_KEY]: '{}' })).list()).toEqual(ok([]));
	});

	it('reports storage it cannot read', () => {
		const ledger = localUploadLedger(() => undefined);
		expect(
			ledger.record({ activityId: 'a', athleteId: 'i', remoteId: null, uploadedAt: 0 }).ok
		).toBe(false);
	});
});
