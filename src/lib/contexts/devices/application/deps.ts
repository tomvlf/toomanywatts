// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
import type { ConnectionBoard } from '../domain/services/connection-board';
import type { DeviceClock, DeviceRegistry, GatewayLookup } from '../domain/ports';
/** One devices session: live links belong to the board, remembered identities to the registry. */
export type DeviceDeps = Readonly<{
	gateways: GatewayLookup;
	board: ConnectionBoard;
	bus: EventBus;
	clock: DeviceClock;
	registry: DeviceRegistry;
}>;
