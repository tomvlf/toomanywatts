// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects trainers that speak FE-C, such as those of Tacx.
 */

import { ok } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import type { DeviceClock } from '../../../domain/ports';
import {
	FEC,
	decodePage,
	encodeResistance,
	encodeTargetPower,
	encodeTrackResistance,
	unframe
} from '../../acl/fec';
import { bleGateway, type BleProfile } from './ble-gateway';
import { commandChannel } from './command-channel';
import { notify, type BleApi } from './web-bluetooth';

/**
 * FE-C over Bluetooth (Tacx and others): ERG, resistance and slope, with one ANT message
 * written per command and no reply awaited.
 */
export const fecProfile: BleProfile = {
	protocol: 'fec-ble',
	kind: 'trainer',
	services: [FEC.service],
	capabilities: capabilities(
		{ erg: true, resistance: true, slope: true },
		{ power: true, cadence: true, speed: true, hr: true }
	),
	/** Bind separate tunnel characteristics; writes have no FE-C reply matcher or reply timeout. */
	async open(server, emit, clock) {
		const service = await server.getPrimaryService(FEC.service);
		const channel = commandChannel(await service.getCharacteristic(FEC.write), clock);
		const stop = await notify(await service.getCharacteristic(FEC.notify), (message) => {
			// Ignore corrupt frames and unrelated ANT traffic rather than emitting an empty sample.
			const page = unframe(message);
			const readings = page?.ok ? decodePage(page.value) : undefined;
			if (readings) emit(readings);
		});
		return ok({
			capabilities: this.capabilities,
			control: {
				/** Send page 49 for constant power, accepting watts in application units. */
				erg: (watts) => channel.send(encodeTargetPower(watts)),
				/** Send basic resistance as page 48, independent of simulated road grade. */
				resistance: (percent) => channel.send(encodeResistance(percent)),
				/** Send signed grade on page 51 without overriding rolling resistance. */
				slope: (grade) => channel.send(encodeTrackResistance(grade))
			},
			close: stop
		});
	}
};

/** Tacx and other FE-C trainers through the ANT-over-BLE tunnel. */
export const FecBleGateway = (deps: { clock: DeviceClock; bluetooth?: () => BleApi | undefined }) =>
	bleGateway(fecProfile, deps);
