// SPDX-License-Identifier: Apache-2.0
/**
 * @file The worker that writes and checks backup files, beside the page so that the screen keeps
 * responding.
 */

/// <reference lib="webworker" />
import {
	BackupDocument,
	backupEnvelope,
	backupMigration,
	backupRow,
	backupSnapshot,
	decodeBackupBytes,
	encodeBackupBytes,
	gzipBackup,
	isBackupAggregateRecord,
	readBackup
} from '$lib/formats/backup';
import { err, ok } from '$lib/shared-kernel/types';
import { defaultSport } from '$lib/shared-kernel/sports';
import { splitRecording } from '../../domain/samples';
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
	retiredBackupStores,
	snapshotsStore,
	snapshotLimit,
	type AggregateStore,
	type BackupRow,
	type RestoreBatch,
	type RestoreSource,
	type Snapshot
} from '../../domain/model';

/** This worker. */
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
		/** Adds rows to the file and counts them. */
		add(store, rows) {
			file.add(store, storedRows(store, rows));
			records += rows.length;
		},
		/** Closes the file. */
		async finish() {
			const bytes = file.end();
			return { bytes, records, sha256: await sha256(bytes) };
		},
		/** Nothing to tidy up here. */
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

/** Rows go to the page in parts of about this many characters, so storing one stays quick. */
const BATCH_SIZE = 512 * 1024;
/** At most this many rows in one part. */
const BATCH_ROWS = 256;
/** Only these top-level records default a missing sport. Preserve nonempty unfamiliar IDs. */
const sportRows: readonly string[] = [
	'riding.sessions',
	'analysis.recordings',
	'outdoor.tracks',
	'outdoor.routes',
	'workouts.items'
];
/** Whether a name is one of the drawers with training data. */
const isAggregate = (name: string): name is AggregateStore =>
	(aggregateStores as readonly string[]).includes(name);

/** Start the checksum from the fields before the first store; a file of this app has all there. */
function openChecksum(before: string): BackupDocument | null {
	let header: Record<string, unknown>;
	try {
		header = JSON.parse(`${before}]}}`);
	} catch {
		return null;
	}
	if (header.version !== 3) throw new Error(UNSUPPORTED);
	const { exportedAt, device } = header as { exportedAt: string; device: string };
	return new BackupDocument({ exportedAt, device });
}
/** The change after which climbs are found and grouped as they are now. */
const CLIMBS_REGROUPED = 'analysis-016.ts';
/** The day it came out; a recovery copy lists no changes, so only its date can tell. */
const CLIMBS_REGROUPED_ON = Date.UTC(2026, 11, 26);
/** What the athlete reads about a file of another version. */
const UNSUPPORTED = 'Unsupported backup version. Only version 3 is supported.';

/**
 * Read a gzip backup from start to end and check everything, before the browser adapter opens a
 * restore transaction. Rows are checked one by one and dropped again. A problem in a row is
 * reported only when the checksum is right: a damaged file is called damaged first.
 * Nested documents are recovery copies: they may contain live records but no history or
 * migration entries. Any invalid copy rejects the containing file.
 */
async function verifyDocument(file: Blob, nested: boolean) {
	const ids = new Map<string, Set<string>>();
	/** Recordings from before the samples split carry their samples inline. */
	const inline: string[] = [];
	const snapshots: Omit<Snapshot, 'bytes'>[] = [];
	let checksum: BackupDocument | null = null;
	let store = '';
	let problem: string | null = null;
	/** Catch conflicting primary keys, including filenames in the migration log. */
	const claim = (key: string) => {
		const taken = ids.get(store) ?? new Set();
		if (taken.has(key)) problem ??= `Backup has duplicate record IDs in ${store}.`;
		ids.set(store, taken.add(key));
	};

	/** Checks one row from a backup before anything is stored. */
	async function check(row: unknown) {
		if (retiredBackupStores.includes(store)) return;
		if (isAggregate(store)) {
			const valid = backupRow.safeParse(row).success && isBackupAggregateRecord(store, row);
			if (!valid) {
				problem ??= `Backup contains invalid records in ${store}.`;
				return;
			}
			const { id, samples } = row as { id: string; samples?: unknown };
			claim(id);
			if (store === 'analysis.recordings' && samples !== undefined) inline.push(id);
			return;
		}
		// Check migration metadata for consistency but never replay it against the local schema.
		const migration = store === migrationsStore ? backupMigration.safeParse(row) : null;
		const snapshot = store === snapshotsStore ? backupSnapshot.safeParse(row) : null;
		if (migration?.success) claim(migration.data.name);
		else if (snapshot?.success) {
			const { bytes, ...copy } = snapshot.data;
			claim(copy.id);
			snapshots.push(copy);
			if (nested || problem) return;
			try {
				await verifyDocument(
					await snapshotFile({ ...copy, bytes: decodeBackupBytes(bytes) }),
					true
				);
			} catch (error) {
				problem = error instanceof Error ? error.message : String(error);
			}
		} else problem ??= 'Backup contains invalid migration or snapshot metadata.';
	}

	const reading = readBackup(file, backupSizeLimit);
	let raw: unknown;
	try {
		let step = await reading.next();
		for (; !step.done; step = await reading.next()) {
			const part = step.value;
			if (part.kind === 'list') {
				store = part.name;
				checksum ??= openChecksum(part.before);
				checksum?.add(store, []);
			} else {
				rejectPrivateFields(part.row);
				checksum?.add(store, [JSON.stringify(part.row)]);
				await check(part.row);
			}
		}
		raw = step.value;
	} catch (error) {
		if (error instanceof TypeError)
			throw new Error('Backup is not a valid gzip file with UTF-8 text.', { cause: error });
		throw error;
	} finally {
		// Stops the decompression when a check above threw.
		await reading.return(undefined);
	}
	if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 3)
		throw new Error(UNSUPPORTED);
	rejectPrivateFields(raw);
	const envelope = backupEnvelope.safeParse(raw);
	if (!envelope.success) throw new Error('Backup does not match the version 3 format.');
	const { stores } = envelope.data;
	// Reject unknown stores and omissions: replacement must cover the entire v3 manifest.
	// Stores added later are absent from older files and restore as empty.
	const names = new Set<string>(backupStores);
	const optional = new Set<string>(laterBackupStores);
	for (const name of Object.keys(stores)) {
		if (!names.has(name) && !retiredBackupStores.includes(name))
			throw new Error(`Backup contains unknown store: ${name}.`);
	}
	for (const name of names) {
		if (!Object.hasOwn(stores, name) && !optional.has(name))
			throw new Error(`Backup is missing store: ${name}.`);
	}
	for (const [name, rows] of Object.entries(stores)) {
		// Every object in a list was read as a row; anything else is not a record.
		if (!Array.isArray(rows) || rows.some((row) => row === null || typeof row !== 'object'))
			throw new Error(`Backup contains invalid records in ${name}.`);
	}
	if (checksum?.end() !== envelope.data.checksum)
		throw new Error('Backup checksum does not match its contents.');
	if (nested && (snapshots.length || ids.has(migrationsStore)))
		throw new Error('Recovery snapshots must not contain snapshot history or migration records.');
	if (snapshots.length > snapshotLimit)
		throw new Error(`Backup contains more than ${snapshotLimit} recovery snapshots.`);
	if (problem) throw new Error(problem);

	// A samples row already present in the file wins over a stale inline copy.
	const stored = ids.get('analysis.samples') ?? new Set<string>();
	const moved = new Set(inline.filter((id) => !stored.has(id)));
	const counts: Partial<Record<AggregateStore, number>> = {};
	for (const name of aggregateStores) counts[name] = ids.get(name)?.size ?? 0;
	counts['analysis.samples'] = stored.size + moved.size;
	const log = ids.get(migrationsStore);
	const oldClimbs = log
		? !log.has(CLIMBS_REGROUPED)
		: Date.parse(envelope.data.exportedAt) < CLIMBS_REGROUPED_ON;
	return { counts, snapshots, moved, oldClimbs };
}

/** Read a verified file again and hand over its rows, in the current layout. */
async function* restoreRows(
	file: Blob,
	moved: ReadonlySet<string>
): AsyncGenerator<RestoreBatch, null, undefined> {
	const reading = readBackup(file, backupSizeLimit);
	let store = '';
	let rows: BackupRow[] = [];
	let size = 0;
	/** Hands over the rows gathered so far and starts a new group. */
	const take = () => {
		const batch = { store: store as AggregateStore, rows };
		rows = [];
		size = 0;
		return batch;
	};
	for await (const part of reading) {
		if (part.kind === 'list') {
			if (rows.length) yield take();
			store = part.name;
		} else if (store === snapshotsStore) {
			const { bytes, ...copy } = part.row as Omit<Snapshot, 'bytes'> & { bytes: string };
			yield { store, rows: [{ ...copy, bytes: decodeBackupBytes(bytes) }] };
		} else if (isAggregate(store)) {
			let row = part.row as BackupRow;
			if (sportRows.includes(store)) row.sport ??= defaultSport;
			if (store === 'analysis.recordings') {
				const split = splitRecording(row);
				row = split.recording as BackupRow;
				if (split.samples && moved.has(row.id))
					yield { store: 'analysis.samples', rows: [split.samples as BackupRow] };
			}
			rows.push(row);
			size += part.size;
			if (size >= BATCH_SIZE || rows.length >= BATCH_ROWS) yield take();
		}
	}
	if (rows.length) yield take();
	return null;
}

/** Verify a file as a whole, then keep it open for its rows. */
async function openDocument(file: Blob, nested: boolean): Promise<RestoreSource> {
	const { counts, snapshots, moved, oldClimbs } = await verifyDocument(file, nested);
	const rows = restoreRows(file, moved);
	return {
		counts,
		snapshots,
		oldClimbs,
		next: async () => (await rows.next()).value ?? null,
		close: () => void rows.return(null).catch(() => {})
	};
}

/** Check a recovery copy's compressed bytes before anything is decompressed. */
async function snapshotFile({ bytes, sha256: expected }: Snapshot): Promise<Blob> {
	if ((await sha256(bytes)) !== expected)
		throw new Error('A recovery snapshot checksum does not match its contents.');
	return new Blob([bytes]);
}

/** Read an external v3 backup, allowing one level of validated snapshot history. */
export const decodeBackup = (file: Blob) => openDocument(file, false);

/** Read one of this device's own recovery copies. */
export const decodeSnapshot = async (snapshot: Snapshot) =>
	openDocument(await snapshotFile(snapshot), true);

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
	let encoder: BackupEncoder | undefined;
	let source: RestoreSource | undefined;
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
				case 'decode':
				case 'verifySnapshot': {
					source =
						data.operation === 'decode'
							? await decodeBackup(data.input)
							: await decodeSnapshot(data.input);
					const { counts, snapshots, oldClimbs } = source;
					self.postMessage(ok({ counts, snapshots, oldClimbs }));
					break;
				}
				case 'next': {
					if (!source) throw new Error('No backup is being read.');
					const batch = await source.next();
					self.postMessage(
						ok(batch),
						batch?.store === snapshotsStore ? batch.rows.map(({ bytes }) => bytes.buffer) : []
					);
					break;
				}
			}
		} catch (error) {
			const reason = error instanceof Error ? error.message : 'Unknown backup processing error.';
			self.postMessage(err(reason));
		}
	};
}
