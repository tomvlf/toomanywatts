// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app shell's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import type { Messages } from './en';

export const nl: Messages = {
	pages: {
		home: 'Home',
		coach: 'Coach',
		calendar: 'Kalender',
		chat: 'Chat',
		train: 'Training',
		library: 'Bibliotheek',
		routes: 'Routes',
		activities: 'Activiteiten',
		climbs: 'Klimmen',
		heatmap: 'Heatmap',
		athlete: 'Atleet',
		timeMachine: 'Tijdmachine',
		settings: 'Instellingen',
		privacy: 'Privacy'
	},

	title_home: 'Home',
	title_activities: 'Activiteiten',
	title_activity: 'Activiteit',
	title_athlete: 'Atleet',
	title_calendar: 'Kalender',
	title_chat: 'Chat',
	title_climbs: 'Klimmen',
	title_climb: 'Klim',
	title_coach: 'Coach',
	title_editor: 'Trainingseditor',
	title_heatmap: 'Heatmap',
	title_library: 'Bibliotheek',
	title_named_climb: 'Benoemde klim',
	title_train: 'Training',
	title_privacy: 'Privacy',
	title_routes: 'Routes',
	title_settings: 'Instellingen',
	title_intervals_callback: 'Intervals.icu-aanmelding',
	title_time_machine: 'Tijdmachine',
	title_track: 'GPS-track',
	title_workout: 'Training',

	skip_to_content: 'Naar inhoud',
	nav_main: 'Hoofdmenu',
	nav_start_page: 'Startpagina',
	nav_train: 'Training',
	page_switch_label: (name) => `${name}-pagina's`,
	offline_unavailable: (error) => `Offline ondersteuning niet beschikbaar: ${error}`,
	install_app: 'App installeren',
	apply_update: 'Update toepassen',
	update_refusal:
		'Er is een ritcockpit open in een ander tabblad. Sluit de ritcockpit om te updaten.',
	updated_other_tab: 'Geüpdatet in een ander tabblad',
	reload: 'Herladen',
	free_sport: (sport) => `${sport} zonder plan`,

	language_title: 'Taal',
	language_system: 'Browserstandaard',
	language_status: (name) => `Taal: ${name}.`,
	language_card_state: (name) => name
};
