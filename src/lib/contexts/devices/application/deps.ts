import type { EventBus } from '$lib/shared-kernel/events';
import type { ConnectionBoard } from '../domain/services/connection-board';
import type { DeviceClock, DeviceRegistry, GatewayLookup } from '../domain/ports';
export type DeviceDeps = Readonly<{
	gateways: GatewayLookup;
	board: ConnectionBoard;
	bus: EventBus;
	clock: DeviceClock;
	registry: DeviceRegistry;
}>;
