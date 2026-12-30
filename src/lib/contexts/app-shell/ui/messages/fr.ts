// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app shell's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import type { Messages } from './en';

export const fr: Messages = {
	pages: {
		home: 'Accueil',
		coach: 'Coach',
		calendar: 'Calendrier',
		chat: 'Chat',
		train: 'Séance',
		library: 'Bibliothèque',
		routes: 'Parcours',
		activities: 'Activités',
		climbs: 'Ascensions',
		heatmap: 'Carte de chaleur',
		athlete: 'Athlète',
		timeMachine: 'Machine temporelle',
		settings: 'Réglages',
		privacy: 'Confidentialité'
	},

	title_home: 'Accueil',
	title_activities: 'Activités',
	title_activity: 'Activité',
	title_athlete: 'Athlète',
	title_calendar: 'Calendrier',
	title_chat: 'Chat',
	title_climbs: 'Ascensions',
	title_climb: 'Ascension',
	title_coach: 'Coach',
	title_editor: 'Éditeur de séance',
	title_heatmap: 'Carte de chaleur',
	title_library: 'Bibliothèque',
	title_named_climb: 'Ascension nommée',
	title_train: 'Séance',
	title_privacy: 'Confidentialité',
	title_routes: 'Parcours',
	title_settings: 'Réglages',
	title_intervals_callback: 'Connexion Intervals.icu',
	title_time_machine: 'Machine temporelle',
	title_track: 'Trace GPS',
	title_workout: 'Séance',

	skip_to_content: 'Aller au contenu',
	nav_main: 'Principal',
	nav_start_page: "Page d'accueil",
	nav_train: 'Séance',
	page_switch_label: (name) => `Pages ${name}`,
	offline_unavailable: (error) => `Support hors ligne indisponible : ${error}`,
	install_app: "Installer l'application",
	apply_update: 'Appliquer la mise à jour',
	update_refusal:
		'Un cockpit de sortie est ouvert dans un autre onglet. Fermez le cockpit pour mettre à jour.',
	updated_other_tab: 'Mis à jour dans un autre onglet',
	reload: 'Recharger',
	free_sport: (sport) => `${sport} libre`,

	language_title: 'Langue',
	language_system: 'Langue du navigateur',
	language_status: (name) => `Langue : ${name}.`,
	language_card_state: (name) => name
};
