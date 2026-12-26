// SPDX-License-Identifier: Apache-2.0
/**
 * @file How a page and the worker that writes and reads backup files talk to each other.
 */

import type { BackupStores, Snapshot } from './model';

/** Every store a backup file holds. */
export type BackupStoreName = keyof BackupStores;
/** A compressed backup file, the digest of its bytes and how many records it holds. */
export type EncodedBackup = { bytes: Uint8Array<ArrayBuffer>; records: number; sha256: string };
/**
 * Writes one backup file while its rows are still being read, so neither the rows nor the file
 * ever have to exist in one piece. Rows of one store must follow each other.
 */
export type BackupEncoder = {
	/** Add rows of one store to the file. */
	add(store: BackupStoreName, rows: readonly unknown[]): void;
	/** End the file. A row that could not be written fails here at the latest. */
	finish(): Promise<EncodedBackup>;
	/** Give up on the file, for when its rows cannot be read. */
	abort(): void;
};
/** Start a backup file of this moment. */
export type OpenBackupEncoder = (exportedAt: string) => BackupEncoder;

/** What each operation of the worker needs. */
type Inputs = {
	/** Start a file, with its date. */
	open: string;
	/** Add these rows. */
	rows: { store: BackupStoreName; rows: readonly unknown[] };
	/** End the file. */
	finish: null;
	/** Check this file. */
	decode: Blob;
	/** Check this recovery copy. */
	verifySnapshot: Snapshot;
	/** Hand over the next rows. */
	next: null;
};
/**
 * The backup worker operations: write a file in steps, or verify a file or a recovery copy and
 * then ask for its rows batch by batch.
 */
export type CodecOperation = keyof Inputs;
/** Pair each worker operation with its own input so binary and structured requests cannot mix. */
export type CodecRequest<K extends CodecOperation = CodecOperation> = {
	/** The operation and exactly what it needs. */
	[P in K]: { operation: P; input: Inputs[P] };
}[K];

/**
 * Match known credential field names despite casing or separators. The worker
 * omits these properties on export and refuses them on import; values are not scanned.
 */
export function isCredentialField(key: string) {
	const compact = key.toLowerCase().replace(/[^a-z]/g, '');
	return (
		compact.endsWith('apikey') ||
		['authorization', 'accesstoken', 'refreshtoken', 'bearertoken', 'byok'].includes(compact)
	);
}
