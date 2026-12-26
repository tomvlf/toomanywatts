// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects one known device again after a tap on it.
 */

import type { ID, Result } from '$lib/shared-kernel/types';
import type { Protocol } from '../../domain/model';
import type { ConnectionDto } from '../dto';
import type { DeviceDeps } from '../deps';
import { ConnectDevice } from './ConnectDevice';
import { ScanDevices } from './ScanDevices';

/**
 * Switch one remembered device back on from the rider's tap. A device the browser still permits
 * opens without a prompt; otherwise the browser's picker opens for its protocol, and what the
 * rider picks there is connected. A cancelled picker connects nothing.
 */
export const ReopenDevice = (deps: DeviceDeps) => {
	const connect = ConnectDevice(deps);
	const scan = ScanDevices(deps);
	return async (protocol: Protocol, deviceId: ID): Promise<Result<ConnectionDto>> => {
		const permitted = (await deps.gateways(protocol)?.permitted?.(deviceId)) ?? true;
		if (permitted) return connect(protocol, deviceId);
		const found = await scan(protocol);
		return found.ok ? connect(protocol, found.value[0]!.id) : found;
	};
};
