// SPDX-License-Identifier: Apache-2.0
/**
 * @file The shared UI layer's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build
 * when a key is missing, extra or has the wrong arguments. Read messages through `messages()`
 * in index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';

const p = pluralForms('en');

export const en = {
	/** The sheet and the way back. */
	close: 'Close',
	sheet_failed: (reason: string) => `This part cannot be shown: ${reason}`,
	back: 'Back',

	/** The three columns of the Settings map. */
	flow_comes_in: 'Comes in',
	flow_stays: 'Stays on this device',
	flow_goes_out: 'Goes out',

	/** The app status rows. */
	app_status_reading: 'Reading app state...',
	status_version: 'Version',
	status_installed: 'Installed',
	status_yes: 'Yes',
	status_no: 'No',
	status_install_hint: 'Use Install app at the top when offered.',
	status_offline: 'Works offline',
	status_offline_ready: 'Ready',
	status_offline_not_ready: 'Not ready yet',
	status_offline_unavailable: 'Not available',
	status_offline_hint: 'Reload once while online.',
	status_update: 'Update',
	status_update_ready: 'Ready to apply',
	status_update_none: 'None waiting',
	status_update_hint: 'Use Apply update at the top (never during a ride).',

	/** The permissions rows. */
	permissions_title: 'Permissions',
	permissions_reading: 'Reading browser permissions...',
	permission_bluetooth: 'Bluetooth',
	permission_location: 'Location',
	perm_not_available: 'Not available in this browser',
	perm_browsers: 'Chrome, Edge, Opera, Brave or Samsung Internet on Android or desktop',
	perm_bluetooth_hint: (browsers: string) => `Use ${browsers}. The simulator works here.`,
	perm_no_adapter: 'No Bluetooth adapter found',
	perm_turn_on_hint: 'Turn Bluetooth on. The simulator still works.',
	perm_asked_each_time: 'Asked each time you connect',
	perm_indoor_works: 'Indoor rides still work.',
	perm_allowed: 'Allowed',
	perm_blocked: 'Blocked for this site',
	perm_blocked_hint: 'Allow it in site settings. Indoor rides still work.',
	perm_not_asked: 'Not asked yet',
	perm_not_reported: 'Not reported by this browser',

	/** The short texts of the Settings map cards and kept rows. */
	cant_read: 'Can’t read',
	off: 'Off',
	storage_not_persistent: (size: string) => `${size}, not persistent`,
	analysis_left: (n: number) => p(n, { one: '1 left', other: `${n} left` }),
	analysis_failed: (n: number) => p(n, { one: '1 failed', other: `${n} failed` }),
	analysis_done: 'Done',
	snapshots_none: 'None',
	doubles_none: 'None',
	app_update_ready: 'Update ready',
	app_not_offline: 'Not offline yet',
	permissions_asks_first: 'Asks first',
	permissions_location_allowed: 'Location allowed',
	permission_state: (name: string, value: string) => `${name}: ${value}`,
	import_importing: (percent: number) => `Importing ${percent}%`,
	import_formats: 'Strava ZIP, FIT or GPX',
	import_imported: (n: number) => p(n, { one: '1 imported', other: `${n} imported` }),
	intervals_both_ways: 'Activities, plans, thresholds, wellness, both ways',
	ai_goes_out: 'Your question, one item, plan and summaries',
	tiles_goes_out: 'Map area and IP address',
	kind_trainer: 'Trainer',
	kind_hr: 'Heart rate',
	kind_csc: 'Speed and cadence',
	kind_cps: 'Power meter',
	kind_footpod: 'Footpod',
	kind_controller: 'Controller',
	simulated: 'Simulated',
	device_state: (state: string) =>
		(
			{
				connecting: 'connecting',
				connected: 'connected',
				reconnecting: 'reconnecting',
				disconnected: 'disconnected'
			})[state] ?? state,
	device_text: (what: string, state: string) => `${what}, ${state}`,
	device_retired: 'No longer supported'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
