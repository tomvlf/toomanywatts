// SPDX-License-Identifier: Apache-2.0
/**
 * @file The workouts context's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('fr');

export const fr: Messages = {
	editor_title: 'Éditeur de séance',
	workout_name: 'Nom de la séance',
	sport: 'Sport',
	step_legend: (n) => `Étape ${n}`,
	minutes: 'Minutes',
	target: 'Cible',
	target_pace: 'Allure',
	target_hr: 'Fréquence cardiaque',
	target_power: 'Puissance',
	fastest_pace: (metres) => `Plus rapide (m:ss/${metres === 1000 ? 'km' : `${metres} m`})`,
	slowest_pace: (metres) => `Plus lent (m:ss/${metres === 1000 ? 'km' : `${metres} m`})`,
	distance_step: 'Étape en distance avec cible CSS',
	metres: 'Distance (m)',
	percent_css: 'Intensité (% CSS)',
	rest_seconds: 'Récupération ensuite (s)',
	minimum_bpm: 'Minimum (bpm)',
	maximum_bpm: 'Maximum (bpm)',
	power_watts: 'Puissance (W)',
	remove_step: (n) => `Supprimer l’étape ${n}`,
	add_step: 'Ajouter une étape',
	saving: 'Enregistrement…',
	save_workout: 'Enregistrer la séance',
	picture_draft_label: 'La séance jusqu’ici',

	threshold_ftp: (ftp) => `FTP ${ftp} W`,
	threshold: 'Seuil',
	css_required:
		'Ajoutez votre CSS dans Athlète pour calculer la durée et l’allure de cette séance.',
	open_failed: (error) => `Impossible d’ouvrir la séance. ${error}`,
	opening: 'Ouverture de la séance…',
	save: 'Enregistrer',
	done: 'Terminé',
	picture_label: (title) => `${title}, profil de cible`,
	time: 'Temps',
	load: 'Charge',
	start: 'Démarrer',
	steps: 'Étapes',
	intensity_factor: 'Facteur d’intensité',
	cadence: 'Cadence',
	connect_devices: 'Connecter des appareils',
	at_pool: 'À la piscine',
	pool_step: (current: number, total: number) => `Étape ${current} sur ${total}`,
	pool_progress: (done: number, total: number) => `${done} étapes sur ${total} terminées`,
	pool_rest: (seconds: number) => `Récupération ensuite : ${seconds} s`,
	keep_screen_on: 'Garder l’écran allumé',
	screen_on: 'Le verrouillage d’écran actif est allumé.',
	release_screen: 'Laisser l’écran se mettre en veille',
	pool_complete: 'Séance terminée. Notez ce que vous avez réellement nagé.',
	log_swim: 'Noter cette nage',
	reset_progress: 'Réinitialiser la progression',
	pool_swim_only: 'Cette page est réservée aux séances de natation.',
	pool_offline_hint:
		'Cette séance et votre progression restent sur cet appareil, même lorsque le téléphone se verrouille.',

	basic: 'Base',
	your_workout: 'Votre séance',

	zones: {
		1: 'Z1 récupération',
		2: 'Z2 endurance',
		3: 'Z3 tempo',
		4: 'Z4 seuil',
		5: 'Z5 VO2 max',
		6: 'Z6 anaérobie',
		7: 'Z7 max'
	},

	library_title: 'Bibliothèque',
	search: 'Rechercher',
	yours: 'Les vôtres',
	create_workout: 'Créer une séance',
	workouts: 'Séances',
	no_workouts: 'Pas encore de séance ici.',
	another: 'Autre',
	library_not_on_device: 'La bibliothèque n’est pas encore sur cet appareil.',
	try_again: 'Réessayer',
	on_this_device: 'Sur cet appareil',
	search_workouts: 'Rechercher des séances',
	clear: 'Effacer',
	remove_term: (label) => `Retirer ${label}`,
	not_used: 'Non utilisé : ',
	workout_word: (n) => p(n, { one: 'séance', other: 'séances' }),
	no_match_all: 'Aucune séance ne réunit tous ces critères. Retirez-en un.',
	recent: 'Récentes',
	popular_lengths: 'Durées populaires',
	saved: 'Enregistrées',
	made_by_you: 'Créées par vous',
	basics: 'Bases',

	time_and_effort: 'Temps et effort',
	how_long: 'Quelle durée',
	three_hours_or_more: '3 h ou plus',
	how_hard: 'Quel effort',

	today: 'aujourd’hui',
	yesterday: 'hier',

	before_first_step: 'Avant la première étape',
	try_a_search: 'Essayez une durée, comme 45 min, ou un effort en anglais, comme easy.'
};
