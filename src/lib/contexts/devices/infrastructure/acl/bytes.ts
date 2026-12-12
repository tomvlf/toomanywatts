/** Little-endian cursor that reports truncation instead of reading past the end. */
export function reader(bytes: Uint8Array) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let at = 0;
	const take = (size: number, read: (offset: number) => number) => {
		if (at + size > bytes.byteLength) throw new RangeError('truncated');
		const value = read(at);
		at += size;
		return value;
	};
	return {
		u8: () => take(1, (o) => view.getUint8(o)),
		u16: () => take(2, (o) => view.getUint16(o, true)),
		s16: () => take(2, (o) => view.getInt16(o, true)),
		u24: () => take(3, (o) => view.getUint16(o, true) + (view.getUint8(o + 2) << 16)),
		u32: () => take(4, (o) => view.getUint32(o, true)),
		skip: (size: number) => take(size, () => 0)
	};
}
export type Reader = ReturnType<typeof reader>;

export const bytes = (...values: number[]) => Uint8Array.from(values);
export const u16le = (value: number) => [value & 0xff, (value >> 8) & 0xff];
export const s16le = (value: number) => u16le(value < 0 ? value + 0x10000 : value);
export const hex = (data: Uint8Array) =>
	[...data].map((value) => value.toString(16).padStart(2, '0')).join(' ');
export const fromHex = (text: string) =>
	Uint8Array.from(
		text
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.map((pair) => Number.parseInt(pair, 16))
	);
