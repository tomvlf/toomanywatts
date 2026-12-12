import { ok, err } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import type { DeviceClock } from '../../../domain/ports';
import {
	FTMS,
	decodeFeatures,
	decodeIndoorBikeData,
	decodePowerRange,
	decodeResponse,
	encodePower,
	encodeRequestControl,
	encodeResistance,
	encodeSimulation,
	encodeStart,
	type PowerRange
} from '../../acl/ftms';
import { bleGateway, type BleProfile } from './ble-gateway';
import { commandChannel } from './command-channel';
import { notify, bytesOf, uuid, type BleApi, type BleService } from './web-bluetooth';

const read = async (service: BleService, characteristic: number) =>
	bytesOf(await (await service.getCharacteristic(uuid(characteristic))).readValue());

export const ftmsProfile: BleProfile = {
	protocol: 'ftms',
	kind: 'trainer',
	services: [uuid(FTMS.service)],
	capabilities: capabilities(
		{ erg: true, resistance: true, slope: true },
		{ power: true, cadence: true, speed: true, hr: true }
	),
	async open(server, emit, clock) {
		const service = await server.getPrimaryService(uuid(FTMS.service));
		const features = decodeFeatures(await read(service, FTMS.feature));
		if (!features.ok) return features;
		const range = await read(service, FTMS.supportedPowerRange)
			.then(decodePowerRange)
			.catch(() => err('No supported power range.'));
		const point = await service.getCharacteristic(uuid(FTMS.controlPoint));
		const channel = commandChannel(point, clock, decodeResponse);
		const stops = [await notify(point, channel.receive)];
		const control = await channel.send(encodeRequestControl());
		if (!control.ok) {
			stops.forEach((stop) => stop());
			return err(`Trainer control was refused: ${control.error}`);
		}
		await channel.send(encodeStart());
		const data = await service.getCharacteristic(uuid(FTMS.indoorBikeData));
		stops.push(
			await notify(data, (bytes) => {
				const decoded = decodeIndoorBikeData(bytes);
				if (decoded.ok) emit(decoded.value);
			})
		);
		const { cadence, hr, power, powerTarget, resistanceTarget, simulation } = features.value;
		return ok({
			capabilities: capabilities(
				{ erg: powerTarget, resistance: resistanceTarget, slope: simulation },
				{ power, cadence, speed: true, hr }
			),
			control: {
				...(powerTarget && {
					erg: (watts: number) => {
						const outside = range.ok && outsideRange(range.value, watts);
						return outside ? Promise.resolve(err(outside)) : channel.send(encodePower(watts));
					}
				}),
				...(resistanceTarget && {
					resistance: (percent: number) => channel.send(encodeResistance(percent))
				}),
				...(simulation && { slope: (grade: number) => channel.send(encodeSimulation({ grade })) })
			},
			close: () => stops.forEach((stop) => stop())
		});
	}
};

const outsideRange = ({ min, max }: PowerRange, watts: number) =>
	max > min && (watts < min || watts > max) ? `This trainer accepts ${min} to ${max} W.` : null;

/** Smart trainers over the Bluetooth Fitness Machine Service. */
export const FtmsGateway = (deps: { clock: DeviceClock; bluetooth?: () => BleApi | undefined }) =>
	bleGateway(ftmsProfile, deps);
