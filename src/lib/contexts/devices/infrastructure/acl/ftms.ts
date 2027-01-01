// SPDX-License-Identifier: Apache-2.0
/**
 * @file Codec for the Bluetooth SIG Fitness Machine Service (FTMS 1.0). Decoders turn
 * notification bytes into typed readings; encoders pack control targets into the byte
 * layouts the specification defines. All field positions, flag bits, scaling factors and
 * op codes are facts from the public FTMS specification, not from any prior implementation.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { bytes, reader, s16le, u16le, type Reader } from './bytes';

/** Service and characteristic assigned numbers (Bluetooth SIG, FTMS 1.0 §3). */
export const FTMS = {
	service: 0x1826,
	feature: 0x2acc,
	treadmillData: 0x2acd,
	rowerData: 0x2ad1,
	indoorBikeData: 0x2ad2,
	supportedSpeedRange: 0x2ad4,
	supportedInclinationRange: 0x2ad5,
	supportedPowerRange: 0x2ad8,
	controlPoint: 0x2ad9,
	machineStatus: 0x2ada
} as const;

/* --------------------------------------------------------------------------
 * Indoor Bike Data (0x2AD2, FTMS 1.0 §4.9)
 * ------------------------------------------------------------------------ */

/** Readings extracted from one Indoor Bike Data notification. */
export type IndoorBikeData = Readonly<{
	speed: number | null;
	cadence: number | null;
	distance: number | null;
	resistance: number | null;
	power: number | null;
	hr: number | null;
	elapsed: number | null;
}>;

/**
 * One optional field in the Indoor Bike Data flag layout. Fields appear on the wire in
 * flag-bit order; each entry names its bit, byte width, and how to scale the raw integer.
 * Bit 0 is special: the specification inverts it ("More Data"), so instantaneous speed
 * is present when the bit is CLEAR, not set.
 */
type BikeField = {
	bit: number;
	size: number;
	read: (r: Reader) => number;
	key?: keyof IndoorBikeData;
	/** When true, the field is present if the flag bit is CLEAR (only bit 0). */
	inverted?: boolean;
	/** Post-process the raw value (e.g. zero heart rate means "no strap"). */
	map?: (raw: number) => number | null;
};

const BIKE_FIELDS: readonly BikeField[] = [
	{ bit: 0, size: 2, read: (r) => r.u16(), key: 'speed', inverted: true, map: (v) => v / 100 },
	{ bit: 1, size: 2, read: (r) => r.u16() }, // average speed — not displayed
	{ bit: 2, size: 2, read: (r) => r.u16(), key: 'cadence', map: (v) => v / 2 },
	{ bit: 3, size: 2, read: (r) => r.u16() }, // average cadence — not displayed
	{ bit: 4, size: 3, read: (r) => r.u24(), key: 'distance' },
	{ bit: 5, size: 2, read: (r) => r.s16(), key: 'resistance' },
	{ bit: 6, size: 2, read: (r) => r.s16(), key: 'power' },
	{ bit: 7, size: 2, read: (r) => r.s16() }, // average power — not displayed
	{ bit: 8, size: 5, read: (r) => (r.skip(5), 0) }, // energy block — not displayed
	{
		bit: 9,
		size: 1,
		read: (r) => r.u8(),
		key: 'hr',
		// A trainer without a paired strap still sets the flag and sends 0: unknown, not 0 bpm.
		map: (v) => (v === 0 ? null : v)
	},
	{ bit: 10, size: 1, read: (r) => (r.skip(1), 0) }, // metabolic equivalent — not displayed
	{ bit: 11, size: 2, read: (r) => r.u16(), key: 'elapsed' },
	{ bit: 12, size: 2, read: (r) => r.u16() } // remaining time — not displayed
];

/**
 * Decode an Indoor Bike Data notification. Fields are consumed in flag-bit order; a
 * packet shorter than its flags announce is rejected rather than shifting later fields.
 */
export function decodeIndoorBikeData(data: Uint8Array): Result<IndoorBikeData> {
	try {
		const read = reader(data);
		const flags = read.u16();
		const result: Record<string, number | null> = {
			speed: null,
			cadence: null,
			distance: null,
			resistance: null,
			power: null,
			hr: null,
			elapsed: null
		};
		for (const field of BIKE_FIELDS) {
			const present = field.inverted ? (flags & (1 << field.bit)) === 0 : (flags & (1 << field.bit)) !== 0;
			if (!present) continue;
			const raw = field.read(read);
			if (field.key) result[field.key] = field.map ? field.map(raw) : raw;
		}
		return ok(result as IndoorBikeData);
	} catch {
		return err('Truncated indoor bike data.');
	}
}

/* --------------------------------------------------------------------------
 * Treadmill Data (0x2ACD, FTMS 1.0 §4.10)
 * ------------------------------------------------------------------------ */

/** Readings extracted from one Treadmill Data notification. */
export type TreadmillData = Readonly<{
	speed: number | null;
	incline: number | null;
	distance: number | null;
	hr: number | null;
	elapsed: number | null;
}>;

/** One optional field in the Treadmill Data flag layout (FTMS 1.0 §4.10). */
type TreadmillField = {
	bit: number;
	read: (r: Reader) => number;
	key?: keyof TreadmillData;
	inverted?: boolean;
	map?: (raw: number) => number | null;
};

const TREADMILL_FIELDS: readonly TreadmillField[] = [
	{ bit: 0, read: (r) => r.u16(), key: 'speed', inverted: true, map: (v) => v / 100 },
	{ bit: 1, read: (r) => r.u16() }, // average speed
	{ bit: 2, read: (r) => r.u24(), key: 'distance' },
	// Bit 3 carries two consecutive sint16 values: inclination, then ramp angle setting.
	{ bit: 3, read: (r) => r.s16(), key: 'incline', map: (v) => v / 10 },
	{ bit: 4, read: (r) => (r.skip(4), 0) }, // elevation gain (positive + negative uint16)
	{ bit: 5, read: (r) => (r.skip(1), 0) }, // instantaneous pace
	{ bit: 6, read: (r) => (r.skip(1), 0) }, // average pace
	{ bit: 7, read: (r) => (r.skip(5), 0) }, // energy block
	{ bit: 8, read: (r) => r.u8(), key: 'hr', map: (v) => (v === 0 ? null : v) },
	{ bit: 9, read: (r) => (r.skip(1), 0) }, // metabolic equivalent
	{ bit: 10, read: (r) => r.u16(), key: 'elapsed' },
	{ bit: 11, read: (r) => r.u16() }, // remaining time
	{ bit: 12, read: (r) => (r.skip(4), 0) } // force on belt (sint16) + power output (sint16)
];

/** Decode a Treadmill Data notification; same flag-ordered consumption as bike data. */
export function decodeTreadmillData(data: Uint8Array): Result<TreadmillData> {
	try {
		const read = reader(data);
		const flags = read.u16();
		const result: Record<string, number | null> = {
			speed: null,
			incline: null,
			distance: null,
			hr: null,
			elapsed: null
		};
		for (const field of TREADMILL_FIELDS) {
			const present = field.inverted ? (flags & (1 << field.bit)) === 0 : (flags & (1 << field.bit)) !== 0;
			if (!present) continue;
			const raw = field.read(read);
			if (field.key) result[field.key] = field.map ? field.map(raw) : raw;
			// Bit 3 announces two fields; consume the ramp angle right after the incline.
			if (field.bit === 3) read.skip(2);
		}
		return ok(result as TreadmillData);
	} catch {
		return err('Truncated treadmill data.');
	}
}

/* --------------------------------------------------------------------------
 * Rower Data (0x2AD1, GATT Specification Supplement §3.213)
 * ------------------------------------------------------------------------ */

/** What one Rower Data notification holds. Only the fields that were sent are there. */
export type RowerData = Readonly<{
	/** True when the same moment goes on in the next notification. */
	more: boolean;
	/** The readings in this notification; null for a field sent without a value. */
	readings: Readonly<Partial<Record<'cadence' | 'speed' | 'power' | 'hr', number | null>>>;
}>;

/** One optional field in the Rower Data flag layout. */
type RowerField = {
	/** The flag bit of the field. */
	bit: number;
	/** Takes the field from the message. */
	read: (r: Reader) => number;
	/** The reading it gives; without one the app does not use the field. */
	key?: keyof RowerData['readings'];
	/** Turns the raw number into the app's unit. */
	map?: (raw: number) => number | null;
};

const ROWER_FIELDS: readonly RowerField[] = [
	// Stroke rate in half strokes a minute, and then the strokes so far. Like a bike's speed they are
	// there when bit 0 is CLEAR.
	{ bit: 0, read: (r) => r.u8(), key: 'cadence', map: (v) => v / 2 },
	{ bit: 1, read: (r) => r.u8() }, // average stroke rate
	{ bit: 2, read: (r) => r.u24() }, // total distance
	// Seconds per 500 m. Nobody rows 500 m in no time: 0 means that there is no pace.
	{ bit: 3, read: (r) => r.u16(), key: 'speed', map: (v) => (v === 0 ? null : 1800 / v) },
	{ bit: 4, read: (r) => r.u16() }, // average pace
	{ bit: 5, read: (r) => r.s16(), key: 'power' },
	{ bit: 6, read: (r) => r.s16() }, // average power
	{ bit: 7, read: (r) => r.u8() }, // resistance level
	{ bit: 8, read: (r) => (r.skip(5), 0) }, // energy block
	{ bit: 9, read: (r) => r.u8(), key: 'hr', map: (v) => (v === 0 ? null : v) },
	{ bit: 10, read: (r) => r.u8() }, // metabolic equivalent
	{ bit: 11, read: (r) => r.u16() }, // elapsed time
	{ bit: 12, read: (r) => r.u16() } // remaining time
];

/** Decode a Rower Data notification; the same flag-ordered consumption as bike data. */
export function decodeRowerData(data: Uint8Array): Result<RowerData> {
	try {
		const read = reader(data);
		const flags = read.u16();
		const more = (flags & 1) !== 0;
		const readings: Record<string, number | null> = {};
		for (const field of ROWER_FIELDS) {
			const present = field.bit === 0 ? !more : (flags & (1 << field.bit)) !== 0;
			if (!present) continue;
			const raw = field.read(read);
			if (field.key) readings[field.key] = field.map ? field.map(raw) : raw;
			// Bit 0 announces two fields; the count of strokes follows the stroke rate.
			if (field.bit === 0) read.skip(2);
		}
		return ok({ more, readings });
	} catch {
		return err('Truncated rower data.');
	}
}

/* --------------------------------------------------------------------------
 * Fitness Machine Feature (0x2ACC, FTMS 1.0 §4.3)
 * ------------------------------------------------------------------------ */

/** Capability flags decoded from the two 32-bit feature words. */
export type FtmsFeatures = Readonly<{
	cadence: boolean;
	hr: boolean;
	power: boolean;
	speedTarget: boolean;
	inclineTarget: boolean;
	resistanceTarget: boolean;
	powerTarget: boolean;
	simulation: boolean;
}>;

/** Machine-feature bit indices we display (FTMS 1.0 §4.3.1, Table 4.3). */
const MACHINE_BITS = { cadence: 1, hr: 10, power: 14 } as const;
/** Target-setting bit indices we act on (FTMS 1.0 §4.3.2, Table 4.4). */
const TARGET_BITS = { speedTarget: 0, inclineTarget: 1, resistanceTarget: 2, powerTarget: 3, simulation: 13 } as const;

/** Decode the 8-byte Feature characteristic: uint32 machine flags, then uint32 target flags. */
export function decodeFeatures(data: Uint8Array): Result<FtmsFeatures> {
	try {
		const read = reader(data);
		const machine = read.u32();
		const target = read.u32();
		/** Test whether one bit is set in a 32-bit feature word. */
		const bit = (word: number, index: number) => (word & (1 << index)) !== 0;
		return ok({
			cadence: bit(machine, MACHINE_BITS.cadence),
			hr: bit(machine, MACHINE_BITS.hr),
			power: bit(machine, MACHINE_BITS.power),
			speedTarget: bit(target, TARGET_BITS.speedTarget),
			inclineTarget: bit(target, TARGET_BITS.inclineTarget),
			resistanceTarget: bit(target, TARGET_BITS.resistanceTarget),
			powerTarget: bit(target, TARGET_BITS.powerTarget),
			simulation: bit(target, TARGET_BITS.simulation)
		});
	} catch {
		return err('Truncated fitness machine features.');
	}
}

/* --------------------------------------------------------------------------
 * Supported ranges (0x2AD4, 0x2AD5, 0x2AD8)
 * ------------------------------------------------------------------------ */

/** Inclusive minimum, maximum and increment in the target's application units. */
export type TargetRange = Readonly<{ min: number; max: number; inc: number }>;
/** The ERG watt range a trainer accepts (Supported Power Range 0x2AD8). */
export type PowerRange = TargetRange;

/** Decode Supported Power Range (0x2AD8): sint16 min, sint16 max, uint16 increment, all watts. */
export function decodePowerRange(data: Uint8Array): Result<PowerRange> {
	try {
		const read = reader(data);
		return ok({ min: read.s16(), max: read.s16(), inc: read.u16() });
	} catch {
		return err('Truncated supported power range.');
	}
}

/**
 * Decode a treadmill range characteristic. Speed (0x2AD4) uses unsigned hundredths of
 * km/h; inclination (0x2AD5) uses signed tenths of a percent. Rejects reversed bounds
 * and a zero increment, which would make step validation impossible.
 */
function decodeTreadmillRange(data: Uint8Array, signed: boolean, scale: number): Result<TargetRange> {
	try {
		const read = reader(data);
		const next = signed ? read.s16 : read.u16;
		const min = next() / scale;
		const max = next() / scale;
		const inc = read.u16() / scale;
		if (min > max || inc === 0) return err('Invalid treadmill range.');
		return ok({ min, max, inc });
	} catch {
		return err('Truncated treadmill range.');
	}
}

/** Decode Supported Speed Range (0x2AD4): unsigned hundredths of a km/h. */
export const decodeSpeedRange = (data: Uint8Array) => decodeTreadmillRange(data, false, 100);
/** Decode Supported Inclination Range (0x2AD5): signed tenths of a percent. */
export const decodeInclineRange = (data: Uint8Array) => decodeTreadmillRange(data, true, 10);

/* --------------------------------------------------------------------------
 * Control Point (0x2AD9, FTMS 1.0 §4.16)
 * ------------------------------------------------------------------------ */

/** Control Point op codes (FTMS 1.0 §4.16.1, Table 4.16.1). */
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

/** Encode Request Control (op 0x00): ask for control-point ownership. */
export const encodeRequestControl = () => bytes(OP.requestControl);
/** Encode Start/Resume (op 0x07): begin the machine session; bike setup only. */
export const encodeStart = () => bytes(OP.start);

/** Set Target Speed: uint16 in 0.01 km/h (FTMS 1.0 §4.16.2.3). */
export const encodeSpeed = (kmh: number) => bytes(OP.speed, ...u16le(Math.round(kmh * 100)));

/** Set Target Inclination: sint16 in 0.1 % (FTMS 1.0 §4.16.2.4). */
export const encodeIncline = (percent: number) => bytes(OP.incline, ...s16le(Math.round(percent * 10)));

/** Set Target Resistance Level: uint8 in 1 % steps as most trainers implement it. */
export const encodeResistance = (percent: number) => bytes(OP.resistance, Math.round(percent));

/** Set Target Power: sint16 in 1 W (FTMS 1.0 §4.16.2.6). */
export const encodePower = (watts: number) => bytes(OP.power, ...s16le(Math.round(watts)));

/** Parameters for Set Indoor Bike Simulation Parameters (FTMS 1.0 §4.16.2.18). */
export type Simulation = Readonly<{ wind?: number; grade: number; crr?: number; cw?: number }>;

/**
 * Encode simulation parameters: wind sint16 in 0.001 m/s, grade sint16 in 0.01 %,
 * crr uint8 in 0.0001, cw uint8 in 0.01 kg/m. Defaults match still air and a
 * typical road bike on asphalt.
 */
export const encodeSimulation = ({ wind = 0, grade, crr = 0.004, cw = 0.51 }: Simulation) =>
	bytes(
		OP.simulation,
		...s16le(Math.round(wind * 1000)),
		...s16le(Math.round(grade * 100)),
		Math.round(crr * 10000),
		Math.round(cw * 100)
	);

/* --------------------------------------------------------------------------
 * Machine Status (0x2ADA) and Control Point responses
 * ------------------------------------------------------------------------ */

/** Result code meaning control was not permitted (FTMS 1.0 §4.16.2.22). */
export const NOT_PERMITTED = 0x05;

/**
 * Machine Status op codes that terminate control ownership: Reset (0x01) per
 * FTMS 1.0 §4.16.2.1, and Control Permission Lost (0xFF). After either, the next
 * command must be preceded by Request Control.
 */
export const endsControl = (status: Uint8Array) => status[0] === 0x01 || status[0] === 0xff;

/** Human-readable messages for Control Point result codes (FTMS 1.0 §4.16.2.22). */
const RESULT_MESSAGES: Record<number, string> = {
	2: 'The trainer does not support this command.',
	3: 'The trainer rejected the value.',
	4: 'The trainer could not apply the command.',
	5: 'The trainer did not grant control.'
};

/**
 * Interpret a Control Point response indication `[0x80, request op, result code]`.
 * Returns `undefined` when the reply answers a different request than the one sent.
 */
export function decodeResponse(request: Uint8Array, reply: Uint8Array): Result<void> | undefined {
	if (reply.length < 3 || reply[0] !== OP.response || reply[1] !== request[0]) return undefined;
	return reply[2] === 1
		? ok(undefined)
		: err(RESULT_MESSAGES[reply[2]] ?? 'The trainer reported an error.');
}
