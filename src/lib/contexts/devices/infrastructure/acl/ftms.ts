// SPDX-License-Identifier: Apache-2.0
/**
 * @file The language of most smart trainers and treadmills (FTMS, the Bluetooth standard for fitness
 * machines). Here messages of bytes become readings, and requests become bytes. The numbers written
 * as 0x… come from that standard.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { bytes, reader, s16le, u16le } from './bytes';

/** Bluetooth SIG Fitness Machine Service (FTMS 1.0). */
export const FTMS = {
	service: 0x1826,
	feature: 0x2acc,
	treadmillData: 0x2acd,
	indoorBikeData: 0x2ad2,
	supportedSpeedRange: 0x2ad4,
	supportedInclinationRange: 0x2ad5,
	supportedPowerRange: 0x2ad8,
	controlPoint: 0x2ad9,
	machineStatus: 0x2ada
} as const;

/** Bike packet in km/h, rpm, metres, raw resistance level, watts, bpm and elapsed seconds. */
export type IndoorBikeData = Readonly<{
	/** Kilometres per hour. */
	speed: number | null;
	/** Turns of the pedals per minute. */
	cadence: number | null;
	/** Metres since the start. */
	distance: number | null;
	/** The trainer's own resistance scale. */
	resistance: number | null;
	/** Watts. */
	power: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Seconds since the start. */
	elapsed: number | null;
}>;

/** Indoor Bike Data (FTMS 4.9). Bit 0 set means "more data": instantaneous speed is absent. */
export function decodeIndoorBikeData(data: Uint8Array): Result<IndoorBikeData> {
	try {
		const read = reader(data);
		const flags = read.u16();
		/** Test this packet's layout before consuming or skipping each optional field in order. */
		const has = (bit: number) => (flags & (1 << bit)) !== 0;
		const speed = has(0) ? null : read.u16() / 100;
		if (has(1)) read.skip(2);
		const cadence = has(2) ? read.u16() / 2 : null;
		if (has(3)) read.skip(2);
		const distance = has(4) ? read.u24() : null;
		const resistance = has(5) ? read.s16() : null;
		const power = has(6) ? read.s16() : null;
		// Average power and the energy block precede heart rate, even when not displayed.
		if (has(7)) read.skip(2);
		if (has(8)) read.skip(5);
		// Trainers without a paired strap still set the flag and send 0: unknown, not 0 bpm.
		const hr = (has(9) ? read.u8() : null) || null;
		if (has(10)) read.skip(1);
		const elapsed = has(11) ? read.u16() : null;
		if (has(12)) read.skip(2);
		return ok({ speed, cadence, distance, resistance, power, hr, elapsed });
	} catch {
		return err('Truncated indoor bike data.');
	}
}

/** Belt speed in km/h, signed incline in percent, distance in metres, bpm and elapsed seconds. */
export type TreadmillData = Readonly<{
	/** Kilometres per hour. */
	speed: number | null;
	/** % uphill; below zero is downhill. */
	incline: number | null;
	/** Metres since the start. */
	distance: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Seconds since the start. */
	elapsed: number | null;
}>;

/** Treadmill Data (0x2ACD) has a different flags layout from Indoor Bike Data. */
export function decodeTreadmillData(data: Uint8Array): Result<TreadmillData> {
	try {
		const read = reader(data);
		const flags = read.u16();
		/** Interpret treadmill flags, including the inverted presence rule for speed at bit zero. */
		const has = (bit: number) => (flags & (1 << bit)) !== 0;
		const speed = has(0) ? null : read.u16() / 100;
		if (has(1)) read.skip(2);
		const distance = has(2) ? read.u24() : null;
		const incline = has(3) ? read.s16() / 10 : null;
		if (has(3)) read.skip(2); // Ramp angle
		if (has(4)) read.skip(4); // Positive and negative elevation gain
		if (has(5)) read.skip(1);
		if (has(6)) read.skip(1);
		if (has(7)) read.skip(5);
		const hr = has(8) ? read.u8() : null;
		if (has(9)) read.skip(1);
		const elapsed = has(10) ? read.u16() : null;
		if (has(11)) read.skip(2);
		if (has(12)) read.skip(4); // Belt force and output aren't cycling power.
		return ok({ speed, distance, incline, hr: hr || null, elapsed });
	} catch {
		return err('Truncated treadmill data.');
	}
}

/**
 * What a fitness machine says it can measure and which targets it accepts (FTMS Feature
 * characteristic). Reading a metric never implies the matching target is supported.
 */
export type FtmsFeatures = Readonly<{
	/** Whether it measures the turns of the pedals. */
	cadence: boolean;
	/** Whether it passes on a heart rate. */
	hr: boolean;
	/** Whether it measures power. */
	power: boolean;
	/** Whether its speed can be set. */
	speedTarget: boolean;
	/** Whether its incline can be set. */
	inclineTarget: boolean;
	/** Whether its resistance can be set. */
	resistanceTarget: boolean;
	/** Whether it can hold a set power (ERG). */
	powerTarget: boolean;
	/** Whether it can imitate a hill. */
	simulation: boolean;
}>;
/** Fitness Machine Feature (FTMS 4.3): machine features, then target setting features. */
export function decodeFeatures(data: Uint8Array): Result<FtmsFeatures> {
	try {
		const read = reader(data);
		const machine = read.u32();
		const target = read.u32();
		/** Test a bit in its own feature word: reading a metric never implies target support. */
		const bit = (field: number, index: number) => (field & (1 << index)) !== 0;
		return ok({
			cadence: bit(machine, 1),
			hr: bit(machine, 10),
			power: bit(machine, 14),
			speedTarget: bit(target, 0),
			inclineTarget: bit(target, 1),
			resistanceTarget: bit(target, 2),
			powerTarget: bit(target, 3),
			simulation: bit(target, 13)
		});
	} catch {
		return err('Truncated fitness machine features.');
	}
}

/** Inclusive limits and increment from min, all in the target's application units. */
export type TargetRange = Readonly<{ min: number; max: number; inc: number }>;
/**
 * The ERG range a trainer accepts in watts (Supported Power Range); targets outside it are
 * rejected.
 */
export type PowerRange = TargetRange;
/** Decode signed watt bounds and an unsigned watt increment; the bike gateway checks bounds. */
export function decodePowerRange(data: Uint8Array): Result<PowerRange> {
	try {
		const read = reader(data);
		return ok({ min: read.s16(), max: read.s16(), inc: read.u16() });
	} catch {
		return err('Truncated supported power range.');
	}
}

/** Scale belt limits and the unsigned step, rejecting truncation, reversed bounds or a zero step. */
function treadmillRange(data: Uint8Array, signed: boolean, scale: number): Result<TargetRange> {
	try {
		const read = reader(data);
		const value = signed ? read.s16 : read.u16;
		const min = value() / scale;
		const max = value() / scale;
		const inc = read.u16() / scale;
		if (min > max || !inc) return err('Invalid treadmill range.');
		return ok({ min, max, inc });
	} catch {
		return err('Truncated treadmill range.');
	}
}

/** Convert the supported unsigned speed range from hundredths of a km/h. */
export const decodeSpeedRange = (data: Uint8Array) => treadmillRange(data, false, 100);
/** Convert signed inclination bounds from tenths of a percent, preserving declines. */
export const decodeInclineRange = (data: Uint8Array) => treadmillRange(data, true, 10);

/** FTMS Control Point opcodes, as numbered in the FTMS specification. */
export const OP = {
	requestControl: 0x00,
	reset: 0x01,
	speed: 0x02,
	incline: 0x03,
	resistance: 0x04,
	power: 0x05,
	start: 0x07,
	simulation: 0x11,
	response: 0x80
} as const;
/** Ask for control-point ownership without starting the machine. */
export const encodeRequestControl = () => bytes(OP.requestControl);
/** Encode Start/Resume for bike setup only; treadmill sessions must never send it automatically. */
export const encodeStart = () => bytes(OP.start);
/** Pack an explicit, range-checked belt speed as unsigned hundredths of a km/h. */
export const encodeSpeed = (kmh: number) => bytes(OP.speed, ...u16le(Math.round(kmh * 100)));
/** Pack a validated treadmill incline as signed tenths of a percent. */
export const encodeIncline = (percent: number) =>
	bytes(OP.incline, ...s16le(Math.round(percent * 10)));
/** Resistance level as one unsigned byte in percent, as most trainers accept (spec: 0.1 resolution). */
export const encodeResistance = (percent: number) => bytes(OP.resistance, Math.round(percent));
/** Encode a nonnegative bike ERG target in whole watts. */
export const encodePower = (watts: number) => bytes(OP.power, ...u16le(Math.round(watts)));
/**
 * Inputs for slope mode: wind (m/s), grade (%), rolling resistance coefficient and wind
 * resistance (kg/m). Unset values take the defaults in `encodeSimulation`.
 */
export type Simulation = Readonly<{ wind?: number; grade: number; crr?: number; cw?: number }>;
/** Indoor Bike Simulation Parameters: wind 0.001 m/s, grade 0.01 %, crr 0.0001, cw 0.01 kg/m. */
export const encodeSimulation = ({ wind = 0, grade, crr = 0.004, cw = 0.51 }: Simulation) =>
	bytes(
		OP.simulation,
		...s16le(Math.round(wind * 1000)),
		...s16le(Math.round(grade * 100)),
		Math.round(crr * 10000),
		Math.round(cw * 100)
	);

/** Result code for Control Not Permitted: the machine no longer counts us as its controller. */
export const NOT_PERMITTED = 0x05;
/**
 * Fitness Machine Status op codes after which control must be requested again: Reset (0x01) and
 * Control Permission Lost (0xFF). S1 §4.16.2.1 ends control on Reset; treating a reported Reset
 * the same way costs one extra Request Control at most.
 */
export const endsControl = (status: Uint8Array) => status[0] === 0x01 || status[0] === 0xff;

/** What the rider reads when the trainer refuses, by the standard's answer number. */
const RESULTS: Record<number, string> = {
	2: 'The trainer does not support this command.',
	3: 'The trainer rejected the value.',
	4: 'The trainer could not apply the command.',
	5: 'The trainer did not grant control.'
};
/** Control Point response `[0x80, request opcode, result]`; `undefined` when it answers another request. */
export function decodeResponse(request: Uint8Array, reply: Uint8Array): Result<void> | undefined {
	if (reply.length < 3 || reply[0] !== OP.response || reply[1] !== request[0]) return undefined;
	return reply[2] === 1
		? ok(undefined)
		: err(RESULTS[reply[2]] ?? 'The trainer reported an error.');
}
