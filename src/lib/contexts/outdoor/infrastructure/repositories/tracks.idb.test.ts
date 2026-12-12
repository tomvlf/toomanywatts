// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { LegacyTrackRow, StoredTrack, Track } from '../../domain/model';
import { trackRepository } from './tracks.idb';
import { encodeTrack } from '../acl/polyline';

/** In-memory stand-in for the IndexedDB record store, sharing rows by reference like idb. */
function memoryStore(rows: StoredTrack[] = []): RecordStorePort<StoredTrack> {
	return {
		list: async () => [...rows],
		get: async (id) => rows.find((row) => row.id === id),
		putAll: async (updates) => {
			for (const row of updates) {
				const index = rows.findIndex((existing) => existing.id === row.id);
				if (index === -1) rows.push(row);
				else rows[index] = row;
			}
		},
		remove: async (id) => {
			const index = rows.findIndex((row) => row.id === id);
			if (index !== -1) rows.splice(index, 1);
		}
	};
}

const track = (id = 'track'): Track => ({
	id,
	sport: 'run',
	startedAt: 1000,
	status: 'saved',
	segments: [
		{
			points: [
				{
					at: 1000,
					lat: 51,
					lng: 4,
					elevation: 12,
					accuracy: 5,
					speedMps: 3,
					paused: false,
					grade: null
				},
				{
					at: 2000,
					lat: 51.0001,
					lng: 4.0001,
					elevation: 13,
					accuracy: 5,
					speedMps: 3,
					paused: false,
					grade: 0.5
				}
			]
		}
	]
});

it('saves encoded and reads back a decoded track', async () => {
	const store = memoryStore();
	const repo = trackRepository(store);
	expect(await repo.save(track())).toEqual({ ok: true, value: undefined });
	// The row in the store is the compact encoded one, not the decoded point objects.
	expect((await store.list())[0]).toMatchObject({
		id: 'track',
		segments: [{ poly: expect.any(String) }]
	});
	expect(await repo.list()).toEqual([track()]);
	expect(await repo.get('track')).toEqual(track());
});

it('replaces an existing track and reports missing IDs as undefined', async () => {
	const repo = trackRepository(memoryStore());
	await repo.save(track());
	await repo.save(track('track'));
	expect(await repo.list()).toHaveLength(1);
	expect(await repo.get('absent')).toBeUndefined();
});

it('upgrades legacy flat rows on read with the sport defaulting to ride', async () => {
	const legacy: LegacyTrackRow = {
		id: 'old',
		points: [{ lat: 51, lng: 4 }, null, { lat: 52, lng: 5 }]
	};
	const repo = trackRepository(memoryStore([legacy]));
	const tracks = await repo.list();
	expect(tracks).toEqual([
		{
			id: 'old',
			sport: 'ride',
			startedAt: 0,
			status: 'saved',
			segments: [{ points: [{ lat: 51, lng: 4 }] }, { points: [{ lat: 52, lng: 5 }] }]
		}
	]);
});

it('skips a corrupt encoded row instead of blocking all storage', async () => {
	const corrupt = { ...encodeTrack(track()), segments: [{ poly: '!!!', at: [0], paused: [0] }] };
	const repo = trackRepository(memoryStore([corrupt]));
	expect(await repo.list()).toEqual([]);
	expect(await repo.get('track')).toBeUndefined();
});

it('reports a failed write instead of simulating success', async () => {
	const failing: RecordStorePort<StoredTrack> = {
		...memoryStore(),
		putAll: async () => {
			throw new Error('quota');
		}
	};
	const repo = trackRepository(failing);
	expect(await repo.save(track())).toEqual(err('Cannot save track: Error: quota'));
});
