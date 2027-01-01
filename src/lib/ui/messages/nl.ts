// SPDX-License-Identifier: Apache-2.0
/**
 * @file The shared UI layer's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('nl');

export const nl: Messages = {
	close: 'Sluiten',
	sheet_failed: (reason: string) => `Dit deel kan niet worden getoond: ${reason}`,
	back: 'Terug',

	flow_comes_in: 'Wat binnenkomt',
	flow_stays: 'Blijft op dit apparaat',
	flow_goes_out: 'Wat naar buiten gaat',

	app_status_reading: 'App-status lezen...',
	status_version: 'Versie',
	status_installed: 'Geïnstalleerd',
	status_yes: 'Ja',
	status_no: 'Nee',
	status_install_hint: 'Gebruik App installeren bovenaan wanneer die wordt aangeboden.',
	status_offline: 'Werkt offline',
	status_offline_ready: 'Klaar',
	status_offline_not_ready: 'Nog niet klaar',
	status_offline_unavailable: 'Niet beschikbaar',
	status_offline_hint: 'Herlaad één keer terwijl je online bent.',
	status_update: 'Update',
	status_update_ready: 'Klaar om toe te passen',
	status_update_none: 'Geen wachtend',
	status_update_hint: 'Gebruik Update toepassen bovenaan (nooit tijdens een rit).',

	permissions_title: 'Toestemmingen',
	permissions_reading: 'Browsertoestemmingen lezen...',
	permission_bluetooth: 'Bluetooth',
	permission_location: 'Locatie',
	perm_not_available: 'Niet beschikbaar in deze browser',
	perm_browsers: 'Chrome, Edge, Opera, Brave of Samsung Internet op Android of desktop',
	perm_bluetooth_hint: (browsers) => `Gebruik ${browsers}. De simulator werkt hier.`,
	perm_no_adapter: 'Geen Bluetooth-adapter gevonden',
	perm_turn_on_hint: 'Zet Bluetooth aan. De simulator werkt nog steeds.',
	perm_asked_each_time: 'Elke keer gevraagd bij verbinden',
	perm_indoor_works: 'Binnenritten werken nog steeds.',
	perm_allowed: 'Toegestaan',
	perm_blocked: 'Geblokkeerd voor deze site',
	perm_blocked_hint: 'Sta toe in de site-instellingen. Binnenritten werken nog steeds.',
	perm_not_asked: 'Nog niet gevraagd',
	perm_not_reported: 'Niet gerapporteerd door deze browser',

	cant_read: 'Niet te lezen',
	off: 'Uit',
	storage_not_persistent: (size) => `${size}, niet persistent`,
	analysis_left: (n) => p(n, { one: '1 resterend', other: `${n} resterend` }),
	analysis_failed: (n) => p(n, { one: '1 mislukt', other: `${n} mislukt` }),
	analysis_done: 'Afgerond',
	snapshots_none: 'Geen',
	doubles_none: 'Geen',
	app_update_ready: 'Update klaar',
	app_not_offline: 'Nog niet offline',
	permissions_asks_first: 'Vraagt eerst',
	permissions_location_allowed: 'Locatie toegestaan',
	permission_state: (name, value) => `${name}: ${value}`,
	import_importing: (percent) => `Importeren ${percent}%`,
	import_formats: 'Strava ZIP, FIT of GPX',
	import_imported: (n) => p(n, { one: '1 geïmporteerd', other: `${n} geïmporteerd` }),
	intervals_both_ways: 'Activiteiten, plannen, drempels, wellness, heen en terug',
	ai_goes_out: 'Je vraag, één item, plan en samenvattingen',
	tiles_goes_out: 'Kaartgebied en IP-adres',
	kind_trainer: 'Trainer',
	kind_hr: 'Hartfrequentie',
	kind_csc: 'Snelheid en cadans',
	kind_cps: 'Vermogensmeter',
	kind_footpod: 'Footpod',
	kind_controller: 'Controller',
	simulated: 'Gesimuleerd',
	device_state: (state) =>
		(
			{
				connecting: 'verbinden',
				connected: 'verbonden',
				reconnecting: 'opnieuw verbinden',
				disconnected: 'verbroken'
			})[state] ?? state,
	device_text: (what, state) => `${what}, ${state}`,
	device_retired: 'Niet meer ondersteund'
};
