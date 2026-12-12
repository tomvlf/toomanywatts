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

export const fecProfile: BleProfile = {
	protocol: 'fec-ble',
	kind: 'trainer',
	services: [FEC.service],
	capabilities: capabilities(
		{ erg: true, resistance: true, slope: true },
		{ power: true, cadence: true, speed: true, hr: true }
	),
	async open(server, emit, clock) {
		const service = await server.getPrimaryService(FEC.service);
		const channel = commandChannel(await service.getCharacteristic(FEC.write), clock);
		const stop = await notify(await service.getCharacteristic(FEC.notify), (message) => {
			const page = unframe(message);
			const readings = page?.ok ? decodePage(page.value) : undefined;
			if (readings) emit(readings);
		});
		return ok({
			capabilities: this.capabilities,
			control: {
				erg: (watts) => channel.send(encodeTargetPower(watts)),
				resistance: (percent) => channel.send(encodeResistance(percent)),
				slope: (grade) => channel.send(encodeTrackResistance(grade))
			},
			close: stop
		});
	}
};

/** Tacx and other FE-C trainers through the ANT-over-BLE tunnel. */
export const FecBleGateway = (deps: { clock: DeviceClock; bluetooth?: () => BleApi | undefined }) =>
	bleGateway(fecProfile, deps);
