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
	target_hr: 'Hartfrequentie',
	target_power: 'Vermogen',
	fastest_pace: 'Snelst (m:ss/km)',
	slowest_pace: 'Langzaamst (m:ss/km)',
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
	open_failed: (error) => `Kan de training niet openen. ${error}`,
	opening: 'Training openen…',
	save: 'Opslaan',
	picture_label: (title) => `${title}, doelprofiel`,
	time: 'Tijd',
	load: 'Belasting',
	start: 'Starten',
	steps: 'Stappen',
	intensity_factor: 'Intensityfactor',
	cadence: 'Cadans',
	connect_devices: 'Apparaten verbinden',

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
