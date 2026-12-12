// SPDX-License-Identifier: Apache-2.0
// Settings consumes receipts and metadata, never the backup payload or snapshot bytes.
export type { BackupExport, RestoreReceipt, SnapshotInfo, StorageQuota } from '../domain/model';
export { eraseToken, restoreToken } from '../domain/confirmation';
