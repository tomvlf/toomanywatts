// SPDX-License-Identifier: Apache-2.0
import { deleteDB, openDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { withTrainingDB } from './db';
import { recordingRepository } from './repositories/training';
import { KEEP_MS, sharedRows } from './shared-rows';

afterEach(async () => {
	vi.useRealTimers();
	await deleteDB('tmw');
});

const add = (id: string) =>
	withTrainingDB((db) => db.put('analysis.recordings', { id, sport: 'ride' }));

it('reads the history once for every query until something is written', async () => {
	await add('a');
	const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll');
	const [first, second] = await Promise.all([
		recordingRepository().list(),
		recordingRepository().list()
	]);
	expect(first).toEqual([{ id: 'a', sport: 'ride' }]);
	// Each caller may sort its own list.
	expect(second).not.toBe(first);
	expect(getAll).toHaveBeenCalledTimes(1);
	await withTrainingDB((db) => db.put('analysis.thresholds', { id: 't' } as never));
	await recordingRepository().list();
	expect(getAll).toHaveBeenCalledTimes(1);

	await add('b');
	expect(await recordingRepository().list()).toHaveLength(2);
	expect(getAll).toHaveBeenCalledTimes(2);
	getAll.mockRestore();
});

it('never keeps a read that a write overtook, nor rows of a deleted database', async () => {
	await add('a');
	const early = recordingRepository().list();
	await add('b');
	await early;
	expect(await recordingRepository().list()).toHaveLength(2);
	await deleteDB('tmw');
	expect(await recordingRepository().list()).toEqual([]);
});

it('hears a write from another tab', async () => {
	await add('a');
	await recordingRepository().list();
	// Another tab: its own connection, and only the message reaches this one.
	const other = await openDB('tmw');
	await other.put('analysis.recordings', { id: 'b', sport: 'ride' });
	other.close();
	const channel = new BroadcastChannel('tmw:store-writes');
	channel.postMessage(['analysis.recordings']);
	await vi.waitFor(async () => expect(await recordingRepository().list()).toHaveLength(2));
	channel.close();
});

it('lets unused rows go and does not keep a failed read', async () => {
	vi.useFakeTimers();
	const read = vi.fn(async () => [1]);
	const list = sharedRows('test', read);
	await list();
	vi.advanceTimersByTime(KEEP_MS - 1);
	await list();
	vi.advanceTimersByTime(KEEP_MS - 1);
	await list();
	expect(read).toHaveBeenCalledTimes(1);
	vi.advanceTimersByTime(KEEP_MS);
	await list();
	expect(read).toHaveBeenCalledTimes(2);

	const failing = vi.fn(async () => [2]).mockRejectedValueOnce(Error('closed'));
	const flaky = sharedRows('test', failing);
	await expect(flaky()).rejects.toThrow('closed');
	expect(await flaky()).toEqual([2]);
});
