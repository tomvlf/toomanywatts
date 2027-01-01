// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the Settings page may know about backups and storage.
 */

// Settings consumes receipts and metadata, never the backup payload or snapshot bytes.
export type { BackupExport, PhoneBackupStatus, RestoreReceipt, SnapshotInfo, StorageQuota } from '../domain/model';
export { eraseToken, restoreToken } from '../domain/confirmation';
