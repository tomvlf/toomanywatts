// SPDX-License-Identifier: Apache-2.0
/**
 * @file The persistence context's words in English. This file is the contract: `Messages` is
 * its type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the
 * build when a key is missing, extra or has the wrong arguments. Read messages through
 * `messages()` in index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';

const p = pluralForms('en');

export const en = {
	/**
	 * The typed confirmation. The token itself is the domain's own word (ERASE, RESTORE),
	 * passed in and never translated; only the words around it change.
	 */
	type_to_confirm: (token: string) => `Type ${token} to confirm`,

	/** The erase panel. */
	erase_heading: 'Erase local data',
	erase_warning: 'Deletes everything on this device.',
	erase: 'Erase',
	erasing: 'Erasing local data...',
	erased_status: (records: number) =>
		`Erased ${p(records, { one: '1 local record', other: `${records} local records` })}. Reloading Settings...`,

	/** The backups panel. */
	backups_heading: 'Backups',
	export_backup: 'Export backup',
	restore_heading: 'Restore',
	backup_warning: 'Replaces all local data.',
	choose_file: 'Choose file',
	preparing_backup: 'Preparing backup...',
	backup_saved: (records: number) =>
		`Backup saved (${p(records, { one: '1 record', other: `${records} records` })}).`,
	backup_download_started: (records: number) =>
		`Backup download started (${p(records, { one: '1 record', other: `${records} records` })}).`,
	reading_backup: 'Reading backup...',
	backup_restored: (records: number, snapshots: number) =>
		`Backup restored: ${p(records, { one: '1 data record', other: `${records} data records` })} ` +
		`and ${p(snapshots, { one: '1 saved snapshot', other: `${snapshots} saved snapshots` })}. ` +
		`A new recovery snapshot was saved.`,
	switching_heading: 'Switching between the app and the browser?',
	switching_body:
		'The Android app and the browser version keep separate data. Reimport your activities with a ' +
		'FIT file or an Intervals.icu sync; coach plans, settings and wellness history are recreated. ' +
		'Backups keep a copy — they are not a way to move data between the two.',

	/** Android's own backup, in the Android app only. */
	phone_heading: "Android's backup",
	phone_disclosure:
		'Your training, GPS tracks and chats then go encrypted to the Google account on this phone, and ' +
		'along to a new phone. Your keys do not. Google needs a screen lock and keeps at most 25 MB.',
	phone_toggle: "Include my data in Android's backup",
	phone_copy: (date: string, size: string) => `Copy of ${date}, ${size}.`,
	phone_too_large: 'Too large for Google. It only goes along when you copy straight to a new phone.',
	phone_busy: 'Busy...',
	phone_found: 'A copy came along from your other phone.',
	phone_restore: 'Restore this copy',
	phone_delete: 'Delete this copy',
	phone_delete_sure: 'Tap again to delete it for good',

	/** The snapshots panel. */
	snapshots_heading: 'Snapshots',
	create: 'Create',
	creating_snapshot: 'Creating snapshot...',
	snapshot_saved: 'Recovery snapshot saved on this device.',
	checking_snapshot: 'Checking snapshot...',
	snapshot_restored: (records: number) =>
		`Snapshot restored: ${p(records, { one: '1 data record', other: `${records} data records` })}. ` +
		`A new recovery snapshot was saved.`,
	deleting_snapshot: 'Deleting snapshot...',
	snapshot_deleted: 'Recovery snapshot deleted.',
	restore: 'Restore',
	delete: 'Delete',
	replaces_with: (date: string) => `Replaces all data with ${date}`,
	restore_now: 'Restore now',
	cancel: 'Cancel',
	/** The reason a recovery copy exists, by its domain code. */
	snapshot_reason: {
		manual: 'manual',
		restore: 'restore',
		erase: 'erase',
		migration: 'migration'
	},

	/** The storage panel. */
	storage_heading: 'Storage',
	loading: 'Loading…',
	persistent: 'Persistent',
	not_persistent_denied: (date: string) => `Not persistent (denied ${date})`,
	not_persistent: 'Not persistent',
	make_persistent: 'Make persistent'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
