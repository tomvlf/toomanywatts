// SPDX-License-Identifier: Apache-2.0
/**
 * @file What every action on a device needs to do its work.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import type { ConnectionBoard } from '../domain/services/connection-board';
import type { DeviceClock, DeviceRegistry, GatewayLookup } from '../domain/ports';
/** One devices session: live links belong to the board, remembered identities to the registry. */
export type DeviceDeps = Readonly<{
	/** Finds the code that speaks a device's language. */
	gateways: GatewayLookup;
	/** Which devices are connected now. */
	board: ConnectionBoard;
	/** Announces connections, readings and button presses. */
	bus: EventBus;
	/** The time, and a way to do something later. */
	clock: DeviceClock;
	/** The devices the athlete used before. */
	registry: DeviceRegistry;
}>;
