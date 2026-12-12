import { ok, err, type Result } from '$lib/shared-kernel/types';
import { controlTarget, label, type ControlMode, type Protocol } from '../../domain/model';
import type { DeviceDeps } from '../deps';

/** Sends ERG, resistance or slope to a connected trainer that supports that mode. */
export const SetTrainerMode =
	({ gateways, board, bus }: Pick<DeviceDeps, 'gateways' | 'board' | 'bus'>) =>
	async (mode: ControlMode, value: number, protocol?: Protocol): Promise<Result<void>> => {
		const checked = controlTarget(mode, value);
		if (!checked.ok) return checked;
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
		const result =
			mode === 'erg'
				? await gateway.setErgTarget(target.value)
				: mode === 'resistance'
					? await gateway.setResistance(target.value)
					: await gateway.setSlope(target.value);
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
		board.set(row.protocol, { control: target });
		return ok(undefined);
	};
