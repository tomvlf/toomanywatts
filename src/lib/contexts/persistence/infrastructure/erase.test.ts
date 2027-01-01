// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { withTrainingDB } from './db';
import { browserEraseStore } from './erase';

afterEach(async () => deleteDB('tmw'));

function storageFixture() {
	const local = {
		length: 1,
		clear: vi.fn(() => {
			local.length = 0;
		})
	};
	const cacheNames = new Set(['tmw-shell', 'other']);
	const cache = {
		keys: async () => [...cacheNames],
		delete: vi.fn(async (name: string) => cacheNames.delete(name))
	};
	let registrations = 1;
	const unregister = vi.fn(async () => {
		registrations = 0;
		return true;
	});
	const workers = {
		getRegistrations: async () => (registrations ? [{ unregister }] : [])
	};
	const entries = new Set(['nested', 'file']);
	const directory = {
		async *keys() {
			yield* entries;
			return undefined;
		},
		removeEntry: vi.fn(async (name: string) => {
			entries.delete(name);
		})
	};
	const session = { clear: vi.fn() };
	const phoneCopy = { remove: vi.fn(async () => undefined) };
	const reload = vi.fn();
	const storage = {
		local: () => local,
		session: () => session,
		caches: () => cache,
		workers: () => workers,
		directory: async () => directory,
		phoneCopy: () => phoneCopy,
		reload
	};
	return { storage, session, local, cache, unregister, directory, phoneCopy, reload };
}

it('clears every store without building a recovery copy, and reloads only after all origin storage is gone', async () => {
	// Node has no Worker, so building a compressed snapshot here would fail the erase.
	const { storage, session, local, cache, unregister, directory, phoneCopy, reload } =
		storageFixture();
	await withTrainingDB(async (db) => {
		await db.put('ai-chat.conversations', { id: 'chat', messages: [] });
		await db.put('outdoor.tracks', { id: 'track', points: [] });
	});
	const records = await withTrainingDB(async (db) => {
		const counts = await Promise.all([...db.objectStoreNames].map((name) => db.count(name)));
		return counts.reduce((total, count) => total + count, 0);
	});
	const result = await browserEraseStore({ storage }).eraseAll();
	expect(result).toEqual({ ok: true, value: { records } });
	expect(local.clear).toHaveBeenCalledOnce();
	expect(session.clear).toHaveBeenCalledOnce();
	expect(unregister).toHaveBeenCalledOnce();
	expect(cache.delete.mock.calls).toEqual([['tmw-shell'], ['other']]);
	expect(directory.removeEntry.mock.calls).toEqual([
		['nested', { recursive: true }],
		['file', { recursive: true }]
	]);
	expect(phoneCopy.remove).toHaveBeenCalledOnce();
	expect(reload).toHaveBeenCalledOnce();
	expect(directory.removeEntry).toHaveBeenCalledBefore(reload);
	await withTrainingDB(async (db) => {
		for (const name of db.objectStoreNames) expect(await db.count(name)).toBe(0);
	});
});

it('reports partial erase, finishes other cleanup steps, and does not reload', async () => {
	const { storage, cache, directory, reload } = storageFixture();
	cache.delete.mockResolvedValue(false);
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'ride' }));

	const result = await browserEraseStore({ storage }).eraseAll();
	expect(result).toEqual({
		ok: false,
		error: 'IndexedDB was cleared, but erase is incomplete. Caches: Some caches remain.'
	});
	expect(directory.removeEntry).toHaveBeenCalledTimes(2);
	expect(reload).not.toHaveBeenCalled();
	await withTrainingDB(async (db) => expect(await db.count('riding.sessions')).toBe(0));
});
