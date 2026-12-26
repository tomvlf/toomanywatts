// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects the devices of earlier rides again when a ride starts, so the rider does not have to
 * choose them each time.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { Protocol, SavedDevice } from '../../domain/model';
import type { DeviceDeps } from '../deps';
import { ConnectDevice } from './ConnectDevice';

/**
 * Which saved devices came back at ride start and which failed, with the reason, for the
 * cockpit to show.
 */
export type ReconnectReport = Readonly<{
	/** The devices that are connected again. */
	connected: readonly Protocol[];
	/** The devices that are not, each with the reason. */
	failed: readonly Readonly<{ protocol: Protocol; name: string; error: string }>[];
}>;

/** The newest remembered device per protocol, one protocol per device, never the simulator. */
export function devicesToReconnect(saved: readonly SavedDevice[]): SavedDevice[] {
	const newest = [...saved].sort((a, b) => b.lastConnectedAt - a.lastConnectedAt);
	const byProtocol = new Map<Protocol, SavedDevice>();
	const ids = new Set<string>();
	for (const device of newest) {
		if (device.protocol === 'simulator' || byProtocol.has(device.protocol) || ids.has(device.id))
			continue;
		byProtocol.set(device.protocol, device);
		ids.add(device.id);
	}
	return [...byProtocol.values()];
}

/**
 * On Start, reopen devices the rider connected before, without a picker: the gateway only opens
 * devices the browser already permits. Live links, unavailable transports and the simulator are
 * left alone; a failure is reported, never hidden, and a new device still needs the picker.
 */
export const ReconnectSavedDevices =
	(deps: DeviceDeps) => async (): Promise<Result<ReconnectReport>> => {
		const connect = ConnectDevice(deps);
		const candidates = devicesToReconnect(await deps.registry.list()).filter((device) => {
			const state = deps.board.get(device.protocol)?.state;
			return deps.gateways(device.protocol) && (!state || state === 'disconnected');
		});
		const results = await Promise.all(
			candidates.map(async (device) => ({
				device,
				result: await connect(device.protocol, device.id)
			}))
		);
		return ok({
			connected: results.filter(({ result }) => result.ok).map(({ device }) => device.protocol),
			failed: results.flatMap(({ device, result }) =>
				result.ok ? [] : [{ protocol: device.protocol, name: device.name, error: result.error }]
			)
		});
	};
