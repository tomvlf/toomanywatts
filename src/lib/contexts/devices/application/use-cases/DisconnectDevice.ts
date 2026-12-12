import { ok, err, type Result } from '$lib/shared-kernel/types';
import type { Protocol } from '../../domain/model';
import type { DeviceDeps } from '../deps';

export const DisconnectDevice =
	({ gateways, board, bus }: Pick<DeviceDeps, 'gateways' | 'board' | 'bus'>) =>
	async (protocol: Protocol): Promise<Result<void>> => {
		const gateway = gateways(protocol);
		const row = board.get(protocol);
		if (!gateway || !row || row.state === 'disconnected') return err('No device is connected.');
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
