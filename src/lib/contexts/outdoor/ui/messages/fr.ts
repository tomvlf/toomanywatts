// SPDX-License-Identifier: Apache-2.0
/**
 * @file The outdoor context's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import type { Messages } from './en';

export const fr: Messages = {
	import_gpx_route: 'Importer un parcours GPX',
	reading_route: 'Lecture du parcours…',
	saved_route: (name) => (name ? `« ${name} » enregistré` : 'Enregistré'),
	file_too_large: 'Ce fichier est plus grand que 256 MiB. Choisissez un fichier GPX plus petit.',
	import_failed: (error) =>
		`Impossible d’importer le parcours : ${error} Choisissez un autre fichier GPX.`,
	read_failed: (cause) => `Impossible de lire ce fichier : ${cause}`,

	unnamed_route: 'Parcours sans nom',
	no_routes: 'Aucun parcours',
	read_routes_failed: (cause) => `Impossible de lire vos parcours : ${cause}`,
	save_failed: 'Impossible d’enregistrer.',
	save_failed_cause: (cause) => `Impossible d’enregistrer : ${cause}`,
	add_gpx: 'Ajouter GPX',
	route_picture: 'Parcours',
	metres_up: 'm de dénivelé',
	part_ride_whole: (range) => `Partie de ${range} ; rouler tout le parcours`,
	more_for: (name) => `Options pour ${name}`,
	part_start: 'Début de la partie',
	part_finish: 'Fin de la partie',
	your_routes: 'Vos parcours',
	start: 'Démarrer',
	make_goal: 'En faire mon objectif',
	no_heights: 'Ce fichier n’a pas de dénivelé.',
	other_routes: 'Autres parcours',
	remove_route_confirm: (name) => `Supprimer ${name} ?`,
	remove: 'Supprimer',
	keep: 'Conserver',
	name_label: 'Nom',
	save_name: 'Enregistrer le nom'
};
