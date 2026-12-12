import { ok, err, type ID, type Result } from '$lib/shared-kernel/types';
import type { Connection, ControlTarget, Protocol } from '../../domain/model';
import type { DeviceGateway } from '../../domain/ports';
import { reconnector } from '../../domain/services/reconnector';
import type { ConnectionDto } from '../dto';
import type { DeviceDeps } from '../deps';

/** Connects the picked device, streams its samples and keeps the link alive until a user disconnect. */
export const ConnectDevice =
	({ gateways, board, bus, clock, registry }: DeviceDeps) =>
	async (protocol: Protocol, deviceId: ID): Promise<Result<ConnectionDto>> => {
		const gateway = gateways(protocol);
		if (!gateway) return err(`${protocol} is not available in this browser.`);
		const current = board.get(protocol)?.state;
		if (current && current !== 'disconnected') return err('Disconnect the current device first.');
		board.set(protocol, { state: 'connecting', error: null, attempt: 0, sample: null });
		const result = await gateway.connect(deviceId);
		if (!result.ok) {
			board.set(protocol, { state: 'disconnected', error: result.error });
			return result;
		}
		const { device } = result.value;
		const stopSamples = gateway.onSample((sample) => {
			board.set(protocol, { sample });
			bus.emit('SensorSample', { id: device.id, protocol, sample });
		});
		const keeper = reconnector({
			gateway,
			deviceId,
			clock,
			onEvent(event) {
				if (event.type === 'retrying') {
					board.set(protocol, {
						state: 'reconnecting',
						attempt: event.attempt,
						error: event.error
					});
					return;
				}
				online(event.connection);
				void reapply(gateway, board.get(protocol)?.control ?? null);
			}
		});
		const stopDrops = gateway.onDisconnect((reason) => {
			const control = board.get(protocol)?.control;
			board.set(protocol, {
				state: 'reconnecting',
				error: reason,
				sample: null,
				control: control?.mode === 'speed' || control?.mode === 'incline' ? null : (control ?? null)
			});
			bus.emit('DeviceDisconnected', { id: device.id, protocol, reason: 'lost', detail: reason });
			keeper.lost();
		});
		board.track(protocol, () => {
			stopSamples();
			stopDrops();
			keeper.close();
		});
		function online(connection: Connection) {
			board.set(protocol, {
				state: 'connected',
				device: connection.device,
				capabilities: connection.capabilities,
				attempt: 0,
				error: null
			});
			bus.emit('DeviceConnected', { id: device.id, protocol, name: connection.device.name });
		}
		online(result.value);
		await registry.save({ ...device, protocol, lastConnectedAt: clock.now() });
		return ok(board.get(protocol)!);
	};

/** Only cycling controls may resume automatically after a dropout. */
function reapply(gateway: DeviceGateway, control: ControlTarget | null) {
	if (!control) return;
	if (control.mode === 'erg') return gateway.setErgTarget(control.value);
	if (control.mode === 'resistance') return gateway.setResistance(control.value);
	if (control.mode === 'slope') return gateway.setSlope(control.value);
}
