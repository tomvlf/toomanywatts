// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds out what a picked device is by connecting to it and asking.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { detectProtocol } from '../../../domain/detect';
import type { DetectedDevice, DeviceClock, DeviceDetector } from '../../../domain/ports';
import { CONNECT_TIMEOUT_MS, failure, pickerFilters, type BleGateway } from './ble-gateway';
import { UNSUPPORTED, browserBluetooth, type BleApi, type BleServer } from './web-bluetooth';

/**
 * One picker for every Bluetooth gateway: offer any device that advertises a supported service,
 * connect it, see which services it really exposes, and hand it to the gateway of the detected
 * protocol. The GATT link stays open for that gateway; an unsupported device is disconnected.
 */
export function bleDetector(
	gateways: readonly BleGateway[],
	{
		clock,
		bluetooth = browserBluetooth
	}: { clock: DeviceClock; bluetooth?: () => BleApi | undefined }
): DeviceDetector {
	/** The ids in small letters, each one once. */
	const unique = (values: readonly string[]) => [...new Set(values.map((v) => v.toLowerCase()))];
	const services = unique(gateways.flatMap((gateway) => gateway.profile.services));
	const optional = unique(
		gateways.flatMap((gateway) => [
			...gateway.profile.services,
			...(gateway.profile.optionalServices ?? [])
		])
	);
	/** Probe each supported service; a missing one rejects with NotFoundError. */
	const offered = async (server: BleServer) =>
		(
			await Promise.all(
				services.map((service) =>
					server.getPrimaryService(service).then(
						() => service,
						() => null
					)
				)
			)
		).filter((service): service is string => service !== null);
	/** The last picked GATT link, released again when the connect was refused. */
	let lastPickedGatt: { connected: boolean; disconnect(): void } | null = null;
	/** Bound connect and discovery together, like a gateway's own connect. */
	const discover = (server: BleServer) =>
		new Promise<Result<string[]>>((resolve) => {
			const cancel = clock.after(CONNECT_TIMEOUT_MS, () => resolve(err('Connecting timed out.')));
			server
				.connect()
				.then(offered)
				.then(
					(found) => resolve(ok(found)),
					(reason: unknown) => resolve(err(failure(reason)))
				)
				.finally(cancel);
		});

	return {
		/** Disconnects from the device that was chosen last. */
		release() {
			if (lastPickedGatt?.connected) lastPickedGatt.disconnect();
			lastPickedGatt = null;
		},
		/** Opens the browser's list of Bluetooth devices and looks what the chosen one can do. */
		async pick(): Promise<Result<DetectedDevice>> {
			const api = bluetooth();
			if (!api) return err(UNSUPPORTED);
			lastPickedGatt = null;
			let picked;
			try {
				picked = await api.requestDevice({
					filters: gateways.flatMap((gateway) => pickerFilters(gateway.profile)),
					optionalServices: optional
				});
			} catch (reason) {
				return err(failure(reason));
			}
			const name = picked.name || 'Unnamed device';
			const gatt = picked.gatt;
			if (!gatt) return err(`${name} has no GATT server.`);
			lastPickedGatt = gatt;
			const found = await discover(gatt);
			const detected = found.ok
				? detectProtocol(
						found.value,
						gateways.map(({ profile }) => ({
							protocol: profile.protocol,
							kind: profile.kind,
							services: profile.services
						}))
					)
				: found;
			const gateway = detected.ok
				? gateways.find((item) => item.protocol === detected.value.protocol)
				: undefined;
			if (!detected.ok || !gateway) {
				if (gatt.connected) gatt.disconnect();
				return err(`${name}: ${detected.ok ? 'no gateway for it.' : detected.error}`);
			}
			gateway.adopt(picked);
			return ok({
				device: {
					id: picked.id as ID,
					name,
					kind: detected.value.kind,
					protocols: [detected.value.protocol]
				},
				protocol: detected.value.protocol
			});
		}
	};
}
