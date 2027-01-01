// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { SimulatedTrainerGateway } from '../../domain/ports';
import { manualClock, memoryRegistry } from '../../domain/memory';
import { connectionBoard } from '../../domain/services/connection-board';
import { ConnectDevice } from './ConnectDevice';
import { DisconnectDevice } from './DisconnectDevice';
import { SetTrainerMode } from './SetTrainerMode';

export function fixture(sport?: string) {
	const clock = manualClock(1_000);
	const sim = SimulatedTrainerGateway({ clock, sport });
	const bus = new EventBus();
	const board = connectionBoard(clock);
	const registry = memoryRegistry();
	const deps = {
		gateways: (p: string) => (p === 'simulator' ? sim : undefined),
		board,
		bus,
		clock,
		registry
	};
	const events: string[] = [];
	for (const key of ['DeviceConnected', 'DeviceDisconnected', 'ControlRejected'] as const)
		bus.on(key, (data) => events.push(`${key}:${'reason' in data ? data.reason : data.id}`));
	return { clock, sim, bus, board, registry, deps, events };
}
it('connects, streams samples and remembers the device', async () => {
	const { clock, bus, board, registry, deps, events } = fixture();
	const samples: number[] = [];
	bus.on('SensorSample', ({ sample }) => samples.push(sample.power!));
	const result = await ConnectDevice(deps)('simulator', 'simulator');
	expect(result).toMatchObject({ ok: true, value: { state: 'connected', protocol: 'simulator' } });
	await clock.advance(3000);
	expect(samples).toHaveLength(3);
	expect(board.get('simulator')?.sample?.power).toBe(samples[2]);
	expect(events).toEqual(['DeviceConnected:simulator']);
	expect(await registry.list()).toMatchObject([
		{ id: 'simulator', protocol: 'simulator', lastConnectedAt: 1000 }
	]);
	expect((await ConnectDevice(deps)('simulator', 'simulator')).ok).toBe(false);
});
it('stays connected and says so when the device cannot be saved', async () => {
	const save = () => Promise.reject(new Error('The storage is full.'));
	const { clock, board, deps, events } = fixture();
	const result = await ConnectDevice({ ...deps, registry: { ...deps.registry, save } })(
		'simulator',
		'simulator'
	);
	expect(result).toMatchObject({ ok: true, value: { state: 'connected' } });
	expect(events).toEqual(['DeviceConnected:simulator']);
	expect(board.get('simulator')?.notice).toContain('The storage is full.');
	await clock.advance(1000);
	expect(board.get('simulator')?.sample?.power).toBeGreaterThan(0);
});
it('replaces a protocol stuck in reconnecting with a new pick', async () => {
	const { board, deps } = fixture();
	board.set('simulator', { state: 'reconnecting', error: 'Link lost.' });
	const result = await ConnectDevice(deps)('simulator', 'simulator');
	expect(result).toMatchObject({ ok: true, value: { state: 'connected', protocol: 'simulator' } });
});

it('reports failed connections and unknown protocols honestly', async () => {
	const { sim, board, deps } = fixture();
	sim.failConnects(1, 'Bluetooth permission denied.');
	expect(await ConnectDevice(deps)('simulator', 'simulator')).toEqual({
		ok: false,
		error: 'Bluetooth permission denied.'
	});
	expect(board.get('simulator')).toMatchObject({
		state: 'disconnected',
		error: 'Bluetooth permission denied.'
	});
	expect((await ConnectDevice(deps)('ftms', 'x')).ok).toBe(false);
});
it('reconnects after a dropout and restores the last ERG target', async () => {
	const { clock, sim, board, deps, events } = fixture();
	await ConnectDevice(deps)('simulator', 'simulator');
	await SetTrainerMode(deps)('erg', 250);
	sim.failConnects(1);
	sim.drop('Link lost.');
	expect(board.get('simulator')).toMatchObject({ state: 'reconnecting', sample: null });
	await clock.advance(0);
	expect(board.get('simulator')).toMatchObject({ state: 'reconnecting', attempt: 1 });
	await clock.advance(1500);
	expect(board.get('simulator')?.state).toBe('connected');
	expect(sim.target).toEqual({ mode: 'erg', value: 250 });
	expect(events).toEqual([
		'DeviceConnected:simulator',
		'DeviceDisconnected:lost',
		'DeviceConnected:simulator'
	]);
	await DisconnectDevice(deps)('simulator');
	sim.drop();
	await clock.advance(60_000);
	expect(board.get('simulator')?.state).toBe('disconnected');
});
it.each(['speed', 'incline'] as const)('does not restore %s after link loss', async (mode) => {
	const { clock, sim, board, deps } = fixture('run');
	await ConnectDevice(deps)('simulator', 'simulator');
	expect((await SetTrainerMode(deps)(mode, 8)).ok).toBe(true);
	sim.drop();
	await clock.advance(1000);
	expect(board.get('simulator')).toMatchObject({ state: 'connected', control: null });
	expect(sim.target).toBeNull();
});
it('shows notices from a live link and clears them when the link drops', async () => {
	const { clock, sim, board, deps } = fixture();
	let notice: (message: string | null) => void = () => {};
	// The simulator has nothing to report, so give it a notice channel to drive.
	Object.assign(sim, {
		onNotice(listener: typeof notice) {
			notice = listener;
			return () => (notice = () => {});
		}
	});
	sim.failConnects(1);
	expect((await ConnectDevice(deps)('simulator', 'simulator')).ok).toBe(false);
	notice('late');
	expect(board.get('simulator')?.notice).toBeNull();
	await ConnectDevice(deps)('simulator', 'simulator');
	notice('The trainer refused Start.');
	expect(board.get('simulator')).toMatchObject({
		state: 'connected',
		notice: 'The trainer refused Start.'
	});
	notice(null);
	expect(board.get('simulator')?.notice).toBeNull();
	notice('Control lost.');
	sim.drop('Link lost.');
	expect(board.get('simulator')).toMatchObject({ state: 'reconnecting', notice: null });
	await clock.advance(0);
	expect(board.get('simulator')?.state).toBe('connected');
});
