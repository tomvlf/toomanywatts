// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { withTrainingDB } from './db';
import { browserEraseStore } from './erase';
import { captureSnapshot } from './snapshot-data';
import { encodeSnapshot } from './workers/backup.codec.worker';

const at = '2026-01-01T00:00:00.000Z';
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
	const reload = vi.fn();
	const storage = {
		local: () => local,
		caches: () => cache,
		workers: () => workers,
		directory: async () => directory,
		reload
	};
	return { storage, local, cache, unregister, directory, reload };
}

it('clears every store including the erase checkpoint, and reloads only after all origin storage is gone', async () => {
	const { storage, local, cache, unregister, directory, reload } = storageFixture();
	const capture = vi.fn<typeof captureSnapshot>((db, at, reason) =>
		captureSnapshot(db, at, reason, encodeSnapshot)
	);
	await withTrainingDB(async (db) => {
		await db.put('ai-chat.conversations', { id: 'chat', messages: [] });
		await db.put('outdoor.tracks', { id: 'track', points: [] });
	});
	const result = await browserEraseStore({ storage, capture }).eraseAll(at);
	expect(result).toEqual({ ok: true, value: { records: 15 } });
	expect(capture).toHaveBeenCalledExactlyOnceWith(expect.anything(), at, 'erase');
	expect(local.clear).toHaveBeenCalledOnce();
	expect(unregister).toHaveBeenCalledOnce();
	expect(cache.delete.mock.calls).toEqual([['tmw-shell'], ['other']]);
	expect(directory.removeEntry.mock.calls).toEqual([
		['nested', { recursive: true }],
		['file', { recursive: true }]
	]);
	expect(reload).toHaveBeenCalledOnce();
	expect(directory.removeEntry).toHaveBeenCalledBefore(reload);
	await withTrainingDB(async (db) => {
		for (const name of db.objectStoreNames) expect(await db.count(name)).toBe(0);
	});
});

it('reports partial erase, finishes other cleanup steps, and does not reload', async () => {
	const { storage, cache, directory, reload } = storageFixture();
	const capture: typeof captureSnapshot = (db, at, reason) =>
		captureSnapshot(db, at, reason, encodeSnapshot);
	cache.delete.mockResolvedValue(false);
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'ride' }));

	const result = await browserEraseStore({ storage, capture }).eraseAll(at);
	expect(result).toEqual({
		ok: false,
		error: 'IndexedDB was cleared, but erase is incomplete. Caches: Some caches remain.'
	});
	expect(directory.removeEntry).toHaveBeenCalledTimes(2);
	expect(reload).not.toHaveBeenCalled();
	await withTrainingDB(async (db) => expect(await db.count('riding.sessions')).toBe(0));
});
