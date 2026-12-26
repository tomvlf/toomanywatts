// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks the trainer or treadmill for a power, resistance, slope or speed. The request is checked
 * first, because a wrong number would be felt in the legs.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { controlTarget, label, type ControlMode, type Protocol } from '../../domain/model';
import type { DeviceDeps } from '../deps';

// Keep mode dispatch aligned with the gateway port; wire-unit conversion belongs to the gateway.
const commands = {
	erg: 'setErgTarget',
	resistance: 'setResistance',
	slope: 'setSlope',
	speed: 'setSpeedTarget',
	incline: 'setIncline'
} as const;

/** Send only a validated command supported by the connected trainer. */
export const SetTrainerMode =
	({ gateways, board, bus }: Pick<DeviceDeps, 'gateways' | 'board' | 'bus'>) =>
	async (mode: ControlMode, value: number, protocol?: Protocol): Promise<Result<void>> => {
		const checked = controlTarget(mode, value);
		if (!checked.ok) return checked;
		// Without an explicit protocol, select the first capable live row rather than broadcasting.
		const row = board
			.list()
			.find(
				(item) =>
					(!protocol || item.protocol === protocol) &&
					item.state === 'connected' &&
					item.capabilities?.[mode]
			);
		const gateway = row && gateways(row.protocol);
		if (!row || !gateway) return err(`No connected trainer supports ${label(mode)}.`);
		const target = checked.value;
		const result = await gateway[commands[mode]](target.value);
		if (!result.ok) {
			bus.emit('ControlRejected', {
				id: row.device?.id ?? '',
				protocol: row.protocol,
				mode,
				value: target.value,
				reason: result.error
			});
			return result;
		}
		// Reconnection may reuse this target, so never replace it with a rejected request.
		board.set(row.protocol, { control: target });
		return ok(undefined);
	};
