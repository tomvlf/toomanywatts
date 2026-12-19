// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import { encodePolyline } from '$lib/formats/polyline';
import type { LegacyTrackRow, StoredTrack, Track } from '../../domain/model';
import {
	TRACK_LINES_PAGE_ROWS,
	trackCensusReader,
	trackLinesReader,
	trackRepository
} from './tracks.idb';
import { encodeTrack } from '../acl/polyline';

/** In-memory stand-in for the IndexedDB record store, sharing rows by reference like idb. */
function memoryStore(rows: StoredTrack[] = []): RecordStorePort<StoredTrack> {
	return {
		list: async () => [...rows],
		listAfter: async (after, limit) =>
			rows
				.filter((row) => after === null || row.id > after)
				.sort((a, b) => (a.id < b.id ? -1 : 1))
				.slice(0, limit),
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

it('reads every track as its stored lines, page by page, decoding no point', async () => {
	const rows: StoredTrack[] = Array.from({ length: 9 }, (_, i) => encodeTrack(track(`t${i}`)));
	// A corrupt line passes through untouched, which shows that nothing here decodes it.
	const corrupt = {
		...encodeTrack(track('tz')),
		segments: [{ poly: '!!!', at: [0, 0, 0], paused: [0, 0, 0] }]
	};
	rows.push(corrupt);
	const store = memoryStore(rows);
	const pages: (string | null)[] = [];
	const reader = trackLinesReader({
		...store,
		list: async () => {
			throw new Error('read every row at once');
		},
		listAfter: async (after, limit) => {
			expect(limit).toBe(TRACK_LINES_PAGE_ROWS);
			pages.push(after);
			return store.listAfter(after, limit);
		}
	});
	const lines = await reader.lines();
	expect(lines.map((line) => line.id)).toEqual([...rows.map((row) => row.id)].sort());
	expect(lines[0]).toEqual({
		id: 't0',
		sport: 'run',
		fixes: 2,
		segments: [encodeTrack(track('t0')).segments[0].poly]
	});
	expect(lines.at(-1)).toEqual({ id: 'tz', sport: 'run', fixes: 3, segments: ['!!!'] });
	expect(pages[0]).toBeNull();
	expect(pages).toHaveLength(Math.floor(rows.length / TRACK_LINES_PAGE_ROWS) + 1);
});

it('encodes the lines of a legacy decoded row, one per segment', async () => {
	const legacy: LegacyTrackRow = {
		id: 'old',
		points: [{ lat: 51, lng: 4 }, null, { lat: 52, lng: 5 }]
	};
	expect(await trackLinesReader(memoryStore([legacy])).lines()).toEqual([
		{
			id: 'old',
			sport: 'ride',
			fixes: 2,
			segments: [encodePolyline([{ lat: 51, lng: 4 }]), encodePolyline([{ lat: 52, lng: 5 }])]
		}
	]);
});

/** The track without any altitude reading, stored as the encoder writes it. */
const flat = (id: string, status: Track['status'] = 'saved'): Track => ({
	...track(id),
	status,
	segments: track(id).segments.map((segment) => ({
		points: segment.points.map((point) => ({ ...point, elevation: null }))
	}))
});

it('takes no saved track as none, ignoring a track still recording', async () => {
	expect(await trackCensusReader(memoryStore()).census()).toEqual(ok('none'));
	const recording = encodeTrack({ ...track('live'), status: 'recording' });
	expect(await trackCensusReader(memoryStore([recording])).census()).toEqual(ok('none'));
});

it('stops at the first saved track with altitude, decoding no point', async () => {
	const rows: StoredTrack[] = Array.from({ length: 9 }, (_, i) => encodeTrack(flat(`t${i}`)));
	// Corrupt polyline text shows the census never decodes a line.
	rows.push({
		...encodeTrack(track('t9')),
		segments: [{ ...encodeTrack(track('t9')).segments[0], poly: '!!!' }]
	});
	rows.push(...Array.from({ length: 6 }, (_, i) => encodeTrack(flat(`u${i}`))));
	const store = memoryStore(rows);
	const pages: (string | null)[] = [];
	const reader = trackCensusReader({
		...store,
		list: async () => {
			throw new Error('read every row at once');
		},
		listAfter: async (after, limit) => {
			expect(limit).toBe(TRACK_LINES_PAGE_ROWS);
			pages.push(after);
			return store.listAfter(after, limit);
		}
	});
	expect(await reader.census()).toEqual(ok('measured'));
	// t0..t9 fill pages of four; the third page holds t9, so the u rows are never read.
	expect(pages).toEqual([null, 't3', 't7']);
});

it('reads to the end when no saved track carries altitude', async () => {
	const rows = [encodeTrack(flat('a')), encodeTrack({ ...track('b'), status: 'paused' })];
	expect(await trackCensusReader(memoryStore(rows)).census()).toEqual(ok('unmeasured'));
});

it('counts a legacy decoded row as saved without altitude', async () => {
	const legacy: LegacyTrackRow = { id: 'old', points: [{ lat: 51, lng: 4 }] };
	expect(await trackCensusReader(memoryStore([legacy])).census()).toEqual(ok('unmeasured'));
});

it('reports a failed read instead of an empty census', async () => {
	const failing = {
		...memoryStore(),
		listAfter: async () => {
			throw new Error('blocked');
		}
	};
	expect(await trackCensusReader(failing).census()).toEqual(
		err('Cannot read the saved tracks: Error: blocked')
	);
});
