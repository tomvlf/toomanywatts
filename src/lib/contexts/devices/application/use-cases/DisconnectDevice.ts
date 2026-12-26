// SPDX-License-Identifier: Apache-2.0
/**
 * @file What happens when the rider disconnects a device.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import type { Protocol } from '../../domain/model';
import type { DeviceDeps } from '../deps';

/**
 * End a rider-selected session, including any pending retries, without forgetting the device.
 * A missing or already disconnected protocol is an error rather than a new disconnect event.
 */
export const DisconnectDevice =
	({ gateways, board, bus }: Pick<DeviceDeps, 'gateways' | 'board' | 'bus'>) =>
	async (protocol: Protocol): Promise<Result<void>> => {
		const gateway = gateways(protocol);
		const row = board.get(protocol);
		if (!gateway || !row || row.state === 'disconnected') return err('No device is connected.');
		// Detach the drop handler first so closing the transport cannot start a reconnect.
		board.release(protocol);
		await gateway.disconnect();
		board.set(protocol, { state: 'disconnected', sample: null, control: null, error: null });
		if (row.device)
			bus.emit('DeviceDisconnected', {
				id: row.device.id,
				protocol,
				reason: 'user',
				detail: 'Disconnected by the rider.'
			});
		return ok(undefined);
	};
