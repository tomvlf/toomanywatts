// SPDX-License-Identifier: Apache-2.0
/**
 * The GPS note proof, driving a real capture on the domain's in-memory fakes: a transient
 * fix error reaches the page, the next good fix lifts it, and a newer failure from another
 * source is never lifted by a recovering GPS stream. The location gateway and the track
 * processor are the domain's fakes, wired where the real adapters sit; the timer worker is
 * stubbed like the pause proof's.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { deleteDB } from 'idb';
import type { DeviceClock } from './contexts/devices/domain/ports';
import type { FixResult } from './contexts/outdoor/domain/model';

// The capture reads this clock for the recorder, the simulator and the controllers.
vi.mock('./contexts/devices/infrastructure/gateways/clock', async () => {
	const { manualClock } = await import('./contexts/devices/domain/memory');
	return { browserClock: manualClock(Date.now()) };
});

// The GPS watch is the domain's scripted fake, wired where the browser adapter sits.
const gps = vi.hoisted(() => ({
	gateway: null as unknown as { send: (fix: FixResult) => void; running: () => boolean }
}));
vi.mock('./contexts/devices/infrastructure/gateways/location', async () => {
	const { fakeLocationGateway } = await import('./contexts/outdoor/domain/memory');
	const { ok } = await import('./shared-kernel/types');
	const real = await vi.importActual<
		typeof import('./contexts/devices/infrastructure/gateways/location')
	>('./contexts/devices/infrastructure/gateways/location');
	gps.gateway = fakeLocationGateway({ locate: ok({ lat: 51.1, lng: 3.7 }) });
	return { ...real, locationGateway: gps.gateway };
});

// The track processor runs in process, like the domain's fake, instead of in a worker.
vi.mock('./contexts/outdoor/infrastructure/gateways/track-processor', async () => {
	const { fakeTrackProcessor } = await import('./contexts/outdoor/domain/memory');
	return { trackProcessor: () => fakeTrackProcessor() };
});

import { browserClock } from './contexts/devices/infrastructure/gateways/clock';
import { locationGateway } from './contexts/devices/infrastructure/gateways/location';
import { beginActivity, type Cockpit } from './activity';

const clock = browserClock as DeviceClock & { advance(ms: number): Promise<void> };

/** The timer worker, woken by the fake clock; instances are kept so a test can fail one. */
const workers: FakeWorker[] = [];
class FakeWorker {
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onerror: ((event: unknown) => void) | null = null;
	onmessageerror: ((event: unknown) => void) | null = null;
	readonly url: string;
	#cancel: (() => void) | undefined;
	constructor(url: string | URL) {
		this.url = String(url);
		workers.push(this);
		if (this.url.includes('performance.worker')) return;
		const fire = () => {
			this.#cancel = clock.after(1000, () => {
				this.onmessage?.({ data: 'tick' });
				fire();
			});
		};
		fire();
	}
	postMessage() {}
	terminate() {
		this.#cancel?.();
	}
}
vi.stubGlobal('Worker', FakeWorker);

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => void storage.set(key, value),
	removeItem: (key: string) => void storage.delete(key)
});

const problems: string[] = [];
const report = (message: string) => problems.push(message);

/** Let the fix's promise chain (record, process, batch) reach the page. */
const settle = async () => {
	await new Promise((resolve) => setTimeout(resolve, 0));
	await new Promise((resolve) => setTimeout(resolve, 0));
};

let n = 0;
const fix = (): FixResult => ({
	ok: true,
	value: {
		at: 1_000_000 + ++n * 1000,
		lat: 51.1 + n * 0.0001,
		lng: 3.7,
		elevation: null,
		accuracy: 5,
		speedMps: 5
	}
});
const blip: FixResult = { ok: false, error: 'Location unavailable.', reason: 'unavailable' };

async function startOutside(): Promise<Cockpit> {
	const begun = await beginActivity(
		'ride',
		'outdoor',
		false,
		{ ftp: 250 },
		() => {},
		report,
		report
	);
	if (!begun.ok) throw new Error(begun.error);
	return begun.value;
}

afterEach(async () => {
	await deleteDB('tmw');
	problems.length = 0;
	workers.length = 0;
});

it('lifts a transient GPS error when the next good fix arrives, and again on the next blip', async () => {
	const cockpit = await startOutside();
	gps.gateway.send(fix());
	await settle();
	expect(problems).toEqual([]);

	gps.gateway.send(blip);
	await settle();
	expect(problems).toEqual(['Location unavailable.']);

	gps.gateway.send(fix());
	await settle();
	expect(problems).toEqual(['Location unavailable.', '']);

	// The state reset: a second blip is reported and lifted the same way.
	gps.gateway.send(blip);
	await settle();
	gps.gateway.send(fix());
	await settle();
	expect(problems).toEqual(['Location unavailable.', '', 'Location unavailable.', '']);
	cockpit.stop();
});

it('never lifts a newer failure from another source when the GPS stream recovers', async () => {
	const cockpit = await startOutside();
	gps.gateway.send(blip);
	await settle();
	expect(problems).toEqual(['Location unavailable.']);

	// Another source reports through the same channel: the timer worker fails.
	const timer = workers.find((w) => w.url.includes('timer.worker'));
	expect(timer).toBeDefined();
	timer!.onerror!(new Event('error'));
	expect(problems).toEqual(['Location unavailable.', 'Timer unavailable. Stop and retry.']);

	gps.gateway.send(fix());
	await settle();
	// The recovering stream must not erase the timer's note.
	expect(problems).toEqual(['Location unavailable.', 'Timer unavailable. Stop and retry.']);
	cockpit.stop();
});

it('asks the phone for its precise position while it records a ride outside', async () => {
	const start = vi.spyOn(locationGateway, 'start');
	const cockpit = await startOutside();
	expect(start).toHaveBeenCalledExactlyOnceWith(expect.any(Function), { highAccuracy: true });
	cockpit.stop();
	start.mockRestore();
});
