import { ok, err, type Result } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import type { DeviceClock } from '../../../domain/ports';
import {
	FTMS,
	decodeFeatures,
	decodeInclineRange,
	decodeIndoorBikeData,
	decodePowerRange,
	decodeResponse,
	decodeSpeedRange,
	decodeTreadmillData,
	encodeIncline,
	encodePower,
	encodeRequestControl,
	encodeResistance,
	encodeSimulation,
	encodeSpeed,
	encodeStart,
	type FtmsFeatures,
	type PowerRange,
	type TargetRange
} from '../../acl/ftms';
import {
	bleGateway,
	type BleDeps,
	type BleProfile,
	type Readings,
	type Session
} from './ble-gateway';
import { commandChannel } from './command-channel';
import { notify, bytesOf, uuid, type BleCharacteristic, type BleService } from './web-bluetooth';

const read = async (service: BleService, characteristic: number) =>
	bytesOf(await (await service.getCharacteristic(uuid(characteristic))).readValue());

async function requestControl(service: BleService, clock: DeviceClock) {
	const point = await service.getCharacteristic(uuid(FTMS.controlPoint));
	const channel = commandChannel(point, clock, decodeResponse);
	const stop = await notify(point, channel.receive);
	const control = await channel.send(encodeRequestControl());
	if (!control.ok) {
		stop();
		return err(`Trainer control was refused: ${control.error}`);
	}
	return ok({
		send: channel.send,
		close: () => {
			channel.close();
			stop();
		}
	});
}

async function openTreadmill(
	service: BleService,
	data: BleCharacteristic,
	features: FtmsFeatures,
	clock: DeviceClock,
	emit: (readings: Readings) => void
): Promise<Result<Session>> {
	const range = async (id: number, decode: (data: Uint8Array) => Result<TargetRange>) => {
		const result = await read(service, id)
			.then(decode)
			.catch(() => null);
		return result?.ok ? result.value : null;
	};
	const speed = features.speedTarget && (await range(FTMS.supportedSpeedRange, decodeSpeedRange));
	const incline =
		features.inclineTarget && (await range(FTMS.supportedInclinationRange, decodeInclineRange));
	const control: Session['control'] = {};
	const stops: (() => void)[] = [];
	if (speed || incline) {
		const channel = await requestControl(service, clock);
		if (!channel.ok) return channel;
		stops.push(channel.value.close);
		const target =
			({ min, max, inc }: TargetRange, unit: string, encode: (value: number) => Uint8Array) =>
			async (value: number): Promise<Result<void>> => {
				const steps = (value - min) / inc;
				if (value < min || value > max || Math.abs(steps - Math.round(steps)) > 1e-8)
					return err(`This treadmill accepts ${min} to ${max} ${unit} in steps of ${inc}.`);
				return channel.value.send(encode(value));
			};
		if (speed) control.speed = target(speed, 'km/h', encodeSpeed);
		if (incline) control.incline = target(incline, '%', encodeIncline);
	}
	stops.push(
		await notify(data, (bytes) => {
			const decoded = decodeTreadmillData(bytes);
			if (decoded.ok) emit(decoded.value);
		})
	);
	return ok({
		capabilities: capabilities(
			{ speed: !!speed, incline: !!incline },
			{ speed: true, hr: features.hr }
		),
		control,
		close: () => stops.forEach((stop) => stop())
	});
}

export const ftmsProfile: BleProfile = {
	protocol: 'ftms',
	kind: 'trainer',
	services: [uuid(FTMS.service)],
	capabilities: capabilities(
		{ erg: true, resistance: true, slope: true, speed: true, incline: true },
		{ power: true, cadence: true, speed: true, hr: true }
	),
	async open(server, emit, clock) {
		const service = await server.getPrimaryService(uuid(FTMS.service));
		const features = decodeFeatures(await read(service, FTMS.feature));
		if (!features.ok) return features;
		// Identify the machine before issuing any command. Telemetry-only treadmills
		// need not advertise either target, and must never receive Start/Resume.
		const treadmill = await service.getCharacteristic(uuid(FTMS.treadmillData)).catch((reason) => {
			if (reason instanceof DOMException && reason.name === 'NotFoundError') return null;
			throw reason;
		});
		if (treadmill) return openTreadmill(service, treadmill, features.value, clock, emit);
		const data = await service.getCharacteristic(uuid(FTMS.indoorBikeData));
		const range = await read(service, FTMS.supportedPowerRange)
			.then(decodePowerRange)
			.catch(() => err('No supported power range.'));
		const requested = await requestControl(service, clock);
		if (!requested.ok) return requested;
		const channel = requested.value;
		const stops = [channel.close];
		await channel.send(encodeStart());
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
export const FtmsGateway = (deps: BleDeps) => bleGateway(ftmsProfile, deps);
