// SPDX-License-Identifier: Apache-2.0
/**
 * @file The persistence context's words in Dutch. Must match the English contract exactly:
 * the TypeScript compiler fails the build when a key is missing, extra or has the wrong
 * arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('nl');

export const nl: Messages = {
	type_to_confirm: (token) => `Typ ${token} om te bevestigen`,

	erase_heading: 'Lokale gegevens wissen',
	erase_warning: 'Verwijdert alles op dit apparaat.',
	erase: 'Wissen',
	erasing: 'Lokale gegevens wissen...',
	erased_status: (records) =>
		`${p(records, { one: '1 lokaal record gewist', other: `${records} lokale records gewist` })}. ` +
		`Instellingen herladen...`,

	backups_heading: 'Back-ups',
	export_backup: 'Back-up exporteren',
	restore_heading: 'Herstellen',
	backup_warning: 'Vervangt alle lokale gegevens.',
	choose_file: 'Bestand kiezen',
	preparing_backup: 'Back-up voorbereiden...',
	backup_saved: (records) =>
		`Back-up opgeslagen (${p(records, { one: '1 record', other: `${records} records` })}).`,
	backup_download_started: (records) =>
		`Back-updownload gestart (${p(records, { one: '1 record', other: `${records} records` })}).`,
	reading_backup: 'Back-up lezen...',
	backup_restored: (records, snapshots) =>
		`Back-up hersteld: ${p(records, { one: '1 gegevensrecord', other: `${records} gegevensrecords` })} ` +
		`en ${p(snapshots, { one: '1 opgeslagen snapshot', other: `${snapshots} opgeslagen snapshots` })}. ` +
		`Er is een nieuwe herstelsnapshot opgeslagen.`,
	switching_heading: 'Wisselen tussen de app en de browser?',
	switching_body:
		'De Android-app en de browserversie bewaren afzonderlijke gegevens. Importeer je ' +
		'activiteiten opnieuw met een FIT-bestand of een Intervals.icu-synchronisatie; ' +
		'coachplannen, instellingen en welzijnsgeschiedenis worden opnieuw aangemaakt. Back-ups ' +
		'bewaren een kopie — ze zijn geen manier om gegevens tussen de twee te verplaatsen.',

	snapshots_heading: 'Snapshots',
	create: 'Aanmaken',
	creating_snapshot: 'Snapshot aanmaken...',
	snapshot_saved: 'Herstelsnapshot opgeslagen op dit apparaat.',
	checking_snapshot: 'Snapshot controleren...',
	snapshot_restored: (records) =>
		`Snapshot hersteld: ${p(records, { one: '1 gegevensrecord', other: `${records} gegevensrecords` })}. ` +
		`Er is een nieuwe herstelsnapshot opgeslagen.`,
	deleting_snapshot: 'Snapshot verwijderen...',
	snapshot_deleted: 'Herstelsnapshot verwijderd.',
	restore: 'Herstellen',
	delete: 'Verwijderen',
	replaces_with: (date) => `Vervangt alle gegevens door die van ${date}`,
	restore_now: 'Nu herstellen',
	cancel: 'Annuleren',
	snapshot_reason: {
		manual: 'handmatig',
		restore: 'herstel',
		erase: 'wissen',
		migration: 'migratie'
	},

	storage_heading: 'Opslag',
	loading: 'Laden…',
	persistent: 'Permanent',
	not_persistent_denied: (date) => `Niet permanent (geweigerd op ${date})`,
	not_persistent: 'Niet permanent',
	make_persistent: 'Permanent maken'
};
