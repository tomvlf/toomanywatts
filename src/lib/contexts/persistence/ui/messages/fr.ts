// SPDX-License-Identifier: Apache-2.0
/**
 * @file The persistence context's words in French. Must match the English contract exactly:
 * the TypeScript compiler fails the build when a key is missing, extra or has the wrong
 * arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('fr');

export const fr: Messages = {
	type_to_confirm: (token) => `Tapez ${token} pour confirmer`,

	erase_heading: 'Effacer les données locales',
	erase_warning: 'Supprime tout ce qui se trouve sur cet appareil.',
	erase: 'Effacer',
	erasing: 'Effacement des données locales...',
	erased_status: (records) =>
		`${p(records, { one: '1 enregistrement local effacé', other: `${records} enregistrements locaux effacés` })}. ` +
		`Rechargement des Réglages...`,

	backups_heading: 'Sauvegardes',
	export_backup: 'Exporter la sauvegarde',
	restore_heading: 'Restaurer',
	backup_warning: 'Remplace toutes les données locales.',
	choose_file: 'Choisir un fichier',
	preparing_backup: 'Préparation de la sauvegarde...',
	backup_saved: (records) =>
		`Sauvegarde enregistrée (${p(records, { one: '1 enregistrement', other: `${records} enregistrements` })}).`,
	backup_download_started: (records) =>
		`Téléchargement de la sauvegarde lancé (${p(records, { one: '1 enregistrement', other: `${records} enregistrements` })}).`,
	reading_backup: 'Lecture de la sauvegarde...',
	backup_restored: (records, snapshots) =>
		`Sauvegarde restaurée : ${p(records, { one: '1 enregistrement de données', other: `${records} enregistrements de données` })} ` +
		`et ${p(snapshots, { one: '1 instantané sauvegardé', other: `${snapshots} instantanés sauvegardés` })}. ` +
		`Un nouvel instantané de récupération a été enregistré.`,
	switching_heading: 'Passer de l’app au navigateur ?',
	switching_body:
		'L’app Android et la version navigateur gardent des données séparées. Réimportez vos ' +
		'activités avec un fichier FIT ou une synchronisation Intervals.icu ; les plans du coach, ' +
		'les réglages et l’historique de bien-être sont recréés. Les sauvegardes gardent une ' +
		'copie — elles ne servent pas à transférer des données entre les deux.',

	phone_heading: 'Sauvegarde d’Android',
	phone_disclosure:
		'Vos entraînements, traces GPS et discussions vont alors, chiffrés, vers le compte Google de ce ' +
		'téléphone, et suivent vers un nouveau téléphone. Vos clés, non. Google demande un verrouillage ' +
		'de l’écran et garde au plus 25 Mo.',
	phone_toggle: 'Inclure mes données dans la sauvegarde d’Android',
	phone_copy: (date, size) => `Copie du ${date}, ${size}.`,
	phone_too_large:
		'Trop grande pour Google. Elle ne suit que si vous copiez directement vers un nouveau téléphone.',
	phone_busy: 'En cours...',
	phone_found: 'Une copie est venue de votre autre téléphone.',
	phone_restore: 'Restaurer cette copie',
	phone_delete: 'Supprimer cette copie',
	phone_delete_sure: 'Touchez encore pour la supprimer définitivement',

	snapshots_heading: 'Instantanés',
	create: 'Créer',
	creating_snapshot: 'Création de l’instantané...',
	snapshot_saved: 'Instantané de récupération enregistré sur cet appareil.',
	checking_snapshot: 'Vérification de l’instantané...',
	snapshot_restored: (records) =>
		`Instantané restauré : ${p(records, { one: '1 enregistrement de données', other: `${records} enregistrements de données` })}. ` +
		`Un nouvel instantané de récupération a été enregistré.`,
	deleting_snapshot: 'Suppression de l’instantané...',
	snapshot_deleted: 'Instantané de récupération supprimé.',
	restore: 'Restaurer',
	delete: 'Supprimer',
	replaces_with: (date) => `Remplace toutes les données par celles du ${date}`,
	restore_now: 'Restaurer maintenant',
	cancel: 'Annuler',
	snapshot_reason: {
		manual: 'manuel',
		restore: 'restauration',
		erase: 'effacement',
		migration: 'migration'
	},

	storage_heading: 'Stockage',
	loading: 'Chargement…',
	persistent: 'Persistant',
	not_persistent_denied: (date) => `Non persistant (refusé le ${date})`,
	not_persistent: 'Non persistant',
	make_persistent: 'Rendre persistant'
};
