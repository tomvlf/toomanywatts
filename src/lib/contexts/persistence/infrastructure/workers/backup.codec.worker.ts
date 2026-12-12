/// <reference lib="webworker" />
import {
	backupEnvelope,
	backupMigrations,
	backupRows,
	backupSnapshots,
	decodeBackupBytes,
	encodeBackupBytes,
	gzipBackup,
	readBackupJson
} from '$lib/formats/backup';
import { err, ok } from '$lib/shared-kernel/types';
import {
	type BackupSource,
	type CodecRequest,
	type EncodedBackup,
	type SnapshotSource,
	isCredentialField
} from '../../domain/backup-codec';
import {
	aggregateStores,
	backupSizeLimit,
	backupStores,
	migrationsStore,
	snapshotsStore,
	snapshotLimit,
	type BackupRow,
	type RestoreData,
	type Snapshot
} from '../../domain/model';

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
	const checked = utf8.encode(`${payload.slice(0, -1)},"checksum":"${checksum}"}`);
	if (checked.byteLength > backupSizeLimit)
		throw new Error('Backup exceeds the 64 MiB decoded size limit.');
	const bytes = gzipBackup(checked);
	const records = Object.values(stores).reduce((total, rows) => total + rows.length, 0);
	return { bytes, records };
}

export async function encodeSnapshot({ data, at, reason }: SnapshotSource): Promise<Snapshot> {
	const { bytes } = await encodeBackup({
		exportedAt: at,
		stores: { ...data, [snapshotsStore]: [], [migrationsStore]: [] }
	});
	return { id: crypto.randomUUID(), at, reason, bytes, sha256: await sha256(bytes) };
}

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

function checkUnique<T>(rows: T[], key: (row: T) => string, store: string) {
	if (new Set(rows.map(key)).size !== rows.length)
		throw new Error(`Backup has duplicate record IDs in ${store}.`);
}

function isWorkout(row: BackupRow) {
	return (
		typeof row.name === 'string' &&
		(row.sport === 'Ride' || row.sport === 'Run') &&
		Array.isArray(row.steps) &&
		row.steps.every(
			(step) =>
				step !== null &&
				typeof step === 'object' &&
				!Array.isArray(step) &&
				typeof step.minutes === 'number' &&
				typeof step.percent === 'number'
		)
	);
}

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
	const names = new Set<string>(backupStores);
	for (const name of Object.keys(stores)) {
		if (!names.has(name)) throw new Error(`Backup contains unknown store: ${name}.`);
	}
	for (const name of names) {
		if (!Object.hasOwn(stores, name)) throw new Error(`Backup is missing store: ${name}.`);
	}
	const digest = await sha256(new TextEncoder().encode(JSON.stringify(payload)));
	if (digest !== checksum) throw new Error('Backup checksum does not match its contents.');

	const data: RestoreData['data'] = {};
	for (const name of aggregateStores) {
		const rows = backupRows.safeParse(stores[name]);
		if (!rows.success || (name === 'workouts.items' && !rows.data.every(isWorkout)))
			throw new Error(`Backup contains invalid records in ${name}.`);
		checkUnique(rows.data, ({ id }) => id, name);
		data[name] = rows.data;
	}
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
	for (const { bytes: encoded, ...snapshot } of snapshots.data) {
		const content = decodeBackupBytes(encoded);
		await decodeSnapshot({ ...snapshot, bytes: content });
		decodedSnapshots.push({ ...snapshot, bytes: content });
	}
	return { data, snapshots: decodedSnapshots };
}

export const decodeBackup = (bytes: Uint8Array<ArrayBuffer>) => decodeDocument(bytes, false);

export async function decodeSnapshot(snapshot: Snapshot) {
	if ((await sha256(snapshot.bytes)) !== snapshot.sha256)
		throw new Error('A recovery snapshot checksum does not match its contents.');
	return decodeDocument(snapshot.bytes, true);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
	self.onmessage = async ({ data }: MessageEvent<CodecRequest>) => {
		try {
			switch (data.operation) {
				case 'backup':
				case 'snapshot': {
					const encoded =
						data.operation === 'backup'
							? await encodeBackup(data.input)
							: await encodeSnapshot(data.input);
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
