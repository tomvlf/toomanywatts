// SPDX-License-Identifier: Apache-2.0
/**
 * @file The coaching context's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import { hasNoun, sportNoun } from '$lib/shared-kernel/sports';
import type { Messages } from './en';

const p = pluralForms('fr');

/** The noun a sport goes by inside a sentence; all of them are feminine here. */
const nounOf = (sport: string): string =>
	hasNoun(sport) ? sportNoun(sport, sport, 1, 'fr') : 'séance';
/** The word a session's kind goes by, agreeing with those feminine nouns. */
const kindOf = (kind: string): string =>
	kind === 'long' ? 'longue' : kind === 'hard' ? 'difficile' : 'facile';
/** Capitalizes the first letter of a phrase. */
const cap = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** The kind words of the week bars, by their code. */
const BAR_KIND: Readonly<Record<string, string>> = {
	easy: 'facile',
	long: 'longue',
	hard: 'difficile',
	other: 'activité'
};
/** The words for the coach rule a change goes past, by its id. */
const RULE_WORDS: Readonly<Record<string, string>> = {
	'hard-spacing': 'Deux jours difficiles de suite',
	'taper-integrity': "Travail dur proche de l'objectif",
	'recovery-week': 'Ceci est une semaine de récupération',
	'session-spike-cap': "Plus long que d'habitude",
	'ramp-rate': 'Une grosse semaine'
};

export const fr: Messages = {
	loading: 'Chargement…',
	today: "Aujourd'hui",
	today_narrow: () => 'Auj.',
	tomorrow: 'Demain',
	yesterday: 'Hier',
	rest: 'Repos',
	rest_low: 'repos',
	goal: 'Objectif',
	coach: 'Coach',
	workout: 'Séance',
	workout_low: 'séance',
	back: 'Retour',
	start: 'Démarrer',
	at_pool: 'À la piscine',
	add: 'Ajouter',
	done: 'Terminé',
	next: 'Suivant',
	options: 'Options',
	week: 'Semaine',
	weeks: 'Semaines',
	load: 'Charge',
	load_low: 'charge',
	changes: 'Changements',
	month: 'Mois',
	calendar: 'Calendrier',
	week_n: (n) => `Semaine ${n}`,
	your_week: 'Votre semaine',
	your_season: 'Votre saison',
	your_plan: 'Votre plan',
	this_week: 'Cette semaine',
	next_week: 'Semaine prochaine',
	last_week: 'Semaine dernière',
	week_of: (date) => `Semaine du ${date}`,
	previous_month: 'Mois précédent',
	next_month: 'Mois suivant',
	of_hours: (done, planned) => `${done} sur ${planned}`,
	a_week: (hours) => `${hours} par semaine`,
	days_count: (n) => p(n, { one: '1 jour', other: `${n} jours` }),
	days_to_go: (n) => p(n, { one: '1 jour restant', other: `${n} jours restants` }),
	days_ago: (n) => p(n, { one: 'il y a 1 jour', other: `il y a ${n} jours` }),
	weekday_letters: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],

	noun: (sport) => nounOf(sport),
	kind_sport: (kind, sport) => cap(`${nounOf(sport)} ${kindOf(kind)}`),
	kind_sport_low: (kind, sport) => `${nounOf(sport)} ${kindOf(kind)}`,
	kind_long: 'Longue',
	kind_easy_low: 'facile',
	kind_hard_low: 'difficile',
	kind_long_low: 'longue',

	phase_base: 'base',
	phase_build: 'construction',
	phase_peak: 'pic',
	phase_recovery: 'récupération',
	phase_taper: 'affûtage',
	phase_base_why: "Base : surtout du travail d'endurance facile pour construire le moteur aérobie.",
	phase_build_why: "Construction : le Sweet spot et le seuil s'ajoutent aux sorties d'endurance.",
	phase_peak_why: "Pic : le travail le plus spécifique et le plus dur avant l'affûtage.",
	phase_recovery_why:
		"Récupération : chaque quatrième semaine descend à 70 % des semaines précédentes pour absorber l'entraînement.",
	phase_taper_why:
		'Affûtage : le volume descend vers 55 % de la dernière semaine normale, pour arriver frais.',

	poster_route_name: 'Votre parcours',
	poster_route_size: 'GPX',
	poster_fondo_name: 'Gran fondo',
	poster_fondo_size: '120 km',
	poster_century_name: 'Sortie de 100 km',
	poster_century_size: 'Un jour',
	poster_holiday_name: 'Sorties de vacances',
	poster_holiday_size: '60 km par jour',
	poster_mountain_name: 'Course de montagne par étapes',
	poster_mountain_size: '5 jours',
	poster_half_name: 'Semi-marathon',
	poster_half_size: '21 km',
	poster_marathon_name: 'Marathon',
	poster_marathon_size: '42 km',
	poster_trail_name: 'Course trail par étapes',
	poster_trail_size: '5 jours',
	poster_fitness_name: 'Se mettre en forme',
	poster_fitness_size: 'Sans événement',
	goal_swim_1500_name: '1\u00a0500\u00a0m à la nage',
	goal_swim_1500_size: 'En piscine',
	goal_open_water_3_name: '3 km à la nage',
	goal_open_water_3_size: 'Eau libre',
	goal_open_water_5_name: '5 km à la nage',
	goal_open_water_5_size: 'Eau libre',
	goal_row_2000_name: '2\u00a0000\u00a0m à l’aviron',
	goal_row_2000_size: 'Course',
	goal_head_race_name: 'Tête de rivière',
	goal_head_race_size: '6 km en rivière',
	goal_row_half_name: 'Semi-marathon à l’aviron',
	goal_row_half_size: '21 km',

	day_aria: (date, isToday, said) => `${date}${isToday ? ", aujourd'hui" : ''} : ${said}`,
	said_goal_day: "jour d'objectif",
	said_done: (time) => `fait, ${time}`,
	said_rest: 'repos',
	said_no_activity: 'aucune activité',
	said_name_done: (name, time) => `${name}, fait, ${time}`,
	said_name_missed: (name, time) => `${name}, manqué, ${time}`,
	said_name_held: (name, time) => `${name}, retenu, ${time}`,
	said_name_open: (name) => `${name}, rien enregistré`,
	said_name_time: (name, time) => `${name}, ${time}`,

	see_ride: 'Voir la sortie',
	open_workout: 'Ouvrir la séance',
	new_goal: 'Nouvel objectif',
	week_under_bike: 'La semaine sous le vélo',
	week_with_hours: (n, hours) => `Semaine ${n}, ${hours}`,

	road_aria: 'Votre saison sous forme de route. Flèche haut pour avancer, flèche bas pour reculer.',
	stop_aria: (n, isCurrent, phase, done, planned) =>
		`Semaine ${n}${isCurrent ? ', cette semaine' : ''}, ${phase}, ${done} sur ${planned}`,
	back_to_today: "Retour à aujourd'hui",

	week_before: 'Semaine précédente',
	week_after: 'Semaine suivante',
	not_planned: (hours) => `non prévu, ${hours}`,
	effort_label: (title) => `Effort : ${title}`,
	time: 'Temps',
	effort: 'Effort',
	biggest_week: 'Plus grande semaine',
	goal_asks: "Attente de l'objectif",
	longest_label: (what) => `Plus longue ${what}`,
	how_doing: 'Comment allez-vous ?',
	how_feel: 'Comment vous sentez-vous ?',
	why_this_day: 'Pourquoi ce jour',
	season_climb_aria: 'Votre saison comme une ascension',

	bar_said: (day, kind, hours, done) =>
		`${day} : ${BAR_KIND[kind] ?? kind} ${hours}${done ? ', fait' : ''}`,
	said_free: (day) => `${day} libre`,
	said_goal: (day) => `${day} objectif`,
	bars_aria: (label, said) => `${label} : ${said || 'rien de prévu'}`,

	goal_hours: (hours) => `Objectif ${hours}`,
	season_climb_label: (weeks, biggest, week) =>
		`Ascension : ${p(weeks, { one: '1 semaine', other: `${weeks} semaines` })}, plus grande semaine ${biggest}, semaine ${week}`,
	season_climb_empty: 'Ascension, pas encore planifiée',

	fitness: 'Forme',
	fatigue: 'Fatigue',
	form: 'Fraîcheur',

	nothing_recorded: 'Rien enregistré',
	import_sport: (noun) => `Importer la ${noun}`,
	i_missed_it: "Je l'ai manquée",

	report_not_checked: 'Rapport de route : pas encore vérifié',
	report_heading: (clear, unavailable, fired) =>
		`Rapport de route : ${[
			`${clear} conformes`,
			unavailable ? `${unavailable} impossibles à vérifier` : null,
			fired ? `${fired} ont atteint une limite` : null
		]
			.filter(Boolean)
			.join(', ')}`,
	state_clear: 'conforme',
	state_unavailable: 'impossible à vérifier',
	state_fired: 'limite atteinte',
	state_info: 'pour information',
	not_medical_line: (when) => `${when} · pas un avis médical`,

	hr_vs_usual: (sport) => `${sport} : fréquence cardiaque vs habituelle`,
	last3_above: 'Les 3 dernières au moins 5 bpm au-dessus',
	decoupling: (sport) => `${sport} : découplage`,
	under5: 'moins de 5 %',
	over5: '5 % ou plus',
	new_estimate: (text) => `Nouvelle estimation : ${text}`,

	plan_adapted: 'Plan adapté.',
	no_changes: 'Aucun changement de plan.',
	plan_updated: 'Plan mis à jour.',
	review_load: 'Vérifier la charge',
	reviewing: 'Vérification…',
	review: 'Vérifier',
	missed_sessions: 'Séances manquées',
	past_sessions: 'Séances passées',
	confirm_missed_aria: (sport, date) => `Confirmer la séance ${sport} manquée du ${date}`,
	i_missed_these: 'Je les ai manquées',
	updating: 'Mise à jour…',
	adapt_plan: 'Adapter le plan',

	most_time_per_day: 'Temps maximum par jour',
	minutes_less: (day) => `${day} : 15 minutes de moins`,
	most_minutes: (day) => `${day} : minutes maximum`,
	minutes_more: (day) => `${day} : 15 minutes de plus`,
	day_sport: (day) => `Sport du ${day}`,

	guardrail_warnings: 'Avertissements des garde-fous',
	checking: 'Vérification…',
	recheck_warnings: 'Revérifier les avertissements',
	check_failed: (error) =>
		`Impossible de vérifier les garde-fous. Votre plan est inchangé. ${error}`,
	no_warnings: 'Aucun avertissement',
	show_warnings: (n) =>
		p(n, { one: 'Afficher 1 avertissement', other: `Afficher ${n} avertissements` }),
	hide_warnings: 'Masquer les avertissements',
	warning: 'Avertissement',
	data_unavailable: 'Données indisponibles',

	longest_day: 'Jour le plus long',
	none: 'Aucun',

	aim: 'But',
	finish: 'Terminer',
	go_for_time: 'Viser un temps',
	goal_name: "Nom de l'objectif",
	start_date: 'Date de début',
	goal_date: "Date de l'objectif",
	importance: 'Importance',
	priority_a: 'Objectif principal',
	priority_b: 'Important',
	priority_c: 'Simple entraînement',
	taper_days: (n) => `Affûtage de ${n} jours`,
	season_shape: 'Forme de la saison',
	shape_linear: 'Linéaire',
	shape_block: 'Par blocs',
	shape_reverse: 'Linéaire inversé',
	shape_polarized: 'Polarisé',
	shape_pyramidal: 'Pyramidal',
	focus_base: 'base',
	focus_aerobic: 'aérobie',
	focus_threshold: 'seuil',
	focus_vo2max: 'VO2max',
	focus_race: 'spécifique course',
	shape_stage: (percent, focus) => `${percent} % ${focus}`,

	reset_coaching_plan: 'Réinitialiser le plan de coaching',
	reset_warning:
		'Supprime tous les plans de coaching enregistrés et leur historique de cet appareil. Les activités, seuils et réglages sont conservés. Si ce plan était synchronisé avec Intervals.icu, ses événements de calendrier y sont supprimés immédiatement — hors ligne ou en pleine sortie, à la prochaine synchronisation.',
	type_to_confirm: (token) => `Tapez ${token} pour confirmer`,
	resetting: 'Réinitialisation…',
	reset_plan: 'Réinitialiser le plan',

	estimate_ftp: 'Estimer la FTP',
	test: 'Test',
	choose: 'Choisir',
	test_8min: 'Test de 8 minutes',
	test_20min: 'Test de 20 minutes',
	estimate: 'Estimer',
	ftp_result: (watts, percent, best) => `FTP ${watts} W · ${percent} % de ${best} W`,

	season_details: 'Détails de la saison',
	season_summary: 'Résumé de la saison',
	total: 'Total',
	hard_sessions: 'Séances difficiles',
	most_per_week: 'Maximum par semaine',
	recent_noun: (noun) => `${cap(noun)} récentes`,
	confidence: 'Confiance',
	confidence_low: 'faible',
	confidence_medium: 'moyenne',
	longest_session: 'Séance la plus longue',
	hard_minutes_week: 'Minutes difficiles par semaine',
	goal_now_plan_aria: 'Objectif, maintenant et plan',
	last_8_weeks: '8 dernières semaines',
	this_plan: 'Ce plan',
	phase: 'Phase',
	target_min: 'Cible (min)',
	scheduled_min: 'Prévu (min)',
	hard_min: 'Difficile (min)',
	sessions: 'Séances',
	empty_days: (n) => ` (${n} vides)`,

	changes_after_today: (n) =>
		p(n, { one: "1 changement après aujourd'hui", other: `${n} changements après aujourd'hui` }),
	audit_plan_created: 'Plan créé',
	audit_today_decision: 'Décision du jour',
	audit_session_reviewed: 'Séance vérifiée',
	audit_goal_warnings: 'Avertissements des garde-fous (sans changement de plan)',
	audit_ai_revised: (model) => `Plan révisé par IA (${model})`,
	audit_history_updated: "Historique d'entraînement mis à jour",
	audit_recalculated: 'Plan recalculé',
	audit_reviewed: 'Plan vérifié',
	audit_adapted: 'Plan adapté',
	audit_imported: 'Plan importé',
	replanned: 'Replanifié',
	week_aria: (start, end) => `Semaine du ${start} au ${end}`,
	load_method: (method) => (method === 'none' ? "Stress d'entraînement" : (method ?? 'TSS')),
	status_planned: 'prévu',
	status_completed: 'terminé',
	status_missed: 'manqué',
	status_withheld: 'retenu',
	history: 'Historique',
	planned_vs_recorded: 'Prévu vs enregistré',
	measure: 'Mesure',
	planned: 'Prévu',
	recorded: 'Enregistré',
	duration: 'Durée',
	training_stress: "Stress d'entraînement",

	pick_route: 'Choisissez un parcours.',
	pick_date: 'Choisissez une date.',
	date_after_start: "La date de l'objectif doit être après la date de début.",
	pick_training_day: "Choisissez un jour d'entraînement.",
	minutes_range: (day) => `${day} : saisissez 1 à 1440 minutes entières.`,
	planning: 'Planification…',
	no_workout_fits: 'Aucune séance ne tient dans ces jours.',
	days_stay_empty: (n, noun) =>
		p(n, {
			one: `1 jour reste vide : aucune ${noun} ne tient.`,
			other: `${n} jours restent vides : aucune ${noun} ne tient.`
		}),
	biggest_week_reach: (reach) => `Plus grande semaine ${reach}.`,
	longest_session_reach: (noun, reach) => `Plus longue ${noun} ${reach}.`,
	ask_weight_ftp: 'Quel est votre poids, et quelle est votre FTP ?',
	ask_ftp: 'Quelle est votre FTP ?',
	ask_weight: 'Quel est votre poids ?',
	cannot_save: (cause) => `Impossible d'enregistrer ceci : ${cause}`,
	cannot_estimate: (cause) => `Impossible d'estimer ce parcours : ${cause}`,
	save_failed: (cause) =>
		`Impossible de terminer l'enregistrement du plan. Rechargez la page avant de réessayer. ${cause}`,
	back_to_date: 'Retour à la date',
	back_to_goals: 'Retour aux objectifs',
	change_date_aria: (date) => `Changer la date, ${date}`,
	road_facts: (km, metres) => `${km} km, ${metres} m de dénivelé`,
	about_hours: (hours) => `environ ${hours}`,
	where_headed: 'Où allez-vous ?',
	when_is_it: "C'est quand ?",
	until_when: "Jusqu'à quand ?",
	which_days: 'Quels jours pouvez-vous vous entraîner ?',
	saving: 'Enregistrement…',
	change_plan: 'Modifier le plan',
	create_plan: 'Créer le plan',
	your_routes: 'Vos parcours',
	estimating: 'Estimation…',
	weight_kg: 'Poids, kg',
	ftp_w: 'FTP, W',

	training_days: "Jours d'entraînement",
	day_kind_aria: (day, kind, hours) => `${day}, ${kind}, ${hours}`,
	off: 'Inactif',
	picker_easy: 'Facile',
	picker_hard: 'Dur',
	picker_long: 'Long',
	picker_off: 'Non',

	add_to_today: "Ajouter à aujourd'hui",
	add_to_day: (day) => `Ajouter au ${day}`,
	best: 'Meilleur',

	planned_hours: (hours) => `Prévu ${hours}`,
	held_back: 'Retenu par votre coach',
	not_recorded: 'Non enregistré',
	not_done: 'Non fait',
	skipped: 'Sautée',
	act_move: 'Déplacer',
	act_skip: 'Sauter',
	act_remove: 'Retirer',
	act_restore: 'Remettre',
	act_unlink: 'Dissocier',
	act_aria: (act, name) => `${act} ${name}`,
	moved_from: (day) => `Déplacé depuis ${day}`,
	planned_in_intervals: 'Prévu dans Intervals.icu',
	simulated: 'Simulé',
	nothing_planned: 'Rien de prévu',
	make_plan: 'Créer un plan',

	nothing_here: 'Rien ici pour le moment',
	import_rides: 'Importer des sorties',
	connect_intervals: 'Connecter Intervals.icu',
	try_again: 'Réessayer',
	undo: 'Annuler',

	new_plan: 'Nouveau plan',
	change_goal_days: "Changer l'objectif ou les jours",
	all_weeks: (n) => `Toutes les ${n} semaines`,
	checks: 'Vérifications',
	heart_rate: 'Fréquence cardiaque',
	recording_coverage: "Couverture d'enregistrement",

	error_recorder: (error) => `Impossible d'ouvrir l'enregistreur. Réessayez. ${error}`,
	error_reload_after_save:
		"Votre saisie a été enregistrée, mais Coach n'a pas pu recharger. Rechargez pour voir le résultat.",
	error_saved_refresh: (cause) => `Votre plan a été enregistré. Rechargez pour le voir. ${cause}`,
	error_create_plan: (error) => `Impossible de créer un plan. ${error}`,
	plans_removed: (n) =>
		p(n, {
			one: "1 plan de coaching et l'historique enregistré ont été supprimés. Les activités, seuils et réglages ont été conservés.",
			other: `${n} plans de coaching et l'historique enregistré ont été supprimés. Les activités, seuils et réglages ont été conservés.`
		}),
	error_reset: (error) => `Impossible de réinitialiser le plan de coaching. ${error}`,
	error_review: (error) =>
		`Impossible de terminer la vérification du plan. ${error} Rechargez et réessayez.`,
	error_review_reload: (error) =>
		`La vérification a été enregistrée, mais Coach n'a pas pu recharger. Rechargez pour voir le résultat. ${error}`,
	error_review_gone:
		'La vérification a été enregistrée, mais le plan est introuvable. Rechargez la page.',
	error_adaptation: (error) =>
		`Impossible de terminer l'adaptation. Rechargez la page et réessayez. ${error}`,
	error_coach_offer: (error) =>
		`Impossible de lire la proposition du coach pour aujourd'hui. ${error}`,
	error_calendar: (error) => `Impossible de lire votre calendrier. ${error}`,
	error_save_change: (cause) => `Impossible d'enregistrer le changement. ${cause}`,
	error_read_days: (cause) => `Impossible de lire les jours. ${cause}`,
	error_read_workouts: (cause) => `Impossible de lire les séances. ${cause}`,
	error_unlink: (cause) => `Impossible de dissocier la séance. ${cause}`,

	swapped_with: (name) => `Échangé avec ${name}`,
	moved_to: (day, warning) => `Déplacé au ${day}${warning ? `. ${warning}` : ''}`,
	name_skipped: (name) => `${name} sautée`,
	name_back: (name) => `${name} est de retour`,
	name_removed: (name) => `${name} retirée`,
	name_added: (name) => `${name} ajoutée`,
	move_title: (name) => `Déplacer : ${name}`,
	undone: 'Annulé',

	/** The coach rules a change goes past, in a few words. */
	rule_words: (rule) => RULE_WORDS[rule] ?? "Plus que votre coach ne l'avait prévu",

	sport_noun: (sport, label) => (hasNoun(sport) ? sportNoun(sport, label, 2, 'fr') : label)
};
