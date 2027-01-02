// SPDX-License-Identifier: Apache-2.0
/**
 * @file The workouts context's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('nl');

export const nl: Messages = {
	editor_title: 'Trainingseditor',
	workout_name: 'Naam van de training',
	sport: 'Sport',
	step_legend: (n) => `Stap ${n}`,
	minutes: 'Minuten',
	target: 'Doel',
	target_pace: 'Tempo',
	target_hr: 'Hartslag',
	target_power: 'Vermogen',
	fastest_pace: (metres) => `Snelst (m:ss/${metres === 1000 ? 'km' : `${metres} m`})`,
	slowest_pace: (metres) => `Langzaamst (m:ss/${metres === 1000 ? 'km' : `${metres} m`})`,
	distance_step: 'Afstandsstap met CSS-doel',
	metres: 'Afstand (m)',
	percent_css: 'Intensiteit (% CSS)',
	rest_seconds: 'Rust daarna (s)',
	minimum_bpm: 'Minimum (bpm)',
	maximum_bpm: 'Maximum (bpm)',
	power_watts: 'Vermogen (W)',
	remove_step: (n) => `Stap ${n} verwijderen`,
	add_step: 'Stap toevoegen',
	saving: 'Opslaan…',
	save_workout: 'Training opslaan',
	picture_draft_label: 'De training tot nu toe',

	threshold_ftp: (ftp) => `FTP ${ftp} W`,
	threshold: 'Drempel',
	css_required: 'Vul je drempeltempo in bij Atleet om de tijd en het tempo te zien.',
	open_failed: (error) => `Kan de training niet openen. ${error}`,
	opening: 'Training openen…',
	save: 'Opslaan',
	done: 'Klaar',
	picture_label: (title) => `${title}, doelprofiel`,
	time: 'Tijd',
	load: 'Belasting',
	start: 'Starten',
	steps: 'Stappen',
	intensity_factor: 'Intensityfactor',
	cadence: 'Cadans',
	connect_devices: 'Apparaten verbinden',
	at_pool: 'In het zwembad',
	pool_rest: (span) => `${span} rust`,
	pool_swim_only: 'Deze pagina is alleen voor zwemtrainingen.',
	keep_screen_on: 'Scherm aanhouden',
	warm_up: 'Opwarmen',
	next: 'Volgende',
	type_it_in: 'Typ het in',
	close: 'Sluiten',

	basic: 'Basis',
	your_workout: 'Jouw training',

	zones: {
		1: 'Z1 herstel',
		2: 'Z2 duur',
		3: 'Z3 tempo',
		4: 'Z4 drempel',
		5: 'Z5 VO2 max',
		6: 'Z6 anaeroob',
		7: 'Z7 max'
	},

	library_title: 'Bibliotheek',
	search_examples: {
		ride: ['1 uur makkelijk', '3x12', '30/30', '45 min vo2', 'over-unders'],
		run: ['makkelijk', 'lange loop', 'intervallen', 'onder 40 min']
	},
	search: 'Zoeken',
	yours: 'Jouw',
	create_workout: 'Training maken',
	workouts: 'Trainingen',
	no_workouts: 'Nog geen trainingen hier.',
	another: 'Nog een',
	library_not_on_device: 'De bibliotheek staat nog niet op dit apparaat.',
	try_again: 'Opnieuw proberen',
	on_this_device: 'Op dit apparaat',
	search_workouts: 'Trainingen zoeken',
	clear: 'Wissen',
	remove_term: (label) => `${label} verwijderen`,
	not_used: 'Niet gebruikt: ',
	workout_word: (n) => p(n, { one: 'training', other: 'trainingen' }),
	no_match_all: 'Geen training heeft al deze criteria. Verwijder er een.',
	recent: 'Recent',
	popular_lengths: 'Populaire lengtes',
	saved: 'Opgeslagen',
	made_by_you: 'Door jou gemaakt',
	basics: 'Basis',

	time_and_effort: 'Tijd en inspanning',
	how_long: 'Hoe lang',
	three_hours_or_more: '3 u of meer',
	how_hard: 'Hoe zwaar',

	today: 'vandaag',
	yesterday: 'gisteren',

	before_first_step: 'Vóór de eerste stap',
	try_a_search: 'Probeer een tijd, zoals 45 min, of een inspanning in het Engels, zoals easy.'
};
