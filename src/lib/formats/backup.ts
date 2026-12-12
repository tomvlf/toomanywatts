import { gzipSync, strFromU8, strToU8 } from 'fflate';
import * as z from 'zod/mini';

export const gzipBackup = (bytes: Uint8Array) => gzipSync(bytes, { mtime: 0 });
export const encodeBackupBytes = (bytes: Uint8Array) => btoa(strFromU8(bytes, true));
export const decodeBackupBytes = (encoded: string) => strToU8(atob(encoded), true);

// The decoded-size limit applies before parsing, including to gzip files with a bogus size footer.
export async function readBackupJson(file: Blob, decodedLimit: number): Promise<unknown> {
	const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
	const reader = stream.getReader();
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let total = 0;
	const chunks: string[] = [];
	try {
		for (let next = await reader.read(); !next.done; next = await reader.read()) {
			total += next.value.byteLength;
			if (total > decodedLimit) {
				await reader.cancel();
				throw new Error(
					`Backup exceeds the ${decodedLimit / (1024 * 1024)} MiB decoded size limit.`
				);
			}
			chunks.push(decoder.decode(next.value, { stream: true }));
		}
		chunks.push(decoder.decode());
	} finally {
		reader.releaseLock();
	}
	try {
		return JSON.parse(chunks.join(''));
	} catch {
		throw new Error('Backup contains invalid JSON.');
	}
}

const nonempty = z.string().check(z.minLength(1));
const sha256Hex = z.string().check(z.regex(/^[0-9a-f]{64}$/));
export const backupEnvelope = z.strictObject({
	version: z.literal(3),
	exportedAt: z.iso.datetime(),
	device: nonempty,
	stores: z.record(z.string(), z.unknown()),
	checksum: sha256Hex
});
export const backupRows = z.array(
	z.intersection(z.object({ id: nonempty }), z.record(z.string(), z.json()))
);
export const backupMigrations = z.array(
	z.strictObject({
		name: z.string().check(z.regex(/^[a-z-]+-\d{3}\.ts$/)),
		appliedAt: z.nullable(z.iso.datetime())
	})
);
export const backupSnapshots = z.array(
	z.strictObject({
		id: nonempty,
		at: z.iso.datetime(),
		bytes: nonempty,
		sha256: sha256Hex,
		reason: z.enum(['manual', 'restore', 'erase', 'migration'])
	})
);
