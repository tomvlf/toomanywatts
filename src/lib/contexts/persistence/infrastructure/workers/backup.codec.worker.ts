/// <reference lib="webworker" />
import { encodeBackupBytes, gzipBackup } from '$lib/formats/backup';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	type BackupSource,
	type EncodedBackup,
	isCredentialField
} from '../../domain/backup-codec';
import { snapshotsStore } from '../../domain/model';

declare const self: DedicatedWorkerGlobalScope;

export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function jsonValue(this: object, key: string, value: unknown): unknown {
	if (isCredentialField(key)) return undefined;
	if (value === undefined && !Array.isArray(this)) return undefined;
	if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (Array.isArray(value)) return value;
	if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) return value;
	throw new Error('A stored value cannot be represented in backup JSON.');
}

export async function encodeBackup(source: BackupSource): Promise<EncodedBackup> {
	const stores = {
		...source.stores,
		[snapshotsStore]: source.stores[snapshotsStore].map(({ bytes, ...snapshot }) => ({
			...snapshot,
			bytes: encodeBackupBytes(bytes)
		}))
	};
	const payload = JSON.stringify(
		{ version: 3, exportedAt: source.exportedAt, device: 'browser', stores },
		jsonValue
	);
	const utf8 = new TextEncoder();
	const checksum = await sha256(utf8.encode(payload));
	const bytes = gzipBackup(utf8.encode(`${payload.slice(0, -1)},"checksum":"${checksum}"}`));
	const records = Object.values(stores).reduce((total, rows) => total + rows.length, 0);
	return { bytes, records };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
	self.onmessage = async ({ data }: MessageEvent<BackupSource>) => {
		try {
			const encoded = await encodeBackup(data);
			self.postMessage(ok(encoded) satisfies Result<EncodedBackup>, [encoded.bytes.buffer]);
		} catch (error) {
			const reason = error instanceof Error ? error.message : 'Unknown encoding error.';
			self.postMessage(err(reason) satisfies Result<EncodedBackup>);
		}
	};
}
