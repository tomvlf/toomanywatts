// SPDX-License-Identifier: Apache-2.0
/**
 * @file Opens and makes ZIP archives, such as the big export from Strava. Every size and name is checked
 * before anything is unpacked, because a small harmful archive can grow to fill a phone.
 */

import { Inflate, zipSync, type Zippable } from 'fflate';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { collectBytes, FORMAT_LIMITS } from './limits';

/** An archive that is read in pieces, so a multi-gigabyte export never sits in memory. */
export type ByteSource = Readonly<{
	/** The size of the archive in bytes. */
	size: number;
	/** The bytes from `start` up to `end`, as `Uint8Array.subarray` gives them. */
	read(start: number, end: number): Uint8Array;
}>;

/** One file as the directory describes it; its own header is checked when it is read. */
interface Entry {
	/** The path of the file inside the archive. */
	name: string;
	/** Size after unpacking, in bytes. */
	size: number;
	/** Size inside the archive, in bytes. */
	compressed: number;
	/** The checksum the archive promises, to notice damage. */
	crc: number;
	/** Option bits from the ZIP format, such as "encrypted". */
	flags: number;
	/** How it was packed: 0 is not at all, 8 is the usual compression. */
	method: number;
	/** Where the file's own header starts in the archive. */
	local: number;
	/** Where the next entry or the directory begins: this entry must end before it. */
	limit: number;
}

/** Ready-made steps for `checksum`, one per possible byte; they make it much faster. */
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
	for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
	return value >>> 0;
});

/** The CRC-32 checksum that ZIP uses to notice damage. */
function checksum(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Whether a file name is harmless: no way out of the folder ("../"), no fixed path and no hidden
 * signs.
 */
function safeName(name: string): boolean {
	return (
		!!name &&
		!/[\\:]/.test(name) &&
		!Array.from(name).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) &&
		!name.startsWith('/') &&
		!name
			.split('/')
			.some((part, i, parts) => part === '..' || part === '.' || (!part && i < parts.length - 1))
	);
}

/** Look at bytes as numbers of several bytes. */
const viewOf = (bytes: Uint8Array) =>
	new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The end record is 22 bytes plus a comment of at most 65,535. */
const END_BYTES = 22;

/** Validate the directory before inflation; streaming unzip alone does not require ZIP footers. */
function directory(source: ByteSource): Entry[] {
	const tailStart = Math.max(0, source.size - END_BYTES - 65535);
	const tail = viewOf(source.read(tailStart, source.size));
	let end = tail.byteLength - END_BYTES;
	for (; end >= 0; end--) {
		if (
			tail.getUint32(end, true) === 0x06054b50 &&
			end + END_BYTES + tail.getUint16(end + 20, true) === tail.byteLength
		)
			break;
	}
	if (end < 0) throw new Error('ZIP end-of-directory is missing or truncated.');
	const count = tail.getUint16(end + 10, true);
	const length = tail.getUint32(end + 12, true);
	const start = tail.getUint32(end + 16, true);
	if (
		tail.getUint16(end + 4, true) ||
		tail.getUint16(end + 6, true) ||
		tail.getUint16(end + 8, true) !== count ||
		count === 65535 ||
		length > FORMAT_LIMITS.inputBytes ||
		start + length !== tailStart + end
	)
		throw new Error('Unsupported, oversized or inconsistent ZIP directory (no multi-disk/ZIP64).');
	const bytes = source.read(start, start + length);
	const view = viewOf(bytes);
	const entries: Entry[] = [];
	const names = new Set<string>();
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let position = 0;
	for (let i = 0; i < count; i++) {
		if (position + 46 > length || view.getUint32(position, true) !== 0x02014b50)
			throw new Error('Invalid ZIP central entry.');
		const flags = view.getUint16(position + 8, true);
		const method = view.getUint16(position + 10, true);
		const compressed = view.getUint32(position + 20, true);
		const nameLength = view.getUint16(position + 28, true);
		const next =
			position +
			46 +
			nameLength +
			view.getUint16(position + 30, true) +
			view.getUint16(position + 32, true);
		const local = view.getUint32(position + 42, true);
		if (
			next > length ||
			flags & ~0x080e ||
			![0, 8].includes(method) ||
			(method === 8 && compressed === 0) ||
			view.getUint16(position + 34, true) ||
			local + 30 > start
		)
			throw new Error('Unsupported or invalid ZIP entry (only unencrypted STORE/DEFLATE).');
		const nameBytes = bytes.subarray(position + 46, position + 46 + nameLength);
		if (!(flags & 0x800) && nameBytes.some((byte) => byte > 127))
			throw new Error('Non-UTF-8 ZIP entry names are unsupported.');
		const name = decoder.decode(nameBytes);
		if (!safeName(name) || names.has(name)) throw new Error('Unsafe or duplicate ZIP entry name.');
		names.add(name);
		entries.push({
			name,
			size: view.getUint32(position + 24, true),
			compressed,
			crc: view.getUint32(position + 16, true),
			flags,
			method,
			local,
			limit: start
		});
		position = next;
	}
	if (position !== length) throw new Error('ZIP directory length does not match its entries.');
	const ordered = [...entries].sort((a, b) => a.local - b.local);
	for (let i = 1; i < ordered.length; i++) {
		const before = ordered[i - 1];
		before.limit = ordered[i].local;
		if (before.local + 30 + before.compressed > before.limit)
			throw new Error('ZIP entries overlap.');
	}
	return entries;
}

/** The compressed bytes of one entry, once its own header agrees with the directory. */
function entryBytes(source: ByteSource, entry: Entry): Uint8Array {
	const { compressed, crc, flags, limit, local, method, name, size } = entry;
	if (
		size > FORMAT_LIMITS.entryBytes ||
		(size > 0 && size / Math.max(1, compressed) > FORMAT_LIMITS.expansionRatio)
	)
		throw new Error('ZIP expansion limit exceeded.');
	// The header, its name and extra field, the data and a data descriptor of at most 16 bytes.
	const header = viewOf(source.read(local, local + 30));
	const nameEnd = 30 + header.getUint16(26, true);
	const dataStart = nameEnd + header.getUint16(28, true);
	const dataEnd = dataStart + compressed;
	const localFlags = header.getUint16(6, true);
	if (
		header.getUint32(0, true) !== 0x04034b50 ||
		// Some streaming producers (including fflate) omit bit 3 in the central header.
		(localFlags & ~8) !== (flags & ~8) ||
		((flags & 8) !== 0 && (localFlags & 8) === 0) ||
		header.getUint16(8, true) !== method ||
		local + dataEnd > limit ||
		(!(localFlags & 8) &&
			(header.getUint32(14, true) !== crc ||
				header.getUint32(18, true) !== compressed ||
				header.getUint32(22, true) !== size))
	)
		throw new Error('ZIP local header disagrees with its directory or overlaps another entry.');
	const bytes = source.read(local, Math.min(limit, local + dataEnd + 16));
	if (new TextDecoder().decode(bytes.subarray(30, nameEnd)) !== name)
		throw new Error('ZIP local header disagrees with its directory or overlaps another entry.');
	if (localFlags & 8) {
		const descriptor = viewOf(bytes.subarray(dataEnd));
		const at = descriptor.byteLength >= 4 && descriptor.getUint32(0, true) === 0x08074b50 ? 4 : 0;
		if (descriptor.byteLength < at + 12) throw new Error('ZIP data descriptor is truncated.');
		if (
			descriptor.getUint32(at, true) !== crc ||
			descriptor.getUint32(at + 4, true) !== compressed ||
			descriptor.getUint32(at + 8, true) !== size
		)
			throw new Error('ZIP data descriptor disagrees with its directory.');
	}
	return bytes.subarray(dataStart, dataEnd);
}

/** Inflate and verify one entry; corrupt data throws. */
function inflateEntry(source: ByteSource, entry: Entry): Uint8Array {
	const chunks: Uint8Array[] = [];
	let length = 0;
	/** Adds unpacked bytes and stops when there are more than the archive promised. */
	const append = (chunk: Uint8Array) => {
		length += chunk.length;
		if (length > entry.size || length > FORMAT_LIMITS.entryBytes)
			throw new Error('ZIP expanded data exceeds the declared entry size.');
		chunks.push(chunk);
	};
	const compressed = entryBytes(source, entry);
	if (entry.method === 0) append(compressed);
	else {
		const inflate = new Inflate(append);
		// Bound transient output even when a malicious entry lies about its expanded size.
		for (let offset = 0; offset < compressed.length; offset += 1024)
			inflate.push(compressed.subarray(offset, offset + 1024), offset + 1024 >= compressed.length);
	}
	if (length !== entry.size) throw new Error(`ZIP entry size mismatch: ${entry.name}`);
	const data = new Uint8Array(length);
	let offset = 0;
	for (const chunk of chunks) {
		data.set(chunk, offset);
		offset += chunk.length;
	}
	if (checksum(data) !== entry.crc) throw new Error(`ZIP entry checksum mismatch: ${entry.name}`);
	return data;
}

/** One form for every message about a broken archive. */
const zipError = (error: unknown) =>
	err(`Invalid ZIP: ${error instanceof Error ? error.message : String(error)}`);

/** A validated archive whose entries inflate one at a time, only when read. */
export type ZipReader = Readonly<{
	/** Entry names in directory order. */
	names: readonly string[];
	/** Whether the archive has a file of this name. */
	has(name: string): boolean;
	/**
	 * Inflate and verify one entry. Undefined when the archive has no entry of that name;
	 * a corrupt or oversized entry is an error for that entry only.
	 */
	read(name: string): Result<Uint8Array> | undefined;
}>;

/** Bytes that are already in memory, read as if they were a file. */
const bytesSource = (bytes: Uint8Array): ByteSource => ({
	size: bytes.length,
	read: (start, end) => bytes.subarray(start, end)
});

/**
 * Validate the directory (names and overlaps) without reading or inflating any entry.
 * Callers then read only the entries they need, so an archive's size, its number of files and
 * the files nobody reads do not matter: peak memory is the directory plus one entry.
 */
export function openZip(input: Uint8Array | ByteSource): Result<ZipReader> {
	const source = input instanceof Uint8Array ? bytesSource(input) : input;
	let entries: Entry[];
	try {
		entries = directory(source);
	} catch (error) {
		return zipError(error);
	}
	const byName = new Map(entries.map((entry) => [entry.name, entry]));
	return ok({
		names: entries.map((entry) => entry.name),
		has: (name) => byName.has(name),
		/** Unpacks one file by its name. */
		read(name) {
			const entry = byName.get(name);
			if (!entry) return undefined;
			try {
				return ok(inflateEntry(source, entry));
			} catch (error) {
				return zipError(error);
			}
		}
	});
}

/** Inflate every entry at once, so the totals count; any corrupt entry rejects the whole archive. */
export function unzipEntries(bytes: Uint8Array): Result<Map<string, Uint8Array>> {
	if (bytes.length > FORMAT_LIMITS.inputBytes) return err('ZIP exceeds the 256 MiB input limit.');
	const archive = openZip(bytes);
	if (!archive.ok) return archive;
	if (archive.value.names.length > FORMAT_LIMITS.zipEntries)
		return err('Invalid ZIP: too many entries.');
	const result = new Map<string, Uint8Array>();
	let expanded = 0;
	for (const name of archive.value.names) {
		const data = archive.value.read(name);
		if (!data?.ok) return data ?? err(`Invalid ZIP: missing ${name}`);
		expanded += data.value.length;
		if (expanded > FORMAT_LIMITS.expandedBytes)
			return err('Invalid ZIP: ZIP expansion limit exceeded.');
		result.set(name, data.value);
	}
	return ok(result);
}

/**
 * unzipEntries for a stream: collect it within the 256 MiB input limit, then inflate every
 * entry. Prefer openZip for large archives, which inflates one entry at a time.
 */
export async function readZip(
	input: ReadableStream<Uint8Array>
): Promise<Result<Map<string, Uint8Array>>> {
	const bytes = await collectBytes(input);
	return bytes.ok ? unzipEntries(bytes.value) : bytes;
}

/** Stored entries keep exports bounded and avoid producing archives rejected by the ratio limit. */
export function zipEntries(entries: ReadonlyMap<string, Uint8Array>): Uint8Array {
	if (entries.size > FORMAT_LIMITS.zipEntries) throw new RangeError('Too many ZIP entries.');
	const files: Zippable = Object.create(null);
	let total = 0;
	for (const [name, data] of entries) {
		total += data.length;
		if (
			!safeName(name) ||
			data.length > FORMAT_LIMITS.entryBytes ||
			total > FORMAT_LIMITS.inputBytes
		)
			throw new RangeError('ZIP contains unsafe paths or exceeds the export size limit.');
		files[name] = [data, { level: 0, mtime: new Date('2000-01-01T00:00:00Z') }];
	}
	const bytes = zipSync(files);
	if (bytes.length > FORMAT_LIMITS.inputBytes)
		throw new RangeError('ZIP exceeds the 256 MiB limit.');
	return bytes;
}

/**
 * zipEntries for entries produced one by one, such as rows read from storage. Duplicate or
 * unsafe names and the export size limits are an error Result, not an exception.
 */
export async function writeZip(
	entries: AsyncIterable<readonly [string, Uint8Array]>
): Promise<Result<Uint8Array>> {
	try {
		const files = new Map<string, Uint8Array>();
		let total = 0;
		for await (const [name, data] of entries) {
			total += data.length;
			if (
				files.has(name) ||
				files.size >= FORMAT_LIMITS.zipEntries ||
				!safeName(name) ||
				data.length > FORMAT_LIMITS.entryBytes ||
				total > FORMAT_LIMITS.inputBytes
			)
				return err('ZIP contains duplicate/unsafe paths or exceeds the export limit.');
			files.set(name, data);
		}
		return ok(zipEntries(files));
	} catch (error) {
		return err(`ZIP export failed: ${error instanceof Error ? error.message : String(error)}`);
	}
}
