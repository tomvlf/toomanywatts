// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { fakeLocationGateway, fakeStravaImporter } from './ports';
import type { GeoFix } from './model';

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
			segments: []
		}
	};
	const importer = fakeStravaImporter({ archive: ok([entry]), file: err('Invalid FIT.') });
	expect(await importer.archive(new Uint8Array())).toEqual(ok([entry]));
	expect(await importer.file('a.fit', new Uint8Array())).toEqual(err('Invalid FIT.'));
});

it('reports missing scripts instead of inventing an activity', async () => {
	const importer = fakeStravaImporter();
	expect(await importer.archive(new Uint8Array())).toEqual(err('No scripted archive.'));
	expect(await importer.file('a.fit', new Uint8Array())).toEqual(err('No scripted file.'));
});
