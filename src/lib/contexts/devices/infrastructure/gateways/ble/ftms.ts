// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects trainers, treadmills and rowing machines that speak FTMS. A treadmill is never started by
 * the app: only the runner does that. A rowing machine only reports and never gets a command.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import type { DeviceClock } from '../../../domain/ports';
import {
	FTMS,
	NOT_PERMITTED,
	decodeFeatures,
	decodeInclineRange,
	decodeIndoorBikeData,
	decodePowerRange,
	decodeResponse,
	decodeRowerData,
	decodeSpeedRange,
	decodeTreadmillData,
	encodeIncline,
	encodePower,
	encodeRequestControl,
	encodeResistance,
	encodeSimulation,
	encodeSpeed,
	encodeStart,
	endsControl,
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
import { NO_REPLY, STALLED, commandChannel } from './command-channel';
import { notify, bytesOf, uuid, type BleCharacteristic, type BleService } from './web-bluetooth';

/** Read a SIG characteristic by alias; callers decide whether a missing feature or range is fatal. */
const read = async (service: BleService, characteristic: number) =>
	bytesOf(await (await service.getCharacteristic(uuid(characteristic))).readValue());

/** Turn a browser rejection into a sentence the rider can read. */
const reasonOf = (reason: unknown) =>
	reason instanceof Error ? reason.message : 'The trainer did not respond.';

/** The answer of a machine that only reports and takes no commands. */
const NO_CONTROL = 'This trainer cannot be controlled: it has no control point.';

/** A control point that asks for control again whenever the machine has taken it back. */
type Controller = Readonly<{
	/** Send one procedure, first re-requesting control if it was lost. */
	send(bytes: Uint8Array): Promise<Result<void>>;
	/** Stop accepting writes and detach every listener; safe to call more than once. */
	close(): void;
}>;

/**
 * Take control of the fitness machine through its control point and keep it.
 *
 * The machine only accepts control point writes once indications are on, so the reply listener
 * is attached and indications are enabled before anything is written. Request Control must then
 * be answered with success; any other answer, or no answer, ends the setup and releases
 * everything acquired.
 *
 * Control ends when the machine reports Reset or Control Permission Lost, or answers Control Not
 * Permitted (S1 §4.16.2.1; the app never sends Reset itself). The next procedure then re-sends
 * Request Control first (spec 2.7.1 rule 3). A reply timeout stalls the channel until reconnection.
 */
async function takeControl(
	service: BleService,
	clock: DeviceClock,
	notice: (message: string | null) => void
): Promise<Result<Controller>> {
	let control: BleCharacteristic;
	try {
		control = await service.getCharacteristic(uuid(FTMS.controlPoint));
	} catch (reason) {
		return err(
			reason instanceof DOMException && reason.name === 'NotFoundError'
				? NO_CONTROL
				: `Trainer control could not be set up: ${reasonOf(reason)}`
		);
	}
	let granted = false;
	/** Mark control lost once; only a grant we held is worth telling the rider about. */
	const lose = () => {
		if (!granted) return;
		granted = false;
		notice('The trainer gave control to something else. The next target asks for it back.');
	};
	const channel = commandChannel(
		control,
		clock,
		(request, reply) => {
			const result = decodeResponse(request, reply);
			if (result && !result.ok && reply[2] === NOT_PERMITTED) lose();
			return result;
		},
		() => notice(STALLED)
	);
	// Listen before enabling indications so a reply that arrives immediately is not lost.
	const listener = (event: Event) =>
		channel.receive(bytesOf((event.target as BleCharacteristic | null)?.value ?? control.value));
	control.addEventListener('characteristicvaluechanged', listener);
	const stops = [() => control.removeEventListener('characteristicvaluechanged', listener)];
	/** Stops listening to the trainer. */
	const release = () => {
		channel.close();
		stops.forEach((stop) => stop());
	};
	try {
		await control.startNotifications();
	} catch (reason) {
		release();
		return err(`Trainer control could not be set up: ${reasonOf(reason)}`);
	}
	// Status is optional ("should", S2 §4.4.15): without it we learn of a loss from 0x05 replies.
	const status = await service.getCharacteristic(uuid(FTMS.machineStatus)).catch(() => null);
	if (status)
		stops.push(await notify(status, (bytes) => endsControl(bytes) && lose()).catch(() => () => {}));
	// Commands waiting for control share one Request Control rather than sending one each.
	let requesting: Promise<Result<void>> | null = null;
	/** Asks the trainer for permission to control it; a second request waits for the first. */
	const request = () =>
		(requesting ??= channel.send(encodeRequestControl()).then((result) => {
			requesting = null;
			if (result.ok) granted = true;
			if (result.ok || result.error === STALLED) return result;
			return err(`Trainer control was refused: ${result.error}`);
		}));
	const first = await request();
	if (!first.ok) {
		release();
		return first;
	}
	return ok({
		/** Sends one command to the trainer. */
		async send(bytes) {
			if (!granted) {
				const regained = await request();
				if (!regained.ok) return regained;
				notice(null);
			}
			return channel.send(bytes);
		},
		close: release
	});
}

/**
 * Start an indoor bike (never a treadmill) after control was granted, without waiting for it.
 *
 * Some bikes refuse Start because they are already running, and some never answer it. Either
 * way the rider still needs live data, so setup does not wait. A refusal is reported, never
 * treated as a start (spec 2.7.2 step 7); a silent bike stalls the channel, which reports itself.
 */
function startIndoorBike(controller: Controller, notice: (message: string) => void) {
	void controller.send(encodeStart()).then((result) => {
		if (result.ok) return;
		notice(
			result.error === NO_REPLY
				? `The trainer did not answer Start. ${STALLED}`
				: `The trainer refused Start. ${result.error} Live data continues.`
		);
	});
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
	emit: (readings: Readings) => void,
	notice: (message: string | null) => void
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
		const channel = await takeControl(service, clock, notice);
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

/**
 * Listen to a rowing machine. The app never asks it for control and never writes to it: the rower sets
 * the resistance on the machine. One moment may come in several notifications, so the readings are kept
 * together until the last of them.
 */
async function openRower(
	data: BleCharacteristic,
	features: FtmsFeatures,
	emit: (readings: Readings) => void
): Promise<Result<Session>> {
	let moment: Readings = {};
	const stop = await notify(data, (bytes) => {
		const decoded = decodeRowerData(bytes);
		if (!decoded.ok) {
			// Half a moment would show an old reading as a new one.
			moment = {};
			return;
		}
		const { more, readings } = decoded.value;
		// A reading that comes twice starts a new moment, for a machine that never says which part is the last.
		if (Object.keys(readings).some((key) => key in moment)) {
			emit(moment);
			moment = {};
		}
		moment = { ...moment, ...readings };
		if (more) return;
		emit(moment);
		moment = {};
	});
	return ok({
		capabilities: capabilities({}, { power: true, cadence: true, speed: true, hr: features.hr }),
		control: {},
		close: stop
	});
}

/** The characteristic, or null when the machine does not have it. Other failures go on. */
const optional = (service: BleService, id: number) =>
	service.getCharacteristic(uuid(id)).catch((reason) => {
		if (reason instanceof DOMException && reason.name === 'NotFoundError') return null;
		throw reason;
	});

/**
 * Smart trainers, treadmills and rowing machines that speak FTMS, the standard Fitness Machine Service. On each
 * link it reads the machine features, then opens a treadmill, a rower or an indoor-bike session.
 */
export const ftmsProfile: BleProfile = {
	protocol: 'ftms',
	kind: 'trainer',
	services: [uuid(FTMS.service)],
	capabilities: capabilities(
		{ erg: true, resistance: true, slope: true, speed: true, incline: true },
		{ power: true, cadence: true, speed: true, hr: true }
	),
	/** Negotiate features on each link and select the kind of session by data UUID. */
	async open(server, emit, clock, notice) {
		const service = await server.getPrimaryService(uuid(FTMS.service));
		const features = decodeFeatures(await read(service, FTMS.feature));
		if (!features.ok) return features;
		// Identify the machine before issuing any command. Telemetry-only treadmills
		// need not advertise either target, and must never receive Start/Resume.
		const treadmill = await optional(service, FTMS.treadmillData);
		if (treadmill) return openTreadmill(service, treadmill, features.value, clock, emit, notice);
		// A machine that also reports as a bike stays the bike it always was.
		const bike = await optional(service, FTMS.indoorBikeData);
		const rower = bike ? null : await optional(service, FTMS.rowerData);
		if (rower) return openRower(rower, features.value, emit);
		const data = bike ?? (await service.getCharacteristic(uuid(FTMS.indoorBikeData)));
		// Unlike treadmill limits, a missing bike power range does not disable advertised ERG.
		const range = await read(service, FTMS.supportedPowerRange)
			.then(decodePowerRange)
			.catch(() => err('No supported power range.'));
		const requested = await takeControl(service, clock, notice);
		// A bike that only reports still gives its power, cadence and speed.
		if (!requested.ok && requested.error !== NO_CONTROL) return requested;
		const channel = requested.ok ? requested.value : null;
		const stops: (() => void)[] = [];
		if (channel) {
			stops.push(channel.close);
			startIndoorBike(channel, notice);
		}
		stops.push(
			await notify(data, (bytes) => {
				const decoded = decodeIndoorBikeData(bytes);
				if (decoded.ok) emit(decoded.value);
			})
		);
		const { cadence, hr, power } = features.value;
		const powerTarget = !!channel && features.value.powerTarget;
		const resistanceTarget = !!channel && features.value.resistanceTarget;
		const simulation = !!channel && features.value.simulation;
		/** Whether the rider now reads that the trainer cannot go as low or as high as asked. */
		let limited = false;
		return ok({
			capabilities: capabilities(
				{ erg: powerTarget, resistance: resistanceTarget, slope: simulation },
				{ power, cadence, speed: true, hr }
			),
			control: {
				...(powerTarget && {
					/**
					 * Ask for the nearest power the machine can give, and say so. Refusing would leave a
					 * recovery step at the watts of the interval before it.
					 */
					erg: async (watts: number) => {
						const nearest = range.ok ? withinRange(range.value, watts) : watts;
						const sent = await channel.send(encodePower(nearest));
						if (!sent.ok) return sent;
						if (nearest !== watts)
							notice(`Trainer ${nearest > watts ? 'minimum' : 'maximum'} ${nearest} W.`);
						else if (limited) notice(null);
						limited = nearest !== watts;
						return sent;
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

/** The nearest watts inside the machine's range; equal or inverted endpoints are ignored. */
const withinRange = ({ min, max }: PowerRange, watts: number) =>
	max > min ? Math.min(max, Math.max(min, watts)) : watts;

/** Smart trainers over the Bluetooth Fitness Machine Service. */
export const FtmsGateway = (deps: BleDeps) => bleGateway(ftmsProfile, deps);
