// SPDX-License-Identifier: Apache-2.0
import { Inflate, zipSync, type Zippable } from 'fflate';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { collectBytes, FORMAT_LIMITS } from './limits';

interface Entry {
	name: string;
	size: number;
	compressed: number;
	crc: number;
	method: number;
	local: number;
	offset: number;
	end: number;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
	for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
	return value >>> 0;
});

function checksum(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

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

/** Validate the directory before inflation; streaming unzip alone does not require ZIP footers. */
function directory(bytes: Uint8Array): Entry[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let end = bytes.length - 22;
	for (; end >= Math.max(0, bytes.length - 65557); end--) {
		if (
			view.getUint32(end, true) === 0x06054b50 &&
			end + 22 + view.getUint16(end + 20, true) === bytes.length
		)
			break;
	}
	if (end < 0 || bytes.length < 22 || view.getUint32(end, true) !== 0x06054b50)
		throw new Error('ZIP end-of-directory is missing or truncated.');
	const count = view.getUint16(end + 10, true);
	const start = view.getUint32(end + 16, true);
	if (
		view.getUint16(end + 4, true) ||
		view.getUint16(end + 6, true) ||
		view.getUint16(end + 8, true) !== count ||
		count === 65535 ||
		count > FORMAT_LIMITS.zipEntries ||
		start + view.getUint32(end + 12, true) !== end
	)
		throw new Error('Unsupported, oversized or inconsistent ZIP directory (no multi-disk/ZIP64).');
	const entries: Entry[] = [];
	const names = new Set<string>();
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let position = start;
	let expanded = 0;
	for (let i = 0; i < count; i++) {
		if (position + 46 > end || view.getUint32(position, true) !== 0x02014b50)
			throw new Error('Invalid ZIP central entry.');
		const flags = view.getUint16(position + 8, true);
		const method = view.getUint16(position + 10, true);
		const compressed = view.getUint32(position + 20, true);
		const size = view.getUint32(position + 24, true);
		const nameLength = view.getUint16(position + 28, true);
		const next =
			position +
			46 +
			nameLength +
			view.getUint16(position + 30, true) +
			view.getUint16(position + 32, true);
		const local = view.getUint32(position + 42, true);
		if (
			next > end ||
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
		expanded += size;
		if (
			size > FORMAT_LIMITS.entryBytes ||
			expanded > FORMAT_LIMITS.expandedBytes ||
			(size > 0 && size / Math.max(1, compressed) > FORMAT_LIMITS.expansionRatio)
		)
			throw new Error('ZIP expansion limit exceeded.');
		const offset = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
		const localFlags = view.getUint16(local + 6, true);
		if (
			view.getUint32(local, true) !== 0x04034b50 ||
			// Some streaming producers (including fflate) omit bit 3 in the central header.
			(localFlags & ~8) !== (flags & ~8) ||
			((flags & 8) !== 0 && (localFlags & 8) === 0) ||
			view.getUint16(local + 8, true) !== method ||
			view.getUint16(local + 26, true) !== nameLength ||
			decoder.decode(bytes.subarray(local + 30, local + 30 + nameLength)) !== name ||
			offset + compressed > start ||
			(!(localFlags & 8) &&
				(view.getUint32(local + 14, true) !== view.getUint32(position + 16, true) ||
					view.getUint32(local + 18, true) !== compressed ||
					view.getUint32(local + 22, true) !== size))
		)
			throw new Error('ZIP local header disagrees with its directory or overlaps another entry.');
		let entryEnd = offset + compressed;
		if (localFlags & 8) {
			if (entryEnd + 12 > start) throw new Error('ZIP data descriptor is truncated.');
			if (view.getUint32(entryEnd, true) === 0x08074b50) entryEnd += 4;
			if (
				entryEnd + 12 > start ||
				view.getUint32(entryEnd, true) !== view.getUint32(position + 16, true) ||
				view.getUint32(entryEnd + 4, true) !== compressed ||
				view.getUint32(entryEnd + 8, true) !== size
			)
				throw new Error('ZIP data descriptor disagrees with its directory.');
			entryEnd += 12;
		}
		entries.push({
			name,
			size,
			compressed,
			method,
			local,
			offset,
			end: entryEnd,
			crc: view.getUint32(position + 16, true)
		});
		position = next;
	}
	if (position !== end) throw new Error('ZIP directory length does not match its entries.');
	const ordered = [...entries].sort((a, b) => a.local - b.local);
	for (let i = 1; i < ordered.length; i++) {
		if (ordered[i].local < ordered[i - 1].end) throw new Error('ZIP entries overlap.');
	}
	return entries;
}

/** Inflate and verify one validated entry; corrupt data throws. */
function inflateEntry(bytes: Uint8Array, entry: Entry): Uint8Array {
	const chunks: Uint8Array[] = [];
	let length = 0;
	const append = (chunk: Uint8Array) => {
		length += chunk.length;
		if (length > entry.size || length > FORMAT_LIMITS.entryBytes)
			throw new Error('ZIP expanded data exceeds the declared entry size.');
		chunks.push(chunk);
	};
	const compressed = bytes.subarray(entry.offset, entry.offset + entry.compressed);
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

const zipError = (error: unknown) =>
	err(`Invalid ZIP: ${error instanceof Error ? error.message : String(error)}`);

/** A validated archive whose entries inflate one at a time, only when read. */
export type ZipReader = Readonly<{
	/** Entry names in directory order. */
	names: readonly string[];
	has(name: string): boolean;
	/**
	 * Inflate and verify one entry. Undefined when the archive has no entry of that name;
	 * a corrupt entry is an error for that entry only.
	 */
	read(name: string): Result<Uint8Array> | undefined;
}>;

/**
 * Validate the whole directory (names, sizes, overlaps, expansion limits) without inflating
 * anything. Callers then read only the entries they need, so an archive's peak memory is
 * its own bytes plus the entry being read, not every expanded file at once.
 */
export function openZip(bytes: Uint8Array): Result<ZipReader> {
	if (bytes.length > FORMAT_LIMITS.inputBytes) return err('ZIP exceeds the 256 MiB input limit.');
	let entries: Entry[];
	try {
		entries = directory(bytes);
	} catch (error) {
		return zipError(error);
	}
	const byName = new Map(entries.map((entry) => [entry.name, entry]));
	return ok({
		names: entries.map((entry) => entry.name),
		has: (name) => byName.has(name),
		read(name) {
			const entry = byName.get(name);
			if (!entry) return undefined;
			try {
				return ok(inflateEntry(bytes, entry));
			} catch (error) {
				return zipError(error);
			}
		}
	});
}

/** Inflate every entry; any corrupt entry rejects the whole archive. */
export function unzipEntries(bytes: Uint8Array): Result<Map<string, Uint8Array>> {
	const archive = openZip(bytes);
	if (!archive.ok) return archive;
	const result = new Map<string, Uint8Array>();
	for (const name of archive.value.names) {
		const data = archive.value.read(name);
		if (!data?.ok) return data ?? err(`Invalid ZIP: missing ${name}`);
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
