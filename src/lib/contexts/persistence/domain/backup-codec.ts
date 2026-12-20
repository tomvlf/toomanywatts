// SPDX-License-Identifier: Apache-2.0
import type { AggregateStore, BackupStores, BackupV3, RestoreData, Snapshot } from './model';
import { migrationsStore, snapshotsStore } from './model';

/** IndexedDB rows before JSON conversion, including snapshots in their binary form. */
export type BackupSource = {
	exportedAt: string;
	stores: Partial<Record<AggregateStore, readonly unknown[]>> & {
		[snapshotsStore]: Snapshot[];
		[migrationsStore]: BackupStores[typeof migrationsStore];
	};
};

/** A backup before its checksum is added. */
export type BackupPayload = Omit<BackupV3, 'checksum'>;
/** A compressed backup file and how many records it holds. */
export type EncodedBackup = { bytes: Uint8Array<ArrayBuffer>; records: number };
/** Only live data belongs in a checkpoint, so recovery history cannot grow recursively. */
export type SnapshotSource = {
	data: Omit<BackupSource['stores'], typeof snapshotsStore | typeof migrationsStore>;
	at: string;
	reason: Snapshot['reason'];
};

type Inputs = {
	backup: BackupSource;
	snapshot: SnapshotSource;
	decode: Uint8Array<ArrayBuffer>;
	verifySnapshot: Snapshot;
};
/** What each backup worker operation returns. */
export type CodecOutputs = {
	backup: EncodedBackup;
	snapshot: Snapshot;
	decode: RestoreData;
	verifySnapshot: RestoreData;
};
/** The backup worker operations: encode a backup or snapshot, decode or verify one. */
export type CodecOperation = keyof Inputs;
/** Pair each worker operation with its own input so binary and structured requests cannot mix. */
export type CodecRequest<K extends CodecOperation = CodecOperation> = {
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

/**
 * Heuristic: a string value that looks like a secret regardless of its field name.
 * High Shannon entropy plus sufficient length, excluding recognised safe formats
 * (UUIDs, ISO timestamps). Complements isCredentialField so a credential stored
 * under an unexpected field name is still caught on export and refused on import.
 */
export function looksLikeSecret(value: unknown): boolean {
	if (typeof value !== 'string' || value.length < 20) return false;
	// Skip recognised safe formats: UUIDs and ISO 8601 timestamps are high-entropy
	// by construction but carry no credential material.
	if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return false;
	if (/^\d{4}-\d{2}-\d{2}T\d{2}:/.test(value)) return false;
	// Shannon entropy over character frequencies; > 4.5 bits/char is suspicious.
	const freq = new Map<string, number>();
	for (const ch of value) freq.set(ch, (freq.get(ch) ?? 0) + 1);
	let entropy = 0;
	for (const count of freq.values()) {
		const p = count / value.length;
		entropy -= p * Math.log2(p);
	}
	return entropy > 4.5;
}
