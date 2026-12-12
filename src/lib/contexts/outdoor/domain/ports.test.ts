// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { fakeLocationGateway } from './ports';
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
	gateway.send(ok(fix));
	gateway.send(err('GPS timed out.'));
	gateway.stop();
	gateway.send(ok(fix));
	expect(received).toEqual([ok(fix), err('GPS timed out.')]);
});

it('rejects a second watch while one is running', () => {
	const gateway = fakeLocationGateway();
	expect(gateway.start(() => {})).toEqual(ok(undefined));
	expect(gateway.start(() => {})).toEqual(err('Location is already running.'));
	gateway.stop();
	expect(gateway.start(() => {})).toEqual(ok(undefined));
});
