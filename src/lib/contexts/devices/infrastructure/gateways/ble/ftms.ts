// SPDX-License-Identifier: Apache-2.0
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
import { commandChannel, type CommandChannel } from './command-channel';
import { notify, bytesOf, uuid, type BleCharacteristic, type BleService } from './web-bluetooth';

/** Read a SIG characteristic by alias; callers decide whether a missing feature or range is fatal. */
const read = async (service: BleService, characteristic: number) =>
	bytesOf(await (await service.getCharacteristic(uuid(characteristic))).readValue());

/** Turn a browser rejection into a sentence the rider can read. */
const reasonOf = (reason: unknown) =>
	reason instanceof Error ? reason.message : 'The trainer did not respond.';

/**
 * Take control of the fitness machine through its control point and return the open command
 * channel. On failure, release everything acquired and report why.
 *
 * The machine only accepts control point writes once indications are on, so the reply listener
 * is attached and indications are enabled before anything is written. Request Control must then
 * be answered with success; any other answer, or no answer, ends the setup.
 */
async function requestControl(
	service: BleService,
	clock: DeviceClock
): Promise<Result<CommandChannel>> {
	let control: BleCharacteristic;
	try {
		control = await service.getCharacteristic(uuid(FTMS.controlPoint));
	} catch (reason) {
		return err(
			reason instanceof DOMException && reason.name === 'NotFoundError'
				? 'This trainer cannot be controlled: it has no control point.'
				: `Trainer control could not be set up: ${reasonOf(reason)}`
		);
	}
	const channel = commandChannel(control, clock, decodeResponse);
	// Listen before enabling indications so a reply that arrives immediately is not lost.
	const listener = (event: Event) =>
		channel.receive(bytesOf((event.target as BleCharacteristic | null)?.value ?? control.value));
	control.addEventListener('characteristicvaluechanged', listener);
	/** Stop accepting writes and detach the reply listener; safe to call more than once. */
	const release = () => {
		channel.close();
		control.removeEventListener('characteristicvaluechanged', listener);
	};
	try {
		await control.startNotifications();
	} catch (reason) {
		release();
		return err(`Trainer control could not be set up: ${reasonOf(reason)}`);
	}
	const granted = await channel.send(encodeRequestControl());
	if (!granted.ok) {
		release();
		return err(`Trainer control was refused: ${granted.error}`);
	}
	return ok({ send: channel.send, receive: channel.receive, close: release });
}

/**
 * Start an indoor bike (never a treadmill) after control was granted. Telemetry setup must not
 * depend on the machine accepting the start.
 *
 * Some bikes refuse Start because they are already running, and some never answer it. Either
 * way the rider still needs live data, so the outcome is deliberately not allowed to stop setup;
 * later target commands report their own failures.
 */
async function startIndoorBike(channel: CommandChannel): Promise<void> {
	await channel.send(encodeStart());
}

/**
 * Subscribe to belt telemetry without starting the machine. Expose only advertised controls
 * with usable ranges; if control is requested but refused, fail session setup.
 */
async function openTreadmill(
	service: BleService,
	data: BleCharacteristic,
	features: FtmsFeatures,
	clock: DeviceClock,
	emit: (readings: Readings) => void
): Promise<Result<Session>> {
	/** Disable just this target when its range cannot be read or decoded. */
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
		/** Bind an encoder to a device-specific range; reject off-step inputs rather than rounding. */
		const target =
			({ min, max, inc }: TargetRange, unit: string, encode: (value: number) => Uint8Array) =>
			async (value: number): Promise<Result<void>> => {
				// Steps start at the advertised minimum; tolerate floating-point division noise.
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
		/** Release treadmill notifications and the optional control channel together. */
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
	/** Negotiate features on each link and select the treadmill or indoor-bike session by data UUID. */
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
		// Unlike treadmill limits, a missing bike power range does not disable advertised ERG.
		const range = await read(service, FTMS.supportedPowerRange)
			.then(decodePowerRange)
			.catch(() => err('No supported power range.'));
		const requested = await requestControl(service, clock);
		if (!requested.ok) return requested;
		const channel = requested.value;
		const stops = [channel.close];
		await startIndoorBike(channel);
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
					/** Reject watts outside a usable machine range before writing the power target. */
					erg: (watts: number) => {
						const outside = range.ok && outsideRange(range.value, watts);
						return outside ? Promise.resolve(err(outside)) : channel.send(encodePower(watts));
					}
				}),
				...(resistanceTarget && {
					/** Translate the rider's percent setting into the bike's resistance command. */
					resistance: (percent: number) => channel.send(encodeResistance(percent))
				}),
				/** Apply signed grade using the codec's default wind and rolling resistance. */
				...(simulation && { slope: (grade: number) => channel.send(encodeSimulation({ grade })) })
			},
			/** Stop bike notifications and settle any pending control request on teardown. */
			close: () => stops.forEach((stop) => stop())
		});
	}
};

/** Return an ERG error only for meaningful bounds; equal or inverted endpoints are ignored. */
const outsideRange = ({ min, max }: PowerRange, watts: number) =>
	max > min && (watts < min || watts > max) ? `This trainer accepts ${min} to ${max} W.` : null;

/** Smart trainers over the Bluetooth Fitness Machine Service. */
export const FtmsGateway = (deps: BleDeps) => bleGateway(ftmsProfile, deps);
