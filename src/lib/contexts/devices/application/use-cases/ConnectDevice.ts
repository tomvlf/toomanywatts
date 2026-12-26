// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects one device and keeps it connected. When the link drops, for example because the rider
 * walked away, it tries again by itself until the rider disconnects.
 */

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
		if (current && current !== 'disconnected' && current !== 'reconnecting')
			return err('Disconnect the current device first.');
		// A protocol stuck in reconnecting is replaced by a new pick: retire its retry loop and
		// listeners before reserving the protocol again.
		if (current === 'reconnecting') board.release(protocol);
		// Reserve the protocol before awaiting GATT so a second request cannot claim it.
		board.set(protocol, {
			state: 'connecting',
			error: null,
			notice: null,
			attempt: 0,
			sample: null
		});
		// Listen before connecting: a trainer can refuse Start before connect() resolves here.
		const stopNotices =
			gateway.onNotice?.((notice) => board.set(protocol, { notice })) ?? (() => {});
		const result = await gateway.connect(deviceId);
		if (!result.ok) {
			stopNotices();
			board.set(protocol, { state: 'disconnected', error: result.error, notice: null });
			return result;
		}
		const { device } = result.value;
		// Subscribe once per session, not per attempt: the same gateway handles recovered links.
		const stopSamples = gateway.onSample((sample) => {
			board.set(protocol, { sample });
			bus.emit('SensorSample', { id: device.id, protocol, sample });
		});
		// A controller's presses go out as events; what they do is riding's decision.
		const stopButtons =
			gateway.onButton?.(({ button, value }) =>
				bus.emit('ControllerButton', { id: device.id, protocol, button, value })
			) ?? (() => {});
		const keeper = reconnector({
			gateway,
			deviceId,
			clock,
			/** Surface failed attempts to the badge; on recovery publish the link before restoring load. */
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
			// A treadmill needs a fresh rider command even if the same unit reconnects.
			const control = board.get(protocol)?.control;
			board.set(protocol, {
				state: 'reconnecting',
				error: reason,
				notice: null,
				sample: null,
				control: control?.mode === 'speed' || control?.mode === 'incline' ? null : (control ?? null)
			});
			bus.emit('DeviceDisconnected', { id: device.id, protocol, reason: 'lost', detail: reason });
			keeper.lost();
		});
		board.track(protocol, () => {
			stopNotices();
			stopSamples();
			stopButtons();
			stopDrops();
			keeper.close();
		});
		/** Publish negotiated capabilities on both initial connection and automatic recovery. */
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
		// Only an explicit connection updates the saved-device timestamp, not background retries.
		try {
			await registry.save({ ...device, protocol, lastConnectedAt: clock.now() });
		} catch (error) {
			// The device works; only remembering it for next time failed, so say just that.
			const reason = error instanceof Error ? error.message : String(error);
			board.set(protocol, { notice: `${device.name} could not be saved: ${reason}` });
		}
		return ok(board.get(protocol)!);
	};

/** Only cycling controls may resume automatically after a dropout. */
function reapply(gateway: DeviceGateway, control: ControlTarget | null) {
	if (!control) return;
	if (control.mode === 'erg') return gateway.setErgTarget(control.value);
	if (control.mode === 'resistance') return gateway.setResistance(control.value);
	if (control.mode === 'slope') return gateway.setSlope(control.value);
}
