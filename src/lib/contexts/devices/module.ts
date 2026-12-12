import type { EventBus } from '$lib/shared-kernel/events';
import type { SportId, SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordStorePort } from '../persistence/domain/ports';
import type { Protocol, SavedDevice } from './domain/model';
import type { DeviceClock, DeviceGateway } from './domain/ports';
import { SimulatedTrainerGateway } from './domain/simulator';
import { connectionBoard } from './domain/services/connection-board';
import { ScanDevices } from './application/use-cases/ScanDevices';
import { ConnectDevice } from './application/use-cases/ConnectDevice';
import { DisconnectDevice } from './application/use-cases/DisconnectDevice';
import { SetTrainerMode } from './application/use-cases/SetTrainerMode';
import { ForgetDevice } from './application/use-cases/ForgetDevice';
import { GetConnectionStatus } from './application/queries/GetConnectionStatus';
import { browserClock } from './infrastructure/gateways/clock';
import { bluetoothGateways } from './infrastructure/gateways/ble';
import { deviceRegistry } from './infrastructure/repositories/devices.idb';
export { register } from './infrastructure/module';

/** Composition root of the devices context, loaded on demand by $lib/composition. */
export function devices({
	bus,
	store,
	clock = browserClock,
	sport,
	registry: sports,
	extra
}: {
	bus: EventBus;
	store: RecordStorePort<SavedDevice>;
	clock?: DeviceClock;
	sport?: SportId;
	registry?: SportRegistry;
	/** Defaults to the Web Bluetooth gateways. */
	extra?: readonly DeviceGateway[];
}) {
	const all = new Map<Protocol, DeviceGateway>(
		[
			SimulatedTrainerGateway({ clock, sport, registry: sports }),
			...(extra ?? bluetoothGateways({ clock, registry: sports }))
		].map((gateway) => [gateway.protocol, gateway])
	);
	const gateways = (protocol: Protocol) => all.get(protocol);
	const board = connectionBoard(clock);
	const registry = deviceRegistry(store);
	const deps = { gateways, board, bus, clock, registry };
	return {
		protocols: [...all.keys()],
		scan: ScanDevices(deps),
		connect: ConnectDevice(deps),
		disconnect: DisconnectDevice(deps),
		setMode: SetTrainerMode(deps),
		forget: ForgetDevice(deps),
		status: GetConnectionStatus(deps)
	};
}
export type DevicesApp = ReturnType<typeof devices>;
