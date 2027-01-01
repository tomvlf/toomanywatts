// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { type LocationFailureReason } from '../../domain/ports';
import {
	fakeLocationGateway,
	fakeTrackProcessor,
	memoryTrackRepository
} from '../../domain/memory';
import { StartOutdoorTracking } from './StartOutdoorTracking';

/** A typed watch failure, as the gateway reports it from the browser's error code. */
const failure = (reason: LocationFailureReason, error: string) =>
	({ ok: false, error, reason }) as const;

const fix = (second: number, speedMps: number | null = 5) => ({
	at: second * 1000,
	lat: 51,
	lng: 4 + second / 10000,
	elevation: 10 as number | null,
	accuracy: 5 as number | null,
	speedMps
});

function harness() {
	const gateway = fakeLocationGateway();
	const tracks = memoryTrackRepository();
	const bus = new EventBus();
	const events: string[] = [];
	for (const key of [
		'TrackStarted',
		'TrackSegmentBuffered',
		'TrackPaused',
		'TrackResumed',
		'TrackSaved'
	] as const)
		bus.on(key, ({ id }) => events.push(`${key}:${id}`));
	const start = StartOutdoorTracking({
		gateway,
		processor: fakeTrackProcessor(),
		tracks,
		clock: fixedClock(1000),
		bus
	});
	return { gateway, tracks, bus, events, start };
}

/** Let the session's fire-and-forget intake finish its pending microtasks. */
const settle = async () => {
	for (let i = 0; i < 40; i++) await Promise.resolve();
};

it('starts on explicit request, records buffered fixes and saves a decoded track', async () => {
	const { gateway, tracks, events, start } = harness();
	const updates: unknown[] = [];
	const session = await start({
		id: 'track',
		sport: 'ride',
		onChange: (live) => updates.push(live),
		onError: (message) => events.push(message)
	});
	if (!session.ok) throw Error(session.error);
	expect(gateway.running()).toBe(true);
	expect(events).toEqual(['TrackStarted:track']);
	for (let i = 0; i < 7; i++) gateway.send({ ok: true, value: fix(i) });
	// A fix error reaches the UI without stopping the session.
	gateway.send(failure('timeout', 'GPS timed out.'));
	expect(events).toContain('GPS timed out.');
	expect(session.value.live().fixes).toBe(7);
	const saved = await session.value.save();
	expect(saved.ok && saved.value.status).toBe('saved');
	expect(saved.ok && saved.value.segments[0].points).toHaveLength(7);
	// Saving stops the watch and persists exactly one track row.
	expect(gateway.running()).toBe(false);
	expect(await tracks.list()).toHaveLength(1);
	expect(events).toEqual([
		'TrackStarted:track',
		'GPS timed out.',
		'TrackSegmentBuffered:track',
		'TrackSaved:track'
	]);
});

it('pauses and resumes with a fresh segment, persisting the paused track', async () => {
	const { gateway, tracks, events, start } = harness();
	const session = await start({ id: 'track', sport: 'run' });
	if (!session.ok) throw Error(session.error);
	for (let i = 0; i < 5; i++) gateway.send({ ok: true, value: fix(i) });
	expect(await session.value.pause()).toEqual({ ok: true, value: undefined });
	expect(gateway.running()).toBe(false);
	const stored = await tracks.get('track');
	expect(stored?.status).toBe('paused');
	expect(stored?.segments).toHaveLength(1);
	// Resume opens a new segment; the paused one stays closed.
	expect(await session.value.resume()).toEqual({ ok: true, value: undefined });
	expect(gateway.running()).toBe(true);
	for (let i = 5; i < 10; i++) gateway.send({ ok: true, value: fix(i) });
	await settle();
	const snapshot = session.value.snapshot();
	expect(snapshot.status).toBe('recording');
	expect(snapshot.segments).toHaveLength(2);
	expect(events).toEqual([
		'TrackStarted:track',
		'TrackSegmentBuffered:track',
		'TrackPaused:track',
		'TrackResumed:track'
	]);
});

it('refuses to save without a single fix and reports a denied watch start', async () => {
	const refusing = fakeLocationGateway();
	// A watch start that never succeeds (permission denied) leaves no session behind.
	refusing.stop();
	const denied = await StartOutdoorTracking({
		gateway: { ...refusing, start: () => ({ ok: false as const, error: 'Permission denied.' }) },
		processor: fakeTrackProcessor(),
		tracks: memoryTrackRepository(),
		clock: fixedClock(0),
		bus: new EventBus()
	})({ id: 'track', sport: 'ride' });
	expect(denied).toEqual({ ok: false, error: 'Permission denied.' });
	const { start } = harness();
	const session = await start({ id: 'track', sport: 'ride' });
	if (!session.ok) throw Error(session.error);
	const saved = await session.value.save();
	expect(saved.ok).toBe(false);
	if (!saved.ok) expect(saved.error).toContain('No GPS fixes recorded');
});

it('discards the session without persisting anything', async () => {
	const { gateway, tracks, events, start } = harness();
	const session = await start({ id: 'track', sport: 'ride' });
	if (!session.ok) throw Error(session.error);
	for (let i = 0; i < 3; i++) gateway.send({ ok: true, value: fix(i) });
	await settle();
	// A discard stops the watch and forgets the fixes; no track row is stored.
	expect(session.value.discard()).toBeUndefined();
	expect(gateway.running()).toBe(false);
	expect(await tracks.get('track')).toBeUndefined();
	expect(events).toEqual(['TrackStarted:track']);
});

it('rejects unsupported sports before requesting any permission', async () => {
	const { gateway, start } = harness();
	expect((await start({ id: 'x', sport: 'missing' })).ok).toBe(false);
	// A registered sport without GPS support must not open a watch either.
	expect((await start({ id: 'x', sport: 'swim' })).ok).toBe(false);
	expect(gateway.running()).toBe(false);
});

it('holds without persisting, and transforms fixes before they are recorded', async () => {
	const { gateway, tracks, events, start } = harness();
	const batches: { paused: boolean }[][] = [];
	const session = await start({
		id: 'track',
		sport: 'run',
		// The measured 5 m/s would stay moving; the transform forces the auto-pause dwell.
		transform: (fix) => ({ ...fix, speedMps: 0 }),
		// Per-fix batches, like the cockpit: every processed point arrives immediately.
		batchSize: 1,
		onBatch: (points) => batches.push(points.map((point) => ({ paused: point.paused })))
	});
	if (!session.ok) throw Error(session.error);
	for (let i = 0; i < 6; i++) gateway.send({ ok: true, value: fix(i) });
	await settle();
	// Five slow seconds complete the dwell; the sixth point is the first paused one.
	expect(batches).toEqual([
		[{ paused: false }],
		[{ paused: false }],
		[{ paused: false }],
		[{ paused: false }],
		[{ paused: false }],
		[{ paused: true }]
	]);
	// A hold stops the watch and closes the segment without storing a paused track.
	expect(await session.value.hold()).toEqual({ ok: true, value: undefined });
	expect(gateway.running()).toBe(false);
	expect(await tracks.get('track')).toBeUndefined();
	expect(events).toEqual(['TrackStarted:track', 'TrackPaused:track']);
});

it('ends the session when location is refused before the first fix', async () => {
	const { gateway, tracks, events, start } = harness();
	const refused: string[] = [];
	const session = await start({
		id: 'track',
		sport: 'ride',
		onError: (message) => events.push(`error:${message}`),
		onRefused: (message) => refused.push(message)
	});
	if (!session.ok) throw Error(session.error);
	// A transient failure keeps the watch waiting for a first fix.
	gateway.send(failure('timeout', 'Timeout expired'));
	expect(gateway.running()).toBe(true);
	// The refusal releases the watch and reports through onRefused, not onError.
	gateway.send(failure('refused', 'User denied Geolocation'));
	expect(gateway.running()).toBe(false);
	expect(refused).toEqual(['User denied Geolocation']);
	expect(events).toEqual(['TrackStarted:track', 'error:Timeout expired']);
	expect(await tracks.list()).toEqual([]);
});

it('classifies failures by their reason, never by the browser wording or locale', async () => {
	const { gateway, start } = harness();
	const errors: string[] = [];
	const refused: string[] = [];
	const session = await start({
		id: 'track',
		sport: 'ride',
		onError: (message) => errors.push(message),
		onRefused: (message) => refused.push(message)
	});
	if (!session.ok) throw Error(session.error);
	// Words that read like a refusal on a transient failure keep the session waiting.
	gateway.send(failure('unavailable', 'Location blocked: permission prompt still open'));
	gateway.send(failure('timeout', 'User denied Geolocation'));
	expect(gateway.running()).toBe(true);
	expect(refused).toEqual([]);
	// A localized refusal without any English keyword still ends it.
	gateway.send(failure('refused', 'Standortzugriff verweigert'));
	expect(gateway.running()).toBe(false);
	expect(refused).toEqual(['Standortzugriff verweigert']);
	expect(errors).toEqual([
		'Location blocked: permission prompt still open',
		'User denied Geolocation'
	]);
});

it('reports a refusal through onError when no onRefused is given', async () => {
	const { gateway, start } = harness();
	const errors: string[] = [];
	const session = await start({ id: 'track', sport: 'ride', onError: (m) => errors.push(m) });
	if (!session.ok) throw Error(session.error);
	gateway.send(failure('refused', 'User denied Geolocation'));
	expect(gateway.running()).toBe(false);
	expect(errors).toEqual(['User denied Geolocation']);
});

it('keeps recording when location is refused after fixes arrived', async () => {
	const { gateway, start } = harness();
	const errors: string[] = [];
	const refused: string[] = [];
	const session = await start({
		id: 'track',
		sport: 'ride',
		onError: (message) => errors.push(message),
		onRefused: (message) => refused.push(message)
	});
	if (!session.ok) throw Error(session.error);
	for (let i = 0; i < 3; i++) gateway.send({ ok: true, value: fix(i) });
	gateway.send(failure('refused', 'User denied Geolocation'));
	// The track so far stays savable; the refusal is a plain error, not an ended session.
	expect(gateway.running()).toBe(true);
	expect(refused).toEqual([]);
	expect(errors).toEqual(['User denied Geolocation']);
	const saved = await session.value.save();
	expect(saved.ok && saved.value.segments[0].points).toHaveLength(3);
});

it('fails the start when the refusal arrives while the watch is starting', async () => {
	const base = fakeLocationGateway();
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('TrackStarted', ({ id }) => events.push(id));
	const refused: string[] = [];
	const started = await StartOutdoorTracking({
		gateway: {
			...base,
			// Some adapters can deliver the error synchronously, before start returns.
			start(onFix, options) {
				const result = base.start(onFix, options);
				onFix(failure('refused', 'User denied Geolocation'));
				return result;
			}
		},
		processor: fakeTrackProcessor(),
		tracks: memoryTrackRepository(),
		clock: fixedClock(0),
		bus
	})({ id: 'track', sport: 'ride', onRefused: (message) => refused.push(message) });
	expect(started).toEqual({ ok: false, error: 'User denied Geolocation' });
	expect(base.running()).toBe(false);
	expect(refused).toEqual([]);
	expect(events).toEqual([]);
});

/** A processor that answers only when the test opens the gate, like a busy phone does. */
function slowProcessor() {
	const inner = fakeTrackProcessor();
	const gates: (() => void)[] = [];
	return {
		processor: {
			async process(request: Parameters<typeof inner.process>[0]) {
				await new Promise<void>((open) => gates.push(open));
				return inner.process(request);
			}
		},
		/** Let every waiting batch, and the ones that follow from it, finish. */
		async open() {
			for (let i = 0; i < 20; i++) {
				gates.splice(0).forEach((open) => open());
				await settle();
			}
		}
	};
}

it.each(['pause', 'hold', 'save'] as const)(
	'%s waits for the point that is still being worked out',
	async (action) => {
		const { gateway, tracks, bus } = harness();
		const slow = slowProcessor();
		const delivered: number[] = [];
		const session = await StartOutdoorTracking({
			gateway,
			processor: slow.processor,
			tracks,
			clock: fixedClock(1000),
			bus
		})({
			id: 'track',
			sport: 'ride',
			batchSize: 1,
			onBatch: (points) => delivered.push(...points.map((point) => point.at))
		});
		if (!session.ok) throw Error(session.error);
		gateway.send({ ok: true, value: fix(0) });
		gateway.send({ ok: true, value: fix(1) });
		let deliveredAtReturn: number[] | null = null;
		const stopped = session.value[action]().then((result) => {
			deliveredAtReturn = [...delivered];
			return result;
		});
		await settle();
		// A last position lands while the stop is still waiting for the earlier ones.
		gateway.send({ ok: true, value: fix(2) });
		await settle();
		expect(deliveredAtReturn).toBeNull();
		await slow.open();
		expect((await stopped).ok).toBe(true);
		expect(deliveredAtReturn).toEqual([0, 1000, 2000]);
		// All three belong to the piece that the stop closed.
		const segments = session.value.snapshot().segments;
		expect(segments.map((segment) => segment.points.length)).toEqual([3]);
	}
);
