// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { ok, type Result } from '$lib/shared-kernel/types';
import type { ControllerPress, HapticPattern } from '../../domain/model';
import { SimulatedTrainerGateway } from '../../domain/ports';
import { manualClock, memoryRegistry } from '../../domain/memory';
import { connectionBoard } from '../../domain/services/connection-board';
import { ConnectDevice } from './ConnectDevice';
import { ControllerHaptic } from './ControllerHaptic';

/** A controller gateway: the simulator's link with buttons and haptics, nothing measured. */
function fakeController() {
	const clock = manualClock(1_000);
	const link = SimulatedTrainerGateway({ clock });
	const listeners = new Set<(press: ControllerPress) => void>();
	const played: HapticPattern[] = [];
	const gateway = {
		...link,
		protocol: 'obc' as const,
		onButton(listener: (press: ControllerPress) => void) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		async haptic(pattern: HapticPattern): Promise<Result<void>> {
			played.push(pattern);
			return ok(undefined);
		}
	};
	const bus = new EventBus();
	const board = connectionBoard(clock);
	const deps = {
		gateways: (p: string) => (p === 'obc' ? gateway : undefined),
		board,
		bus,
		clock,
		registry: memoryRegistry()
	};
	const press = (value: ControllerPress) => listeners.forEach((listener) => listener(value));
	return { deps, bus, press, played };
}

it('publishes controller presses as events while the link lives', async () => {
	const { deps, bus, press } = fakeController();
	const seen: unknown[] = [];
	bus.on('ControllerButton', (event) => seen.push(event));
	expect((await ConnectDevice(deps)('obc', 'simulator')).ok).toBe(true);
	press({ button: 0x01, value: 1 });
	expect(seen).toEqual([{ id: 'simulator', protocol: 'obc', button: 0x01, value: 1 }]);
});

it('vibrates a connected controller and refuses without one', async () => {
	const { deps, played } = fakeController();
	expect(await ControllerHaptic(deps)('single')).toEqual({
		ok: false,
		error: 'No controller is connected.'
	});
	await ConnectDevice(deps)('obc', 'simulator');
	expect(await ControllerHaptic(deps)('single')).toEqual({ ok: true, value: undefined });
	expect(played).toEqual(['single']);
});
