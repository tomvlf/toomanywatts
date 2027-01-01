// SPDX-License-Identifier: Apache-2.0
/**
 * @file The language of Tacx and similar trainers (FE-C). The fixed numbers mark the start, the
 * kind and the channel of a message; the ANT+ FE-C Device Profile and the ANT Message Protocol
 * define them. The addresses and the layouts of pages 49 and 51 were taken from another project;
 * THIRD-PARTY.md, Device codecs, names it.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { bytes, u16le } from './bytes';

/**
 * ANT+ FE-C tunnelled over BLE (Tacx/Shimano): one ANT message per write or notification.
 * These 128-bit vendor UUIDs identify the tunnel service and its two characteristics;
 * they are interoperability identifiers published in the ANT+ ecosystem.
 */
export const FEC = {
	service: '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e',
	notify: '6e40fec2-b5a3-f393-e0a9-e50e24dcca9e',
	write: '6e40fec3-b5a3-f393-e0a9-e50e24dcca9e'
} as const;
/** The byte every ANT message starts with, per the ANT Message Protocol. */
const SYNC = 0xa4;
/** Broadcast data message ID: no confirmation expected. */
const BROADCAST = 0x4e;
/** Acknowledged data message ID: asks for a confirmation. */
const ACKNOWLEDGED = 0x4f;
/** The ANT channel number used on the BLE tunnel. */
const CHANNEL = 0x05;
/**
 * ANT checksum: the XOR of every preceding byte including the sync byte. A valid
 * message XORs to zero when the checksum byte itself is included.
 */
function xor(data: ArrayLike<number>) {
	let sum = 0;
	for (let i = 0; i < data.length; i++) sum ^= data[i];
	return sum;
}

/** `[sync, length 9, broadcast, channel, page…8, XOR checksum]`. */
export function frame(page: readonly number[]) {
	const body = [SYNC, 9, BROADCAST, CHANNEL, ...page];
	return bytes(...body, xor(body));
}

/** Returns the 8-byte data page, `undefined` for non-data messages, or an error for corruption. */
export function unframe(message: Uint8Array): Result<Uint8Array> | undefined {
	if (message[0] !== SYNC || message.length < 4) return err('Not an ANT message.');
	// Length includes the channel byte but excludes sync, length, message ID and checksum.
	const length = message[1];
	if (message.length < length + 4) return err('Truncated ANT message.');
	if (xor(message.subarray(0, length + 4)) !== 0) return err('ANT checksum mismatch.');
	if ((message[2] !== BROADCAST && message[2] !== ACKNOWLEDGED) || length !== 9) return undefined;
	return ok(message.slice(4, 12));
}

/** The filler for places that mean "not used", per the FE-C data page definitions. */
const RESERVED = 0xff;
/**
 * Page 48 (0x30), Basic Resistance: total resistance in 0.5 % steps at byte 7;
 * bytes 1–6 are reserved.
 */
export const encodeResistance = (percent: number) =>
	frame([0x30, ...Array(6).fill(RESERVED), Math.round(percent * 2)]);
/**
 * Page 49 (0x31), Target Power: target power in 0.25 W units as a little-endian
 * 16-bit value at bytes 6–7; bytes 1–5 are reserved.
 */
export const encodeTargetPower = (watts: number) =>
	frame([0x31, ...Array(5).fill(RESERVED), ...u16le(Math.round(watts * 4))]);
/**
 * Page 51 (0x33), Track Resistance: grade in 0.01 % units offset by +200 % as a
 * little-endian 16-bit value at bytes 5–6; byte 7 is the rolling resistance
 * coefficient (0xFF = trainer default); bytes 1–4 are reserved.
 */
export const encodeTrackResistance = (grade: number) =>
	frame([0x33, ...Array(4).fill(RESERVED), ...u16le(Math.round((grade + 200) * 100)), RESERVED]);

/** The readings one FE-C data page carries; a field the page does not include is absent. */
export type FecReadings = Partial<Record<'power' | 'cadence' | 'speed' | 'hr', number | null>>;
/**
 * Page 16 (0x10, General FE Data) carries speed at bytes 4–5 (mm/s, little-endian)
 * and heart rate at byte 6. Page 25 (0x19, Specific Trainer Data) carries cadence
 * at byte 2 and instantaneous power at bytes 5–6 (lower 12 bits). Other pages carry
 * nothing we display. 0xFF-style sentinels mean the field is invalid.
 */
export function decodePage(page: Uint8Array): FecReadings | undefined {
	// unframe guarantees an eight-byte page; 0xFF-style sentinels are missing, not measurements.
	const view = new DataView(page.buffer, page.byteOffset, page.byteLength);
	if (page[0] === 0x10) {
		// Speed is millimetres per second on the wire; heart rate zero also denotes no signal.
		const speed = view.getUint16(4, true);
		return {
			speed: speed === 0xffff ? null : (speed / 1000) * 3.6,
			hr: page[6] === 0xff || page[6] === 0 ? null : page[6]
		};
	}
	if (page[0] === 0x19) {
		// The upper nibble carries trainer status; only the low 12 bits are instantaneous watts.
		const power = view.getUint16(5, true) & 0x0fff;
		return {
			cadence: page[2] === 0xff ? null : page[2],
			power: power === 0x0fff ? null : power
		};
	}
	return undefined;
}
