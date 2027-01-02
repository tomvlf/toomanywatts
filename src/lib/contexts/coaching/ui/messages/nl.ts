// SPDX-License-Identifier: Apache-2.0
/**
 * @file The coaching context's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import { hasNoun, sportNoun } from '$lib/shared-kernel/sports';
import type { Messages } from './en';

const p = pluralForms('nl');

/** The noun a sport goes by inside a sentence; all of them take "de" here. */
const nounOf = (sport: string): string =>
	hasNoun(sport) ? sportNoun(sport, sport, 1, 'nl') : 'training';
/** The word a session's kind goes by, inflected before those nouns. */
const kindOf = (kind: string): string =>
	kind === 'long' ? 'lange' : kind === 'hard' ? 'zware' : 'makkelijke';
/** Capitalizes the first letter of a phrase. */
const cap = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** The kind words of the week bars, by their code. */
const BAR_KIND: Readonly<Record<string, string>> = {
	easy: 'makkelijk',
	long: 'lang',
	hard: 'zwaar',
	other: 'activiteit'
};
/** The words for the coach rule a change goes past, by its id. */
const RULE_WORDS: Readonly<Record<string, string>> = {
	'hard-spacing': 'Twee zware dagen op rij',
	'taper-integrity': 'Zwaar werk dicht bij het doel',
	'recovery-week': 'Dit is een herstelweek',
	'session-spike-cap': 'Langer dan je gewend bent',
	'ramp-rate': 'Een grote week'
};

export const nl: Messages = {
	loading: 'Laden…',
	today: 'Vandaag',
	today_narrow: (weekday) => weekday,
	tomorrow: 'Morgen',
	yesterday: 'Gisteren',
	rest: 'Rust',
	rest_low: 'rust',
	goal: 'Doel',
	coach: 'Coach',
	workout: 'Training',
	workout_low: 'training',
	back: 'Terug',
	start: 'Starten',
	at_pool: 'In het zwembad',
	add: 'Toevoegen',
	done: 'Klaar',
	next: 'Volgende',
	options: 'Opties',
	week: 'Week',
	weeks: 'Weken',
	load: 'Belasting',
	load_low: 'belasting',
	changes: 'Wijzigingen',
	month: 'Maand',
	calendar: 'Kalender',
	week_n: (n) => `Week ${n}`,
	your_week: 'Jouw week',
	your_season: 'Jouw seizoen',
	your_plan: 'Jouw plan',
	this_week: 'Deze week',
	next_week: 'Volgende week',
	last_week: 'Vorige week',
	week_of: (date) => `Week van ${date}`,
	previous_month: 'Vorige maand',
	next_month: 'Volgende maand',
	of_hours: (done, planned) => `${done} van ${planned}`,
	a_week: (hours) => `${hours} per week`,
	days_count: (n) => p(n, { one: '1 dag', other: `${n} dagen` }),
	days_to_go: (n) => p(n, { one: 'nog 1 dag', other: `nog ${n} dagen` }),
	days_ago: (n) => p(n, { one: '1 dag geleden', other: `${n} dagen geleden` }),
	weekday_letters: ['M', 'D', 'W', 'D', 'V', 'Z', 'Z'],

	noun: (sport) => nounOf(sport),
	kind_sport: (kind, sport) => cap(`${kindOf(kind)} ${nounOf(sport)}`),
	kind_sport_low: (kind, sport) => `${kindOf(kind)} ${nounOf(sport)}`,
	kind_long: 'Lang',
	kind_easy_low: 'makkelijk',
	kind_hard_low: 'zwaar',
	kind_long_low: 'lang',

	phase_base: 'basis',
	phase_build: 'opbouw',
	phase_peak: 'piek',
	phase_recovery: 'herstel',
	phase_taper: 'afbouw',
	phase_base_why: 'Basis: vooral makkelijk duurwerk om de aerobe motor op te bouwen.',
	phase_build_why: 'Opbouw: Sweet spot en drempelwerk komen bij de duurritten.',
	phase_peak_why: 'Piek: het meest specifieke, zwaarste werk voor de afbouw.',
	phase_recovery_why:
		'Herstel: elke vierde week zakt naar 70% van de vorige weken om de training te verwerken.',
	phase_taper_why:
		'Afbouw: het volume daalt naar 55% van de laatste normale week, zodat je fris aan de start komt.',

	poster_route_name: 'Jouw route',
	poster_route_size: 'GPX',
	poster_fondo_name: 'Gran fondo',
	poster_fondo_size: '120 km',
	poster_century_name: 'Tocht van 100 km',
	poster_century_size: 'Eén dag',
	poster_holiday_name: 'Ritten op vakantie',
	poster_holiday_size: '60 km per dag',
	poster_mountain_name: 'Bergkoers in etappes',
	poster_mountain_size: '5 dagen',
	poster_half_name: 'Halve marathon',
	poster_half_size: '21 km',
	poster_marathon_name: 'Marathon',
	poster_marathon_size: '42 km',
	poster_trail_name: 'Trail in etappes',
	poster_trail_size: '5 dagen',
	poster_fitness_name: 'Fit worden',
	poster_fitness_size: 'Geen evenement',
	goal_swim_1500_name: '1.500\u00a0m zwemmen',
	goal_swim_1500_size: 'In het zwembad',
	goal_open_water_3_name: '3 km zwemmen',
	goal_open_water_3_size: 'Open water',
	goal_open_water_5_name: '5 km zwemmen',
	goal_open_water_5_size: 'Open water',
	goal_row_2000_name: '2.000\u00a0m roeien',
	goal_row_2000_size: 'Wedstrijd',
	goal_head_race_name: 'Head-race',
	goal_head_race_size: '6 km op de rivier',
	goal_row_half_name: 'Halve marathon roeien',
	goal_row_half_size: '21 km',

	day_aria: (date, isToday, said) => `${date}${isToday ? ', vandaag' : ''}: ${said}`,
	said_goal_day: 'doeldag',
	said_done: (time) => `gedaan, ${time}`,
	said_rest: 'rust',
	said_no_activity: 'geen activiteit',
	said_name_done: (name, time) => `${name}, gedaan, ${time}`,
	said_name_missed: (name, time) => `${name}, gemist, ${time}`,
	said_name_held: (name, time) => `${name}, uitgesteld, ${time}`,
	said_name_open: (name) => `${name}, niets geregistreerd`,
	said_name_time: (name, time) => `${name}, ${time}`,

	see_ride: 'Bekijk de rit',
	open_workout: 'Open de training',
	new_goal: 'Nieuw doel',
	week_under_bike: 'De week onder de fiets',
	week_with_hours: (n, hours) => `Week ${n}, ${hours}`,

	road_aria: 'Jouw seizoen als een weg. Pijl omhoog kijkt vooruit, pijl omlaag kijkt terug.',
	stop_aria: (n, isCurrent, phase, done, planned) =>
		`Week ${n}${isCurrent ? ', deze week' : ''}, ${phase}, ${done} van ${planned}`,
	back_to_today: 'Terug naar vandaag',

	week_before: 'Vorige week',
	week_after: 'Volgende week',
	not_planned: (hours) => `niet gepland, ${hours}`,
	effort_label: (title) => `Inspanning: ${title}`,
	time: 'Tijd',
	effort: 'Inspanning',
	biggest_week: 'Grootste week',
	goal_asks: 'Wat het doel vraagt',
	longest_label: (what) => `Langste ${what}`,
	how_doing: 'Hoe het gaat',
	how_feel: 'Hoe voel je je?',
	why_this_day: 'Waarom deze dag',
	season_climb_aria: 'Jouw seizoen als een klim',

	bar_said: (day, kind, hours, done) =>
		`${day} ${BAR_KIND[kind] ?? kind} ${hours}${done ? ', gedaan' : ''}`,
	said_free: (day) => `${day} vrij`,
	said_goal: (day) => `${day} doel`,
	bars_aria: (label, said) => `${label}: ${said || 'niets gepland'}`,

	goal_hours: (hours) => `Doel ${hours}`,
	season_climb_label: (weeks, biggest, week) =>
		`Klim: ${p(weeks, { one: '1 week', other: `${weeks} weken` })}, grootste week ${biggest}, week ${week}`,
	season_climb_empty: 'Klim, nog niet gepland',

	fitness: 'Fitheid',
	fatigue: 'Vermoeidheid',
	form: 'Vorm',

	nothing_recorded: 'Niets geregistreerd',
	import_sport: (noun) => `Importeer de ${noun}`,
	i_missed_it: 'Ik heb hem gemist',

	report_not_checked: 'Rapport van de weg: nog niet gecontroleerd',
	report_heading: (clear, unavailable, fired) =>
		`Rapport van de weg: ${[
			`${clear} in orde`,
			unavailable ? `${unavailable} niet te controleren` : null,
			fired ? `${fired} heeft een limiet bereikt` : null
		]
			.filter(Boolean)
			.join(', ')}`,
	state_clear: 'in orde',
	state_unavailable: 'niet te controleren',
	state_fired: 'limiet bereikt',
	state_info: 'ter informatie',
	not_medical_line: (when) => `${when} · geen medisch advies`,

	hr_vs_usual: (sport) => `${sport} — hartslag vs gebruikelijk`,
	last3_above: 'Laatste 3 minstens 5 bpm hoger',
	decoupling: (sport) => `${sport} — decoupling`,
	under5: 'onder 5%',
	over5: '5% of meer',
	new_estimate: (text) => `Nieuwe schatting: ${text}`,

	plan_adapted: 'Plan aangepast.',
	no_changes: 'Geen planwijzigingen.',
	plan_updated: 'Plan bijgewerkt.',
	review_load: 'Belasting controleren',
	reviewing: 'Controleren…',
	review: 'Controleren',
	missed_sessions: 'Gemiste trainingen',
	past_sessions: 'Eerdere trainingen',
	confirm_missed_aria: (sport, date) => `Bevestig dat de training (${sport}) op ${date} is gemist`,
	i_missed_these: 'Ik heb deze gemist',
	updating: 'Bijwerken…',
	adapt_plan: 'Plan aanpassen',

	most_time_per_day: 'Meeste tijd per dag',
	minutes_less: (day) => `${day}, 15 minuten minder`,
	most_minutes: (day) => `${day}, maximale minuten`,
	minutes_more: (day) => `${day}, 15 minuten meer`,
	day_sport: (day) => `Sport op ${day}`,

	guardrail_warnings: 'Guardrail-waarschuwingen',
	checking: 'Controleren…',
	recheck_warnings: 'Waarschuwingen opnieuw controleren',
	check_failed: (error) =>
		`De guardrails konden niet worden gecontroleerd. Je plan is ongewijzigd. ${error}`,
	no_warnings: 'Geen waarschuwingen',
	show_warnings: (n) => p(n, { one: 'Toon 1 waarschuwing', other: `Toon ${n} waarschuwingen` }),
	hide_warnings: 'Verberg waarschuwingen',
	warning: 'Waarschuwing',
	data_unavailable: 'Gegevens niet beschikbaar',

	longest_day: 'Langste dag',
	none: 'Geen',

	aim: 'Doel',
	finish: 'Finishen',
	go_for_time: 'Ga voor een tijd',
	goal_name: 'Naam van het doel',
	start_date: 'Startdatum',
	goal_date: 'Doeldatum',
	importance: 'Belang',
	priority_a: 'Grootste doel',
	priority_b: 'Belangrijk',
	priority_c: 'Alleen trainen',
	taper_days: (n) => `Afbouw van ${n} dagen`,
	season_shape: 'Vorm van het seizoen',
	shape_linear: 'Lineair',
	shape_block: 'Blok',
	shape_reverse: 'Omgekeerd lineair',
	shape_polarized: 'Gepolariseerd',
	shape_pyramidal: 'Piramidaal',
	focus_base: 'basis',
	focus_aerobic: 'aeroob',
	focus_threshold: 'drempel',
	focus_vo2max: 'VO2max',
	focus_race: 'wedstrijdspecifiek',
	shape_stage: (percent, focus) => `${percent}% ${focus}`,

	reset_coaching_plan: 'Coachplan resetten',
	reset_warning:
		'Verwijdert elk opgeslagen coachplan en de geschiedenis daarvan van dit apparaat. Activiteiten, drempels en instellingen blijven behouden. Als dit plan met Intervals.icu is gesynchroniseerd, worden de agenda-afspraken daar direct verwijderd — offline of midden in een rit, bij de volgende synchronisatie.',
	type_to_confirm: (token) => `Typ ${token} om te bevestigen`,
	resetting: 'Resetten…',
	reset_plan: 'Plan resetten',

	estimate_ftp: 'FTP schatten',
	test: 'Test',
	choose: 'Kiezen',
	test_8min: '8 minutentest',
	test_20min: '20 minutentest',
	estimate: 'Schatten',
	ftp_result: (watts, percent, best) => `FTP ${watts} W · ${percent}% van ${best} W`,

	season_details: 'Seizoensdetails',
	season_summary: 'Seizoensoverzicht',
	total: 'Totaal',
	hard_sessions: 'Zware trainingen',
	most_per_week: 'Meeste per week',
	recent_noun: (noun) => `Recente ${noun}`,
	confidence: 'Betrouwbaarheid',
	confidence_low: 'laag',
	confidence_medium: 'gemiddeld',
	longest_session: 'Langste training',
	hard_minutes_week: 'Zware minuten per week',
	goal_now_plan_aria: 'Doel, nu en plan',
	last_8_weeks: 'Afgelopen 8 weken',
	this_plan: 'Dit plan',
	phase: 'Fase',
	target_min: 'Doel (min)',
	scheduled_min: 'Gepland (min)',
	hard_min: 'Zwaar (min)',
	sessions: 'Trainingen',
	empty_days: (n) => ` (${n} leeg)`,

	changes_after_today: (n) =>
		p(n, { one: '1 wijziging na vandaag', other: `${n} wijzigingen na vandaag` }),
	audit_plan_created: 'Plan aangemaakt',
	audit_today_decision: 'Beslissing van vandaag',
	audit_session_reviewed: 'Training gecontroleerd',
	audit_goal_warnings: 'Guardrail-waarschuwingen (geen planwijziging)',
	audit_ai_revised: (model) => `Plan herzien door AI (${model})`,
	audit_history_updated: 'Trainingsgeschiedenis bijgewerkt',
	audit_recalculated: 'Plan herberekend',
	audit_reviewed: 'Plan gecontroleerd',
	audit_adapted: 'Plan aangepast',
	audit_imported: 'Plan geïmporteerd',
	replanned: 'Opnieuw gepland',
	week_aria: (start, end) => `Week ${start} tot ${end}`,
	load_method: (method) => (method === 'none' ? 'Trainingstress' : (method ?? 'TSS')),
	status_planned: 'gepland',
	status_completed: 'voltooid',
	status_missed: 'gemist',
	status_withheld: 'achtergehouden',
	history: 'Geschiedenis',
	planned_vs_recorded: 'Gepland vs geregistreerd',
	measure: 'Maat',
	planned: 'Gepland',
	recorded: 'Geregistreerd',
	duration: 'Duur',
	training_stress: 'Trainingstress',

	pick_route: 'Kies een route.',
	pick_date: 'Kies een datum.',
	date_after_start: 'De doeldatum moet na de startdatum liggen.',
	pick_training_day: 'Kies een trainingsdag.',
	minutes_range: (day) => `${day}: voer 1 tot 1440 hele minuten in.`,
	planning: 'Plannen…',
	no_workout_fits: 'Geen training past op deze dagen.',
	days_stay_empty: (n, noun) =>
		p(n, {
			one: `1 dag blijft leeg: geen ${noun} past.`,
			other: `${n} dagen blijven leeg: geen ${noun} past.`
		}),
	biggest_week_reach: (reach) => `Grootste week ${reach}.`,
	longest_session_reach: (noun, reach) => `Langste ${noun} ${reach}.`,
	ask_weight_ftp: 'Wat weeg je, en wat is je FTP?',
	ask_ftp: 'Wat is je FTP?',
	ask_weight: 'Wat weeg je?',
	cannot_save: (cause) => `Dit kan niet worden opgeslagen: ${cause}`,
	cannot_estimate: (cause) => `Deze route kan niet worden geschat: ${cause}`,
	save_failed: (cause) =>
		`Het opslaan van het plan is niet afgerond. Vernieuw de pagina voordat je het opnieuw probeert. ${cause}`,
	back_to_date: 'Terug naar de datum',
	back_to_goals: 'Terug naar de doelen',
	change_date_aria: (date) => `Datum wijzigen, ${date}`,
	road_facts: (km, metres) => `${km} km, ${metres} hoogtemeters`,
	about_hours: (hours) => `ongeveer ${hours}`,
	where_headed: 'Waar ga je heen?',
	when_is_it: 'Wanneer is het?',
	until_when: 'Tot wanneer?',
	which_days: 'Op welke dagen kun je trainen?',
	saving: 'Opslaan…',
	change_plan: 'Plan wijzigen',
	create_plan: 'Plan maken',
	your_routes: 'Jouw routes',
	estimating: 'Schatten…',
	weight_kg: 'Gewicht, kg',
	ftp_w: 'FTP, W',

	training_days: 'Trainingsdagen',
	day_kind_aria: (day, kind, hours) => `${day}, ${kind}, ${hours}`,
	off: 'Uit',
	picker_easy: 'Licht',
	picker_hard: 'Zwaar',
	picker_long: 'Lang',
	picker_off: 'Uit',

	add_to_today: 'Aan vandaag toevoegen',
	add_to_day: (day) => `Aan ${day} toevoegen`,
	best: 'Beste',

	planned_hours: (hours) => `Gepland ${hours}`,
	held_back: 'Teruggehouden door je coach',
	not_recorded: 'Niet geregistreerd',
	not_done: 'Niet gedaan',
	skipped: 'Overgeslagen',
	act_move: 'Verplaatsen',
	act_skip: 'Overslaan',
	act_remove: 'Verwijderen',
	act_restore: 'Terugzetten',
	act_unlink: 'Ontkoppelen',
	act_aria: (act, name) => `${act} ${name}`,
	moved_from: (day) => `Verplaatst van ${day}`,
	planned_in_intervals: 'Gepland in Intervals.icu',
	simulated: 'Gesimuleerd',
	nothing_planned: 'Niets gepland',
	make_plan: 'Maak een plan',

	nothing_here: 'Hier is nog niets',
	import_rides: 'Ritten importeren',
	connect_intervals: 'Koppel Intervals.icu',
	try_again: 'Opnieuw proberen',
	undo: 'Ongedaan maken',

	new_plan: 'Nieuw plan',
	change_goal_days: 'Doel of dagen wijzigen',
	all_weeks: (n) => `Alle ${n} weken`,
	checks: 'Controles',
	heart_rate: 'Hartslag',
	recording_coverage: 'Opnamedekking',

	error_recorder: (error) => `De recorder kon niet worden geopend. Probeer het opnieuw. ${error}`,
	error_reload_after_save:
		'Je invoer is opgeslagen, maar Coach kon niet opnieuw laden. Vernieuw om het resultaat te zien.',
	error_saved_refresh: (cause) => `Je plan is opgeslagen. Vernieuw om het te zien. ${cause}`,
	error_create_plan: (error) => `Er kon geen plan worden gemaakt. ${error}`,
	plans_removed: (n) =>
		p(n, {
			one: '1 coachplan en de opgeslagen geschiedenis zijn verwijderd. Activiteiten, drempels en instellingen zijn behouden.',
			other: `${n} coachplannen en de opgeslagen geschiedenis zijn verwijderd. Activiteiten, drempels en instellingen zijn behouden.`
		}),
	error_reset: (error) => `Het coachplan kon niet worden gereset. ${error}`,
	error_review: (error) =>
		`De plancontrole kon niet worden afgerond. ${error} Vernieuw en probeer het opnieuw.`,
	error_review_reload: (error) =>
		`De controle is opgeslagen, maar Coach kon niet opnieuw laden. Vernieuw om het resultaat te zien. ${error}`,
	error_review_gone:
		'De controle is opgeslagen, maar het plan is niet meer beschikbaar. Vernieuw de pagina.',
	error_adaptation: (error) =>
		`De aanpassing kon niet worden afgerond. Vernieuw de pagina en probeer het opnieuw. ${error}`,
	error_coach_offer: (error) =>
		`Het aanbod van de coach voor vandaag kon niet worden gelezen. ${error}`,
	error_calendar: (error) => `Je kalender kon niet worden gelezen. ${error}`,
	error_save_change: (cause) => `De wijziging kon niet worden opgeslagen. ${cause}`,
	error_read_days: (cause) => `De dagen konden niet worden gelezen. ${cause}`,
	error_read_workouts: (cause) => `De trainingen konden niet worden gelezen. ${cause}`,
	error_unlink: (cause) => `De training kon niet worden ontkoppeld. ${cause}`,

	swapped_with: (name) => `Geruild met ${name}`,
	moved_to: (day, warning) => `Verplaatst naar ${day}${warning ? `. ${warning}` : ''}`,
	name_skipped: (name) => `${name} overgeslagen`,
	name_back: (name) => `${name} is terug`,
	name_removed: (name) => `${name} verwijderd`,
	name_added: (name) => `${name} toegevoegd`,
	move_title: (name) => `Verplaats ${name}`,
	undone: 'Ongedaan gemaakt',

	/** The coach rules a change goes past, in a few words. */
	rule_words: (rule) => RULE_WORDS[rule] ?? 'Meer dan je coach had gepland',

	sport_noun: (sport, label) => (hasNoun(sport) ? sportNoun(sport, label, 2, 'nl') : label)
};
