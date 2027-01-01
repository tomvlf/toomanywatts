// SPDX-License-Identifier: Apache-2.0
/**
 * @file The shared UI layer's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('fr');

export const fr: Messages = {
	close: 'Fermer',
	sheet_failed: (reason: string) => `Cette partie ne peut pas s’afficher : ${reason}`,
	back: 'Retour',

	flow_comes_in: 'Ce qui entre',
	flow_stays: 'Reste sur cet appareil',
	flow_goes_out: 'Ce qui sort',

	app_status_reading: "Lecture de l’état de l’app...",
	status_version: 'Version',
	status_installed: 'Installée',
	status_yes: 'Oui',
	status_no: 'Non',
	status_install_hint: 'Utilisez « Installer l’app » en haut quand il s’affiche.',
	status_offline: 'Fonctionne hors ligne',
	status_offline_ready: 'Prête',
	status_offline_not_ready: 'Pas encore prête',
	status_offline_unavailable: 'Non disponible',
	status_offline_hint: 'Rechargez une fois en ligne.',
	status_update: 'Mise à jour',
	status_update_ready: 'Prête à appliquer',
	status_update_none: 'Aucune en attente',
	status_update_hint: 'Utilisez « Appliquer la mise à jour » en haut (jamais pendant une sortie).',

	permissions_title: 'Autorisations',
	permissions_reading: 'Lecture des autorisations du navigateur...',
	permission_bluetooth: 'Bluetooth',
	permission_location: 'Localisation',
	perm_not_available: 'Non disponible dans ce navigateur',
	perm_browsers: 'Chrome, Edge, Opera, Brave ou Samsung Internet sur Android ou ordinateur',
	perm_bluetooth_hint: (browsers) => `Utilisez ${browsers}. Le simulateur fonctionne ici.`,
	perm_no_adapter: 'Aucun adaptateur Bluetooth trouvé',
	perm_turn_on_hint: 'Activez Bluetooth. Le simulateur fonctionne toujours.',
	perm_asked_each_time: 'Demandé à chaque connexion',
	perm_indoor_works: 'Les sorties en intérieur fonctionnent toujours.',
	perm_allowed: 'Autorisée',
	perm_blocked: 'Bloquée pour ce site',
	perm_blocked_hint:
		'Autorisez-la dans les réglages du site. Les sorties en intérieur fonctionnent toujours.',
	perm_not_asked: 'Pas encore demandé',
	perm_not_reported: 'Non signalé par ce navigateur',

	cant_read: 'Lecture impossible',
	off: 'Désactivé',
	storage_not_persistent: (size) => `${size}, non persistant`,
	analysis_left: (n) => p(n, { one: '1 restante', other: `${n} restantes` }),
	analysis_failed: (n) => p(n, { one: '1 échouée', other: `${n} échouées` }),
	analysis_done: 'Terminé',
	snapshots_none: 'Aucune',
	doubles_none: 'Aucune',
	app_update_ready: 'Mise à jour prête',
	app_not_offline: 'Pas encore hors ligne',
	permissions_asks_first: 'Demande d’abord',
	permissions_location_allowed: 'Localisation autorisée',
	permission_state: (name, value) => `${name} : ${value}`,
	import_importing: (percent) => `Importation ${percent} %`,
	import_formats: 'Strava ZIP, FIT ou GPX',
	import_imported: (n) => p(n, { one: '1 importée', other: `${n} importées` }),
	intervals_both_ways: 'Activités, plans, seuils, wellness, dans les deux sens',
	ai_goes_out: 'Votre question, un élément, le plan et des résumés',
	tiles_goes_out: 'Zone de la carte et adresse IP',
	kind_trainer: 'Home trainer',
	kind_hr: 'Fréquence cardiaque',
	kind_csc: 'Vitesse et cadence',
	kind_cps: 'Capteur de puissance',
	kind_footpod: 'Footpod',
	kind_controller: 'Télécommande',
	simulated: 'Simulé',
	device_state: (state) =>
		(
			{
				connecting: 'connexion',
				connected: 'connecté',
				reconnecting: 'reconnexion',
				disconnected: 'déconnecté'
			})[state] ?? state,
	device_text: (what, state) => `${what}, ${state}`,
	device_retired: 'N’est plus pris en charge'
};
