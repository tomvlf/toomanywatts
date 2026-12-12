// SPDX-License-Identifier: Apache-2.0
import { ok, err, type Result } from '$lib/shared-kernel/types';
import { bytes, u16le } from './bytes';

/** Wahoo KICKR control characteristic, exposed inside the Cycling Power service. */
export const WCPS = {
	service: 0x1818,
	measurement: 0x2a63,
	control: 'a026e005-0a7d-4ab3-97fa-f1500f9feb8b'
} as const;

export const OP = {
	unlock: 0x20,
	resistance: 0x40,
	erg: 0x42,
	sim: 0x43,
	grade: 0x46,
	wheelCircumference: 0x48
} as const;

/** Saturate and truncate scaled WCPS counts before packing; domain validation precedes encoding. */
const u16 = (value: number) => u16le(Math.trunc(Math.min(0xffff, Math.max(0, value))));
/** Begin KICKR initialization with the fixed WCPS unlock payload before sending mode commands. */
export const encodeUnlock = () => bytes(OP.unlock, 0xee, 0xfc);
/** Resistance fraction 0–1, inverted onto 14 bits as qdomyos-zwift does. */
export const encodeResistance = (percent: number) =>
	bytes(OP.resistance, ...u16((1 - percent / 100) * 16383));
/** Encode a whole-watt constant-power target, which takes the trainer out of SIM mode. */
export const encodeErg = (watts: number) => bytes(OP.erg, ...u16(Math.round(watts)));
/** Simulation mode: rider+bike weight 0.01 kg, rolling resistance 0.001, wind resistance 0.001. */
export const encodeSimMode = ({ weight, crr, cw }: { weight: number; crr: number; cw: number }) =>
	bytes(OP.sim, ...u16(weight * 100), ...u16(crr * 1000), ...u16(cw * 1000));
/** Grade percent mapped from −100…100 % onto 0…65535 (0x7FFF is flat). */
export const encodeGrade = (percent: number) =>
	bytes(OP.grade, ...u16(((Math.min(1, Math.max(-1, percent / 100)) + 1) * 65535) / 2));
/** Convert wheel circumference from millimetres to the trainer's tenths of a millimetre. */
export const encodeWheelCircumference = (millimetres: number) =>
	bytes(OP.wheelCircumference, ...u16(millimetres * 10));

/** Replies are `[status, request opcode, …]`, status 1 meaning success. */
export function decodeReply(request: Uint8Array, reply: Uint8Array): Result<void> | undefined {
	if (reply.length < 2 || reply[1] !== request[0]) return undefined;
	return reply[0] === 1 ? ok(undefined) : err('The trainer rejected the command.');
}

/** qdomyos-zwift init: total weight, crr 0.004, wind resistance 0.4, 700×25C wheel. */
export const SIM_DEFAULTS = { weight: 80, crr: 0.004, cw: 0.4 } as const;
export const WHEEL_MM = 2105;
