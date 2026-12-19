// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import {
	fakeLocationGateway,
	fakeStravaImporter,
	memoryTrackLines,
	memoryTrackStarts
} from './ports';
import type { GeoFix, ImportEntry } from './model';

const fix: GeoFix = { at: 0, lat: 51.1, lng: 3.7, elevation: null, accuracy: 5, speedMps: null };

it('replays the scripted one-shot position, including denials', async () => {
	const gateway = fakeLocationGateway({ locate: err('Permission denied') });
	expect(await gateway.locate()).toEqual(err('Permission denied'));
	expect(gateway.running()).toBe(false);
});

it('reports missing data instead of inventing a position', async () => {
	const gateway = fakeLocationGateway();
	expect(await gateway.locate()).toEqual(err('No scripted position.'));
});

it('delivers fixes only to the active watch', () => {
	const gateway = fakeLocationGateway();
	const received: unknown[] = [];
	expect(gateway.start((sample) => received.push(sample))).toEqual(ok(undefined));
	expect(gateway.running()).toBe(true);
	const timeout = { ok: false, error: 'GPS timed out.', reason: 'timeout' } as const;
	gateway.send({ ok: true, value: fix });
	gateway.send(timeout);
	gateway.stop();
	gateway.send({ ok: true, value: fix });
	// The typed reason reaches the watch unchanged, next to the message.
	expect(received).toEqual([ok(fix), timeout]);
});

it('rejects a second watch while one is running', () => {
	const gateway = fakeLocationGateway();
	expect(gateway.start(() => {})).toEqual(ok(undefined));
	expect(gateway.start(() => {})).toEqual(err('Location is already running.'));
	gateway.stop();
	expect(gateway.start(() => {})).toEqual(ok(undefined));
});

it('replays the scripted Strava archive and file outcomes', async () => {
	const entry = {
		ok: true as const,
		activity: {
			filename: 'activities/1.fit.gz',
			sport: 'ride',
			startedAt: 0,
			endedAt: 0,
			samples: [],
			segments: [],
			twentyMinuteWatts: null
		}
	};
	const importer = fakeStravaImporter({ archive: ok([entry]), file: err('Invalid FIT.') });
	const taken: unknown[] = [];
	const take = async (entries: readonly unknown[], total: number) =>
		void taken.push([entries, total]);
	expect(await importer.archive(new Uint8Array(), take)).toEqual(ok(undefined));
	expect(taken).toEqual([[[entry], 1]]);
	expect(await importer.file('a.fit', new Uint8Array())).toEqual(err('Invalid FIT.'));
});

it('hands a scripted archive over in batches and fails after the scripted count', async () => {
	const entry = (filename: string) => ({
		ok: false as const,
		kind: 'skipped' as const,
		filename,
		reason: 'Unsupported activity type: Swim'
	});
	const entries = [entry('1.fit'), entry('2.fit'), entry('3.fit')];
	const progress: unknown[] = [];
	const taken: string[][] = [];
	const take = async (batch: readonly ImportEntry[]) =>
		void taken.push(
			batch.map((entry) => (entry.ok ? entry.activity.filename : entry.filename) ?? '?')
		);
	const batched = fakeStravaImporter({ archive: ok(entries), batchSize: 2 });
	expect(await batched.archive(new Uint8Array(), take, (p) => progress.push(p.done))).toEqual(
		ok(undefined)
	);
	expect(taken).toEqual([['1.fit', '2.fit'], ['3.fit']]);
	expect(progress).toEqual([0, 1, 2, 3]);
	taken.length = 0;
	const crashing = fakeStravaImporter({
		archive: ok(entries),
		batchSize: 2,
		failAfter: { batches: 1, error: 'The Strava worker failed.' }
	});
	expect(await crashing.archive(new Uint8Array(), take)).toEqual(err('The Strava worker failed.'));
	expect(taken).toEqual([['1.fit', '2.fit']]);
	expect(
		await fakeStravaImporter({ archive: err('Invalid ZIP.') }).archive(new Uint8Array(), take)
	).toEqual(err('Invalid ZIP.'));
});

it('reports missing scripts instead of inventing an activity', async () => {
	const importer = fakeStravaImporter();
	expect(await importer.archive(new Uint8Array(), async () => {})).toEqual(
		err('No scripted archive.')
	);
	expect(await importer.file('a.fit', new Uint8Array())).toEqual(err('No scripted file.'));
});

it('serves the given track lines, a fresh list each read', async () => {
	const rows = [{ id: 't', sport: 'ride', fixes: 2, segments: ['_p~iF~ps|U_ulLnnqC'] }];
	const reader = memoryTrackLines(rows);
	const first = await reader.lines();
	expect(first).toEqual(rows);
	expect(first).not.toBe(rows);
	expect(await memoryTrackLines().lines()).toEqual([]);
});

it('serves the start time of every dated track, like the identity index', async () => {
	const track = (id: string, startedAt: number) =>
		({ id, sport: 'ride', startedAt, status: 'saved', segments: [] }) as const;
	expect(await memoryTrackStarts([track('a', 50_000), track('b', 0)]).starts()).toEqual(
		ok(new Map([['a', 50_000]]))
	);
	expect(await memoryTrackStarts().starts()).toEqual(ok(new Map()));
});
