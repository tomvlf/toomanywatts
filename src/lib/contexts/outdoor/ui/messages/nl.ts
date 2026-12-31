// SPDX-License-Identifier: Apache-2.0
/**
 * @file The outdoor context's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import type { Messages } from './en';

export const nl: Messages = {
	import_gpx_route: 'Een GPX-route importeren',
	reading_route: 'Route lezen…',
	saved_route: (name) => (name ? `“${name}” opgeslagen` : 'Opgeslagen'),
	file_too_large: 'Dit bestand is groter dan 256 MiB. Kies een kleiner GPX-bestand.',
	import_failed: (error) =>
		`Kan de route niet importeren: ${error} Kies een ander GPX-bestand.`,
	read_failed: (cause) => `Kan dit bestand niet lezen: ${cause}`,

	unnamed_route: 'Route zonder naam',
	no_routes: 'Geen routes',
	read_routes_failed: (cause) => `Kan je routes niet lezen: ${cause}`,
	save_failed: 'Kan dit niet opslaan.',
	save_failed_cause: (cause) => `Kan dit niet opslaan: ${cause}`,
	add_gpx: 'GPX toevoegen',
	route_picture: 'Route',
	metres_up: 'hoogtemeters',
	part_ride_whole: (range) => `Deel vanaf ${range}; de hele route rijden`,
	more_for: (name) => `Meer voor ${name}`,
	part_start: 'Start van het deel',
	part_finish: 'Eind van het deel',
	your_routes: 'Jouw routes',
	start: 'Starten',
	make_goal: 'Maak er mijn doel van',
	no_heights: 'Dit bestand heeft geen hoogtemeters.',
	other_routes: 'Andere routes',
	remove_route_confirm: (name) => `${name} verwijderen?`,
	remove: 'Verwijderen',
	keep: 'Behouden',
	name_label: 'Naam',
	save_name: 'Naam opslaan'
};
