// SPDX-License-Identifier: Apache-2.0
/**
 * @file Devices send and expect rows of bytes. These helpers turn bytes into numbers and back.
 */

/** Little-endian cursor that reports truncation instead of reading past the end. */
export function reader(bytes: Uint8Array) {
	// A packet may be a slice of a larger Bluetooth buffer; never expose neighbouring bytes.
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let at = 0;
	/** Advance only after a complete read; packet decoders translate RangeError to a failed Result. */
	const take = (size: number, read: (offset: number) => number) => {
		if (at + size > bytes.byteLength) throw new RangeError('truncated');
		const value = read(at);
		at += size;
		return value;
	};
	return {
		/** Consume a single unsigned octet, e.g. measurement flags or heart rate. */
		u8: () => take(1, (o) => view.getUint8(o)),
		/** Read an unsigned word for fields such as event ticks and scaled speeds. */
		u16: () => take(2, (o) => view.getUint16(o, true)),
		/** Preserve the sign of two's-complement readings such as incline or power. */
		s16: () => take(2, (o) => view.getInt16(o, true)),
		/** Reassemble FTMS distance from a low word and high byte without consuming a fourth byte. */
		u24: () => take(3, (o) => view.getUint16(o, true) + (view.getUint8(o + 2) << 16)),
		/** Keep feature masks and wheel counters unsigned even when their high bit is set. */
		u32: () => take(4, (o) => view.getUint32(o, true)),
		/** Consume an ignored field of known nonnegative size, still detecting truncated packets. */
		skip: (size: number) => take(size, () => 0)
	};
}
/** The little-endian cursor `reader()` returns; every read checks the packet is long enough. */
export type Reader = ReturnType<typeof reader>;

/** Assemble protocol octets into one GATT payload; encoders supply already scaled values. */
export const bytes = (...values: number[]) => Uint8Array.from(values);
/** Split the low 16 bits into wire order for spreading into a command. */
export const u16le = (value: number) => [value & 0xff, (value >> 8) & 0xff];
/** Encode signed target fields as little-endian two's complement, assuming validated range. */
export const s16le = (value: number) => u16le(value < 0 ? value + 0x10000 : value);
/** Format a packet as space-separated octets for byte-exact trace comparisons. */
export const hex = (data: Uint8Array) =>
	[...data].map((value) => value.toString(16).padStart(2, '0')).join(' ');
/** Replay trusted fixture traces containing whitespace-separated hexadecimal bytes. */
export const fromHex = (text: string) =>
	Uint8Array.from(
		text
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.map((pair) => Number.parseInt(pair, 16))
	);
