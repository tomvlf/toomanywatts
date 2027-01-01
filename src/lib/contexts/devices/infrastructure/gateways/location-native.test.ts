// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { FixResult, GeoFix } from '../../../outdoor/domain/model';
import { nativeLocationGateway } from './location-native';
import { recorderPlugin, type RecorderFix, type RideRecorderPlugin } from './recorder-plugin';

/** Let the gateway's async start sequence settle. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const fix = (at: number, lat = 51): RecorderFix => ({
	at,
	lat,
	lng: 3,
	accuracy: 5,
	elevation: 12,
	speedMps: 3
});

/** A scripted RideRecorder plugin recording its calls and emitting live batches. */
function fakePlugin(options: {
	startResult?: Awaited<ReturnType<RideRecorderPlugin['start']>>;
	locateResult?: Awaited<ReturnType<RideRecorderPlugin['locate']>>;
	buffered?: RecorderFix[];
} = {}) {
	const listeners: { event: string; heard: () => void }[] = [];
	/** What the service keeps until the app has fetched it. */
	let waiting = options.buffered ?? [];
	const calls = { start: 0, stop: 0, drain: [] as number[], locate: 0 };
	const plugin: RideRecorderPlugin = {
		start: async () => {
			calls.start++;
			return options.startResult ?? { ok: true, value: undefined };
		},
		stop: async () => {
			calls.stop++;
			return { ok: true, value: undefined };
		},
		locate: async () => {
			calls.locate++;
			return options.locateResult ?? { ok: true, value: { lat: 51, lng: 3 } };
		},
		status: async () => ({ recording: calls.start > calls.stop, since: null }),
		requestPermissions: async () => ({ granted: true }),
		drain: async ({ afterTimestamp }) => {
			calls.drain.push(afterTimestamp);
			waiting = waiting.filter((fix) => fix.at > afterTimestamp);
			return { fixes: [...waiting] };
		},
		addListener: async (event, heard) => {
			const listener = { event, heard };
			listeners.push(listener);
			return {
				remove: () => {
					const index = listeners.indexOf(listener);
					if (index >= 0) listeners.splice(index, 1);
				}
			};
		},
		setScreenOn: async () => ({ ok: true, value: undefined })
	};
	return {
		plugin,
		calls,
		/** The phone kept these fixes while the web view slept: nobody was told. */
		keep: (fixes: RecorderFix[]) => void (waiting = [...waiting, ...fixes]),
		/** New fixes, and the signal that they are there. */
		async emit(fixes: RecorderFix[]) {
			waiting = [...waiting, ...fixes];
			for (const { event, heard } of [...listeners]) if (event === 'fix') heard();
			await flush();
		},
		turnOff: () => listeners.forEach(({ event, heard }) => event === 'locationOff' && heard())
	};
}

describe('nativeLocationGateway', () => {
	it('delivers live fixes through the shared ride clock, throttled to roughly 1 Hz', async () => {
		const { plugin, emit } = fakePlugin();
		const gateway = nativeLocationGateway(plugin, () => 0);
		const fixes: GeoFix[] = [];
		expect(gateway.start((fix) => fix.ok && fixes.push(fix.value))).toEqual(ok(undefined));
		await flush();
		await emit([fix(100), fix(200), fix(1100)]);
		expect(fixes.map((fix) => fix.at)).toEqual([100, 1100]);
		expect(fixes[1]).toMatchObject({ lat: 51, elevation: 12, accuracy: 5, speedMps: 3 });
		gateway.stop();
	});

	it('brings what the phone recorded while the screen was off, before the newest fix', async () => {
		const { plugin, emit, keep } = fakePlugin();
		const gateway = nativeLocationGateway(plugin, () => 0);
		const fixes: GeoFix[] = [];
		gateway.start((fix) => fix.ok && fixes.push(fix.value));
		await flush();
		await emit([fix(1000)]);
		keep([fix(2000), fix(3000)]);
		await emit([fix(4000)]);
		await emit([]);
		expect(fixes.map((fix) => fix.at)).toEqual([0, 1000, 2000, 3000].map((at) => at + fixes[0]!.at));
		gateway.stop();
	});

	it('says that location was turned off and records on once it is back', async () => {
		const { plugin, emit, turnOff } = fakePlugin();
		const gateway = nativeLocationGateway(plugin, () => 0);
		const received: FixResult[] = [];
		gateway.start((fix) => received.push(fix));
		await flush();
		turnOff();
		expect(received).toEqual([
			{ ok: false, error: 'Location was turned off.', reason: 'unavailable' }
		]);
		await emit([fix(1000)]);
		expect(received).toHaveLength(2);
		gateway.stop();
	});

	it('stops a recording that only started after the ride was stopped', async () => {
		const { plugin, calls } = fakePlugin();
		let allow = () => {};
		const start = plugin.start;
		plugin.start = (options) =>
			new Promise((resolve) => (allow = () => void start(options).then(resolve)));
		const gateway = nativeLocationGateway(plugin, () => 0);
		gateway.start(() => {});
		await flush();
		gateway.stop();
		const before = calls.stop;
		allow();
		await flush();
		expect(calls.stop).toBe(before + 1);
	});

	it('reports a refused start through the callback and allows a retry', async () => {
		const { plugin } = fakePlugin({
			startResult: { ok: false, error: { reason: 'refused', message: 'Permission denied' } }
		});
		const gateway = nativeLocationGateway(plugin, () => 0);
		const received: FixResult[] = [];
		expect(gateway.start((fix) => received.push(fix))).toEqual(ok(undefined));
		await flush();
		expect(received).toEqual([{ ok: false, error: 'Permission denied', reason: 'refused' }]);
		expect(gateway.start(() => {}).ok).toBe(true);
		gateway.stop();
	});

	it('refuses a second watch while one is active', async () => {
		const { plugin } = fakePlugin();
		const gateway = nativeLocationGateway(plugin, () => 0);
		gateway.start(() => {});
		await flush();
		expect(gateway.start(() => {})).toEqual(err('Location is already running.'));
		gateway.stop();
	});

	it('drains the service buffer on start and advances the watermark', async () => {
		const { plugin, calls } = fakePlugin({ buffered: [fix(500, 51.5)] });
		const gateway = nativeLocationGateway(plugin, () => 0);
		const fixes: GeoFix[] = [];
		gateway.start((fix) => fix.ok && fixes.push(fix.value));
		await flush();
		expect(fixes.map((fix) => fix.lat)).toEqual([51.5]);
		expect(calls.drain).toEqual([0]);
		gateway.stop();
		await flush();
		gateway.start(() => {});
		await flush();
		expect(calls.drain).toEqual([0, 500]);
		gateway.stop();
	});

	it('stops cleanly: no callback may run after stop returns', async () => {
		const { plugin, calls, emit } = fakePlugin();
		const gateway = nativeLocationGateway(plugin, () => 0);
		const fixes: GeoFix[] = [];
		gateway.start((fix) => fix.ok && fixes.push(fix.value));
		await flush();
		gateway.stop();
		await flush();
		expect(calls.stop).toBe(1);
		await emit([fix(1000)]);
		expect(fixes).toHaveLength(0);
		// A stop without a watch is a no-op.
		gateway.stop();
		expect(calls.stop).toBe(1);
	});

	it('locates once and maps failures', async () => {
		const { plugin } = fakePlugin();
		const gateway = nativeLocationGateway(plugin, () => 0);
		await expect(gateway.locate()).resolves.toEqual(ok({ lat: 51, lng: 3 }));
		const failing = fakePlugin({
			locateResult: { ok: false, error: { reason: 'unavailable', message: 'No position' } }
		});
		await expect(nativeLocationGateway(failing.plugin, () => 0).locate()).resolves.toEqual(
			err('No position')
		);
	});

	it('reports a broken bridge as unavailable instead of throwing', async () => {
		const { plugin } = fakePlugin();
		plugin.start = async () => {
			throw new Error('bridge dead');
		};
		const gateway = nativeLocationGateway(plugin, () => 0);
		const received: FixResult[] = [];
		gateway.start((fix) => received.push(fix));
		await flush();
		expect(received).toEqual([
			{ ok: false, error: 'Error: bridge dead', reason: 'unavailable' }
		]);
	});
});

describe('recorderPlugin', () => {
	it('reads the plugin injected by a native shell', () => {
		const { plugin } = fakePlugin();
		expect(recorderPlugin({ Capacitor: { Plugins: { RideRecorder: plugin } } })).toBe(plugin);
		expect(recorderPlugin({})).toBeUndefined();
		expect(recorderPlugin({ Capacitor: { Plugins: {} } })).toBeUndefined();
	});
});
