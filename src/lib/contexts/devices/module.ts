// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the devices part together and hands its actions to the rest of the app.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import type { SportId, SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordStorePort } from '../persistence/domain/ports';
import type { Protocol, SavedDevice } from './domain/model';
import type { DeviceClock, DeviceGateway } from './domain/ports';
import { SimulatedTrainerGateway } from './domain/simulator';
import { connectionBoard } from './domain/services/connection-board';
import { ScanDevices } from './application/use-cases/ScanDevices';
import { ConnectDevice } from './application/use-cases/ConnectDevice';
import { ReconnectSavedDevices } from './application/use-cases/ReconnectSavedDevices';
import { ReopenDevice } from './application/use-cases/ReopenDevice';
import { ConnectAnyDevice } from './application/use-cases/ConnectAnyDevice';
import { DisconnectDevice } from './application/use-cases/DisconnectDevice';
import { SetTrainerMode } from './application/use-cases/SetTrainerMode';
import { ForgetDevice } from './application/use-cases/ForgetDevice';
import { ControllerHaptic } from './application/use-cases/ControllerHaptic';
import { GetConnectionStatus } from './application/queries/GetConnectionStatus';
import { browserClock } from './infrastructure/gateways/clock';
import { bluetoothDevices } from './infrastructure/gateways/ble';
import type { BleApi } from './infrastructure/gateways/ble/web-bluetooth';
import { deviceRegistry } from './infrastructure/repositories/devices.idb';
export { register } from './infrastructure/module';

/** Composition root of the devices context, loaded on demand by $lib/composition. */
export function devices({
	bus,
	store,
	clock = browserClock,
	sport,
	registry: sports,
	bluetooth: bluetoothApi,
	extra
}: {
	/** Announces connections, readings and presses. */
	bus: EventBus;
	/** Where known devices are kept. */
	store: RecordStorePort<SavedDevice>;
	/** The time. */
	clock?: DeviceClock;
	/** The sport of the simulated device. */
	sport?: SportId;
	/** The known sports. */
	registry?: SportRegistry;
	/** Resolve the Bluetooth API lazily; defaults to Web Bluetooth, the shell passes its native one. */
	bluetooth?: () => BleApi | undefined;
	/** Defaults to the Web Bluetooth gateways. */
	extra?: readonly DeviceGateway[];
}) {
	// All use cases must share the same gateway instance for a protocol: it owns the live link.
	const bluetooth = extra
		? undefined
		: bluetoothDevices({ clock, registry: sports, bluetooth: bluetoothApi });
	const all = new Map<Protocol, DeviceGateway>(
		[
			SimulatedTrainerGateway({ clock, sport, registry: sports }),
			...(extra ?? bluetooth!.gateways)
		].map((gateway) => [gateway.protocol, gateway])
	);
	/** Resolve a protocol without instantiating hardware; absent entries signal unavailable transports. */
	const gateways = (protocol: Protocol) => all.get(protocol);
	const board = connectionBoard(clock);
	const registry = deviceRegistry(store);
	const deps = { gateways, board, bus, clock, registry };
	return {
		protocols: [...all.keys()],
		scan: ScanDevices(deps),
		connect: ConnectDevice(deps),
		/** One picker for every supported device; the detected protocol connects it. */
		connectAny: ConnectAnyDevice({ ...deps, detector: bluetooth?.detector }),
		/** On Start: reopen remembered devices the browser still permits, without a picker. */
		reconnectSaved: ReconnectSavedDevices(deps),
		/** From a tap: reopen one remembered device, with the picker only when it needs one. */
		reopen: ReopenDevice(deps),
		disconnect: DisconnectDevice(deps),
		setMode: SetTrainerMode(deps),
		forget: ForgetDevice(deps),
		/** Vibrate the connected controller; an error when there is none. */
		haptic: ControllerHaptic(deps),
		status: GetConnectionStatus(deps)
	};
}
/** Everything the rest of the app can do with devices. */
export type DevicesApp = ReturnType<typeof devices>;
