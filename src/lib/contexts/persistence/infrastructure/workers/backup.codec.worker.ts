// SPDX-License-Identifier: Apache-2.0
/// <reference lib="webworker" />
import {
	backupChecksum,
	backupEnvelope,
	backupMigrations,
	backupRows,
	backupSnapshots,
	decodeBackupBytes,
	encodeBackupBytes,
	gzipBackup,
	isBackupAggregateRecord,
	readBackupJson
} from '$lib/formats/backup';
import { err, ok } from '$lib/shared-kernel/types';
import { defaultSport } from '$lib/shared-kernel/sports';
import { splitInlineSamples } from '../../domain/samples';
import {
	type BackupEncoder,
	type BackupStoreName,
	type CodecRequest,
	type OpenBackupEncoder,
	isCredentialField
} from '../../domain/backup-codec';
import {
	aggregateStores,
	backupSizeLimit,
	backupStores,
	laterBackupStores,
	migrationsStore,
	snapshotsStore,
	snapshotLimit,
	type RestoreData,
	type Snapshot
} from '../../domain/model';

declare const self: DedicatedWorkerGlobalScope;

/** Produce the lowercase, zero-padded hex digest of a compressed copy. */
export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * JSON.stringify replacer for stored rows. Omit credential fields and absent
 * object properties, but reject values such as undefined array items or non-finite
 * numbers that would silently turn into null. The receiver is the containing object.
 */
function jsonValue(this: object, key: string, value: unknown): unknown {
	if (isCredentialField(key)) return undefined;
	if (value === undefined && !Array.isArray(this)) return undefined;
	if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (Array.isArray(value)) return value;
	if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) return value;
	throw new Error('A stored value cannot be represented in backup JSON.');
}

/** Take a stored row as JSON; a recovery copy's bytes become base64. */
function* storedRows(store: BackupStoreName, rows: readonly unknown[]) {
	for (const row of rows) {
		if (store !== snapshotsStore) yield JSON.stringify(row, jsonValue);
		else {
			const { bytes, ...snapshot } = row as Snapshot;
			yield JSON.stringify({ ...snapshot, bytes: encodeBackupBytes(bytes) }, jsonValue);
		}
	}
}

/**
 * Build the v3 file shared by full exports and local checkpoints while its rows arrive. Count
 * all included rows and reject documents that exceed the reader's expanded byte limit.
 */
export const openBackupEncoder: OpenBackupEncoder = (exportedAt) => {
	const file = gzipBackup(exportedAt, backupSizeLimit);
	let records = 0;
	return {
		add(store, rows) {
			file.add(store, storedRows(store, rows));
			records += rows.length;
		},
		async finish() {
			const bytes = file.end();
			return { bytes, records, sha256: await sha256(bytes) };
		},
		abort() {}
	};
};

/** Reject prohibited keys throughout the decoded JSON before schema parsing or row copying. */
function rejectPrivateFields(value: unknown, depth = 0): void {
	if (depth > 128) throw new Error('Backup contains data nested too deeply.');
	if (Array.isArray(value)) {
		for (const child of value) rejectPrivateFields(child, depth + 1);
	} else if (value !== null && typeof value === 'object') {
		for (const [key, child] of Object.entries(value)) {
			if (isCredentialField(key)) throw new Error('Backup contains a prohibited credential field.');
			if (key === '__proto__' || key === 'constructor' || key === 'prototype')
				throw new Error('Backup contains an unsupported property name.');
			rejectPrivateFields(child, depth + 1);
		}
	}
}

/** Catch conflicting primary keys before import, including filenames in the migration log. */
function checkUnique<T>(rows: T[], key: (row: T) => string, store: string) {
	if (new Set(rows.map(key)).size !== rows.length)
		throw new Error(`Backup has duplicate record IDs in ${store}.`);
}

/**
 * Validate a gzip backup before the browser adapter opens a restore transaction.
 * Nested documents are recovery copies: they may contain live records but no
 * history or migration entries. Any invalid copy rejects the containing file.
 */
async function decodeDocument(
	bytes: Uint8Array<ArrayBuffer>,
	nested: boolean
): Promise<RestoreData> {
	let raw: unknown;
	try {
		raw = await readBackupJson(new Blob([bytes]), backupSizeLimit);
	} catch (error) {
		if (error instanceof TypeError)
			throw new Error('Backup is not a valid gzip file with UTF-8 text.', { cause: error });
		throw error;
	}
	if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 3)
		throw new Error('Unsupported backup version. Only version 3 is supported.');
	rejectPrivateFields(raw);
	const envelope = backupEnvelope.safeParse(raw);
	if (!envelope.success) throw new Error('Backup does not match the version 3 format.');
	const { checksum, ...payload } = envelope.data;
	const { stores } = payload;
	// Reject unknown stores and omissions: replacement must cover the entire v3 manifest.
	// Stores added later are absent from older files and restore as empty.
	const names = new Set<string>(backupStores);
	const optional = new Set<string>(laterBackupStores);
	for (const name of Object.keys(stores)) {
		if (!names.has(name)) throw new Error(`Backup contains unknown store: ${name}.`);
	}
	for (const name of names) {
		if (!Object.hasOwn(stores, name) && !optional.has(name))
			throw new Error(`Backup is missing store: ${name}.`);
	}
	// Verify the file as exported before adding compatibility defaults to legacy rows.
	const lists: Record<string, readonly unknown[]> = {};
	for (const [name, rows] of Object.entries(stores)) {
		if (!Array.isArray(rows)) throw new Error(`Backup contains invalid records in ${name}.`);
		lists[name] = rows;
	}
	if (backupChecksum({ ...payload, stores: lists }) !== checksum)
		throw new Error('Backup checksum does not match its contents.');

	const data: RestoreData['data'] = {};
	// Only these top-level records default a missing sport. Preserve nonempty unfamiliar IDs.
	const sportRows = [
		'riding.sessions',
		'analysis.recordings',
		'outdoor.tracks',
		'outdoor.routes',
		'workouts.items'
	];
	for (const name of aggregateStores) {
		const rows = backupRows.safeParse(Object.hasOwn(stores, name) ? stores[name] : []);
		if (!rows.success || !rows.data.every((row) => isBackupAggregateRecord(name, row)))
			throw new Error(`Backup contains invalid records in ${name}.`);
		checkUnique(rows.data, ({ id }) => id, name);
		if (sportRows.includes(name)) {
			for (const row of rows.data) row.sport ??= defaultSport;
		}
		data[name] = rows.data;
	}
	// Files from before the samples split carry samples inline; store them apart.
	Object.assign(data, splitInlineSamples(data));
	// Check migration metadata for consistency but never replay it against the local schema.
	const migrations = backupMigrations.safeParse(stores[migrationsStore]);
	const snapshots = backupSnapshots.safeParse(stores[snapshotsStore]);
	if (!migrations.success || !snapshots.success)
		throw new Error('Backup contains invalid migration or snapshot metadata.');
	checkUnique(migrations.data, ({ name }) => name, migrationsStore);
	checkUnique(snapshots.data, ({ id }) => id, snapshotsStore);
	if (nested && (snapshots.data.length || migrations.data.length))
		throw new Error('Recovery snapshots must not contain snapshot history or migration records.');
	if (snapshots.data.length > snapshotLimit)
		throw new Error(`Backup contains more than ${snapshotLimit} recovery snapshots.`);
	const decodedSnapshots: Snapshot[] = [];
	// Verify one copy at a time, retaining only its compressed bytes for IndexedDB.
	for (const { bytes: encoded, ...snapshot } of snapshots.data) {
		const content = decodeBackupBytes(encoded);
		await decodeSnapshot({ ...snapshot, bytes: content });
		decodedSnapshots.push({ ...snapshot, bytes: content });
	}
	return { data, snapshots: decodedSnapshots };
}

/** Read an external v3 backup, allowing one level of validated snapshot history. */
export const decodeBackup = (bytes: Uint8Array<ArrayBuffer>) => decodeDocument(bytes, false);

/** Check compressed bytes before decompression, then verify the inner payload as a snapshot. */
export async function decodeSnapshot(snapshot: Snapshot) {
	if ((await sha256(snapshot.bytes)) !== snapshot.sha256)
		throw new Error('A recovery snapshot checksum does not match its contents.');
	return decodeDocument(snapshot.bytes, true);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
	let encoder: BackupEncoder | undefined;
	/** Dispatch one codec request and transfer binary outputs back without cloning their buffers. */
	self.onmessage = async ({ data }: MessageEvent<CodecRequest>) => {
		try {
			switch (data.operation) {
				case 'open':
					encoder = openBackupEncoder(data.input);
					break;
				case 'rows':
					encoder?.add(data.input.store, data.input.rows);
					break;
				case 'finish': {
					if (!encoder) throw new Error('No backup is being written.');
					const encoded = await encoder.finish();
					self.postMessage(ok(encoded), [encoded.bytes.buffer]);
					break;
				}
				case 'decode': {
					const restored = await decodeBackup(data.input);
					self.postMessage(
						ok(restored),
						restored.snapshots.map(({ bytes }) => bytes.buffer)
					);
					break;
				}
				case 'verifySnapshot':
					self.postMessage(ok(await decodeSnapshot(data.input)));
					break;
			}
		} catch (error) {
			const reason = error instanceof Error ? error.message : 'Unknown backup processing error.';
			self.postMessage(err(reason));
		}
	};
}
