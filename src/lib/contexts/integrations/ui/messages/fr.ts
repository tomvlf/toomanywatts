// SPDX-License-Identifier: Apache-2.0
/**
 * @file The integrations context's words in French. Must match the English contract exactly:
 * the TypeScript compiler fails the build when a key is missing, extra or has the wrong
 * arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('fr');

export const fr: Messages = {
	loading: 'Chargement…',
	offline: 'Hors ligne',

	intervals_disclosure: (origin) =>
		`La clé ou la connexion reste dans ce navigateur, envoyée uniquement à ${origin}, ` +
		`jamais sauvegardée. Connectée, l’app synchronise les activités, le plan du coach ` +
		`(séances planifiées avec fichiers de séance), les seuils et le bien-être dans les ` +
		`deux sens en arrière-plan. Les modifications faites sur le calendrier Intervals.icu ` +
		`sont écrasées à la prochaine synchronisation.`,
	athlete: 'Athlète',
	key_label: 'Clé',
	connected: 'Connecté',
	plan_synced: 'Plan synchronisé',
	synced: 'Synchronisé',
	plan_synced_value: (date, revision) => `${date} · rév. ${revision}`,
	sync_plan_now: 'Synchroniser le plan maintenant',
	plan_elsewhere:
		'Le calendrier d’Intervals.icu contient un autre plan, fait sur un autre appareil.',
	replace_plan: 'Le remplacer par ce plan',
	choose_days: 'Choisir vos jours d’entraînement',
	import_plan: 'Importer le plan',
	import_needs_empty: 'L’import nécessite un plan vide : réinitialisez-le d’abord dans Coach.',
	disconnect: 'Se déconnecter',
	connect_with_intervals: 'Se connecter avec Intervals.icu',
	api_key_label: 'Clé API',
	checking: 'Vérification…',
	connect: 'Connecter',
	connected_as: (name) => `Connecté à Intervals.icu en tant que ${name}.`,
	disconnected: 'Déconnecté. Ce navigateur a oublié la connexion ; vos activités restent.',
	plan_sync_status: (pushed, deleted) =>
		`Plan synchronisé : ${p(pushed, { one: '1 événement', other: `${pushed} événements` })}, ` +
		`${p(deleted, { one: '1 supprimé', other: `${deleted} supprimés` })}.`,
	plan_already_synced: 'Plan déjà synchronisé.',
	plan_imported: (sessions) =>
		`Plan importé : ${p(sessions, { one: '1 séance', other: `${sessions} séances` })}.`,

	refresh: 'Actualiser',

	import_history: 'Importer l’historique',
	from_since: (date) => `Depuis le ${date}…`,
	from_label: 'Du',
	stop: 'Arrêter',
	continue_import: 'Continuer',
	import: 'Importer',
	imported_count: (n) => p(n, { one: '1 importée', other: `${n} importées` }),
	import_counts: (imported, duplicates, skipped, failed) =>
		`${p(imported, { one: '1 importée', other: `${imported} importées` })}, ` +
		`${p(duplicates, { one: '1 déjà présente', other: `${duplicates} déjà présentes` })}, ` +
		`${p(skipped, { one: '1 ignorée', other: `${skipped} ignorées` })}, ` +
		`${p(failed, { one: '1 en échec', other: `${failed} en échec` })}`,
	up_to_date: 'À jour',
	import_runs_while_open:
		'L’importation fonctionne tant que l’application est ouverte. Laissez cet onglet ouvert et elle continue toute seule. Le fermer la met en pause ; à la prochaine ouverture, elle reprend où elle s’était arrêtée.',
	import_months: (done, total) =>
		`${p(done, { one: '1 mois', other: `${done} mois` })} sur ${p(total, { one: '1 mois', other: `${total} mois` })} importés`,
	not_connected: 'Non connecté',
	stopped_with: (message) => `Arrêté : ${message}`,
	skipped_count: (n) => p(n, { one: '1 ignorée', other: `${n} ignorées` }),

	ftp_and_weight: 'FTP et poids',
	update: 'Mettre à jour',
	label_ftp: 'FTP',
	label_weight: 'Poids',
	threshold_saved: (label, value, unit, day) =>
		`${label} ${value} ${unit} enregistré depuis le ${day}.`,
	threshold_unchanged: (label, value, unit) =>
		`${label} ${value} ${unit} est déjà dans vos seuils.`,
	threshold_missing: (label) => `Intervals.icu n’a pas de ${label.toLowerCase()}.`,

	upload_disclosure: 'Envoie les échantillons et la trace GPS à intervals.icu',
	uploaded_at: (when) => `Envoyé le ${when}`,
	uploading: 'Envoi…',
	upload_again: 'Renvoyer',
	upload: 'Envoyer',
	uploaded_ok: 'Envoyé vers Intervals.icu.',
	uploaded_duplicate: 'Intervals.icu avait déjà cette activité ; rien n’a été dupliqué.'
};
