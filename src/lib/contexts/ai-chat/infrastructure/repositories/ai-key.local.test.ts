// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { StoredAiConnection } from '../../domain/model';
import { AI_CONNECTION_KEY, localAiKeyStore } from './ai-key.local';

const connection: StoredAiConnection = {
	provider: 'mistral',
	model: 'mistral-large-latest',
	connectedAt: 1_700_000_000_000,
	keyHint: 'ghij',
	key: 'abcdefghij'
};

/** A Map-backed Storage fake; getItem/setItem throw when `broken` is set. */
function fakeStorage(broken = false) {
	const map = new Map<string, string>();
	return {
		map,
		storage: () => ({
			getItem: (key: string) => {
				if (broken) throw new Error('blocked');
				return map.get(key) ?? null;
			},
			setItem: (key: string, value: string) => {
				if (broken) throw new Error('blocked');
				map.set(key, value);
			},
			removeItem: (key: string) => {
				if (broken) throw new Error('blocked');
				map.delete(key);
			}
		})
	};
}

it('round-trips a connection and clears it', () => {
	const { storage, map } = fakeStorage();
	const store = localAiKeyStore(storage);
	expect(store.read()).toEqual(ok(null));
	expect(store.write(connection)).toEqual(ok(undefined));
	expect(store.read()).toEqual(ok(connection));
	expect(map.has(AI_CONNECTION_KEY)).toBe(true);
	expect(store.clear()).toEqual(ok(undefined));
	expect(store.read()).toEqual(ok(null));
	expect(map.has(AI_CONNECTION_KEY)).toBe(false);
});

it('reads a corrupt or foreign entry as not connected', () => {
	const { storage, map } = fakeStorage();
	map.set(AI_CONNECTION_KEY, '{not json');
	expect(localAiKeyStore(storage).read()).toEqual(ok(null));
	map.set(AI_CONNECTION_KEY, JSON.stringify({ provider: 'other', key: 'x' }));
	expect(localAiKeyStore(storage).read()).toEqual(ok(null));
	map.set(AI_CONNECTION_KEY, JSON.stringify({ ...connection, key: '' }));
	expect(localAiKeyStore(storage).read()).toEqual(ok(null));
});

it('derives the key hint when the stored row lacks one', () => {
	const { storage, map } = fakeStorage();
	map.set(
		AI_CONNECTION_KEY,
		JSON.stringify({
			provider: connection.provider,
			model: connection.model,
			connectedAt: connection.connectedAt,
			key: connection.key
		})
	);
	const read = localAiKeyStore(storage).read();
	expect(read.ok && read.value?.keyHint).toBe('ghij');
});

it('reports unavailable storage instead of failing silently', () => {
	expect(localAiKeyStore(() => undefined).read()).toEqual(
		err('AI settings are unavailable: no local storage.')
	);
	const { storage } = fakeStorage(true);
	const store = localAiKeyStore(storage);
	expect(store.read().ok).toBe(false);
	expect(store.write(connection).ok).toBe(false);
	expect(store.clear().ok).toBe(false);
});
