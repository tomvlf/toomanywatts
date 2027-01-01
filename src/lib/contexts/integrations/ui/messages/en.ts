// SPDX-License-Identifier: Apache-2.0
/**
 * @file The integrations context's words in English. This file is the contract: `Messages` is
 * its type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the
 * build when a key is missing, extra or has the wrong arguments. Read messages through
 * `messages()` in index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';

const p = pluralForms('en');

export const en = {
	/** Words every panel shares. */
	loading: 'Loading…',
	offline: 'Offline',

	/** The Intervals.icu settings panel. The origin is passed in, never translated. */
	intervals_disclosure: (origin: string) =>
		`The key or sign-in stays in this browser, sent only to ${origin}, never backed up. ` +
		`Connected, the app syncs activities, the coach's plan (planned workouts with workout ` +
		`files), thresholds and wellness both ways in the background. Edits made on the ` +
		`Intervals.icu calendar are overwritten on the next sync.`,
	athlete: 'Athlete',
	key_label: 'Key',
	connected: 'Connected',
	plan_synced: 'Plan synced',
	synced: 'Synced',
	plan_synced_value: (date: string, revision: number) => `${date} · rev ${revision}`,
	sync_plan_now: 'Sync plan now',
	plan_elsewhere: 'The calendar on Intervals.icu holds another plan, made on another device.',
	replace_plan: 'Replace it with this plan',
	choose_days: 'Choose your training days',
	import_plan: 'Import plan',
	import_needs_empty: 'Import needs an empty plan: reset it in Coach first.',
	disconnect: 'Disconnect',
	connect_with_intervals: 'Connect with Intervals.icu',
	api_key_label: 'API key',
	checking: 'Checking…',
	connect: 'Connect',
	connected_as: (name: string) => `Connected to Intervals.icu as ${name}.`,
	disconnected: 'Disconnected. This browser forgot the connection; your activities stay.',
	plan_sync_status: (pushed: number, deleted: number) =>
		`Plan synced: ${pushed} event(s), ${deleted} removed.`,
	plan_already_synced: 'Plan already synced.',
	plan_imported: (sessions: number) => `Plan imported: ${sessions} session(s).`,

	/** The one line about the Intervals.icu copy on this device. */
	refresh: 'Refresh',

	/** The history import panel. Counts are activities. */
	import_history: 'Import history',
	from_since: (date: string) => `From ${date}…`,
	from_label: 'From',
	stop: 'Stop',
	continue_import: 'Continue',
	import: 'Import',
	imported_count: (n: number) => p(n, { one: '1 imported', other: `${n} imported` }),
	import_counts: (imported: number, duplicates: number, skipped: number, failed: number) =>
		`${p(imported, { one: '1 imported', other: `${imported} imported` })}, ` +
		`${p(duplicates, { one: '1 already here', other: `${duplicates} already here` })}, ` +
		`${p(skipped, { one: '1 skipped', other: `${skipped} skipped` })}, ` +
		`${p(failed, { one: '1 failed', other: `${failed} failed` })}`,
	up_to_date: 'Up to date',
	/** Why the range moves on its own while the panel is open (owner decision D8). */
	import_runs_while_open:
		'The import runs while the app is open. Leave this tab open and it continues by itself; closing the tab pauses it, and the next open resumes where it stopped.',
	/** The progress bar's words: months imported of the whole span. */
	import_months: (done: number, total: number) =>
		`${p(done, { one: '1 month', other: `${done} months` })} of ${p(total, { one: '1 month', other: `${total} months` })} imported`,
	/** The status panel's row when no Intervals.icu account is linked. */
	not_connected: 'Not connected',
	/** The stop reason itself comes from the import and stays as it is. */
	stopped_with: (message: string) => `Stopped: ${message}`,
	skipped_count: (n: number) => p(n, { one: '1 skipped', other: `${n} skipped` }),

	/** The FTP and weight panel. */
	ftp_and_weight: 'FTP and weight',
	update: 'Update',
	label_ftp: 'FTP',
	label_weight: 'Weight',
	threshold_saved: (label: string, value: number, unit: string, day: string) =>
		`${label} ${value} ${unit} saved from ${day}.`,
	threshold_unchanged: (label: string, value: number, unit: string) =>
		`${label} ${value} ${unit} is already in your thresholds.`,
	threshold_missing: (label: string) => `Intervals.icu has no ${label.toLowerCase()}.`,

	/** The upload of one activity. */
	upload_disclosure: 'Sends samples and GPS track to intervals.icu',
	uploaded_at: (when: string) => `Uploaded ${when}`,
	uploading: 'Uploading…',
	upload_again: 'Upload again',
	upload: 'Upload',
	uploaded_ok: 'Uploaded to Intervals.icu.',
	uploaded_duplicate: 'Intervals.icu already had this activity; nothing was duplicated.'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
