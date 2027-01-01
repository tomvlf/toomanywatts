// SPDX-License-Identifier: Apache-2.0
/**
 * @file The integrations context's words in Dutch. Must match the English contract exactly:
 * the TypeScript compiler fails the build when a key is missing, extra or has the wrong
 * arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('nl');

export const nl: Messages = {
	loading: 'Laden…',
	offline: 'Offline',

	intervals_disclosure: (origin) =>
		`De sleutel of aanmelding blijft in deze browser, wordt alleen naar ${origin} ` +
		`gestuurd en wordt nooit in een back-up opgenomen. Verbonden synchroniseert de app ` +
		`activiteiten, het plan van de coach (geplande trainingen met trainingsbestanden), ` +
		`drempels en welzijn in beide richtingen op de achtergrond. Wijzigingen in de ` +
		`Intervals.icu-kalender worden bij de volgende synchronisatie overschreven.`,
	athlete: 'Atleet',
	key_label: 'Sleutel',
	connected: 'Verbonden',
	plan_synced: 'Plan gesynchroniseerd',
	synced: 'Gesynchroniseerd',
	plan_synced_value: (date, revision) => `${date} · rev. ${revision}`,
	sync_plan_now: 'Plan nu synchroniseren',
	plan_elsewhere:
		'Op de kalender van Intervals.icu staat een ander plan, gemaakt op een ander toestel.',
	replace_plan: 'Vervangen door dit plan',
	choose_days: 'Kies je trainingsdagen',
	import_plan: 'Plan importeren',
	import_needs_empty: 'Importeren vereist een leeg plan: zet het eerst terug in Coach.',
	disconnect: 'Verbinding verbreken',
	connect_with_intervals: 'Verbinden met Intervals.icu',
	api_key_label: 'API-sleutel',
	checking: 'Controleren…',
	connect: 'Verbinden',
	connected_as: (name) => `Verbonden met Intervals.icu als ${name}.`,
	disconnected:
		'Verbinding verbroken. Deze browser is de verbinding vergeten; je activiteiten blijven.',
	plan_sync_status: (pushed, deleted) =>
		`Plan gesynchroniseerd: ${p(pushed, { one: '1 evenement', other: `${pushed} evenementen` })}, ` +
		`${p(deleted, { one: '1 verwijderd', other: `${deleted} verwijderd` })}.`,
	plan_already_synced: 'Plan al gesynchroniseerd.',
	plan_imported: (sessions) =>
		`Plan geïmporteerd: ${p(sessions, { one: '1 training', other: `${sessions} trainingen` })}.`,

	refresh: 'Vernieuwen',

	import_history: 'Historie importeren',
	from_since: (date) => `Vanaf ${date}…`,
	from_label: 'Van',
	stop: 'Stoppen',
	continue_import: 'Doorgaan',
	import: 'Importeren',
	imported_count: (n) => p(n, { one: '1 geïmporteerd', other: `${n} geïmporteerd` }),
	import_counts: (imported, duplicates, skipped, failed) =>
		`${p(imported, { one: '1 geïmporteerd', other: `${imported} geïmporteerd` })}, ` +
		`${p(duplicates, { one: '1 al aanwezig', other: `${duplicates} al aanwezig` })}, ` +
		`${p(skipped, { one: '1 overgeslagen', other: `${skipped} overgeslagen` })}, ` +
		`${p(failed, { one: '1 mislukt', other: `${failed} mislukt` })}`,
	up_to_date: 'Bijgewerkt',
	import_runs_while_open:
		'De import loopt zolang de app openstaat. Laat dit tabblad open staan, dan gaat hij vanzelf verder. Sluiten pauzeert hem; de volgende keer gaat hij verder waar hij gebleven was.',
	import_months: (done, total) =>
		`${p(done, { one: '1 maand', other: `${done} maanden` })} van ${p(total, { one: '1 maand', other: `${total} maanden` })} geïmporteerd`,
	not_connected: 'Niet verbonden',
	stopped_with: (message) => `Gestopt: ${message}`,
	skipped_count: (n) => p(n, { one: '1 overgeslagen', other: `${n} overgeslagen` }),

	ftp_and_weight: 'FTP en gewicht',
	update: 'Bijwerken',
	label_ftp: 'FTP',
	label_weight: 'Gewicht',
	threshold_saved: (label, value, unit, day) =>
		`${label} ${value} ${unit} opgeslagen vanaf ${day}.`,
	threshold_unchanged: (label, value, unit) => `${label} ${value} ${unit} staat al in je drempels.`,
	threshold_missing: (label) => `Intervals.icu heeft geen ${label.toLowerCase()}.`,

	upload_disclosure: 'Stuurt samples en GPS-track naar intervals.icu',
	uploaded_at: (when) => `Geüpload op ${when}`,
	uploading: 'Uploaden…',
	upload_again: 'Opnieuw uploaden',
	upload: 'Uploaden',
	uploaded_ok: 'Geüpload naar Intervals.icu.',
	uploaded_duplicate: 'Intervals.icu had deze activiteit al; er is niets gedupliceerd.'
};
