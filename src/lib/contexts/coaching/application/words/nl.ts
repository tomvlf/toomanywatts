// SPDX-License-Identifier: Apache-2.0
/**
 * @file The sentences the coach's read models build, in Dutch. Every noun of a sport takes "de"
 * here, so it is always "deze" and "zware".
 */

import { capital } from '$lib/shared-kernel/session-name';
import { hasNoun, sportNoun } from '$lib/shared-kernel/sports';
import type { CoachWords } from './en';

/** The noun of a sport, by its id; a sport without one is a "training". */
const noun = (sport: string, count = 1): string =>
	hasNoun(sport) ? sportNoun(sport, sport, count, 'nl') : count > 1 ? 'trainingen' : 'training';

export const nl: CoachWords = {
	tomorrow: 'morgen',
	starts_in: (days) => (days === 1 ? 'Begint morgen' : `Begint over ${days} dagen`),
	first_up: (session) => `Eerst: ${session}`,
	next_up: (session) => `Hierna: ${session}`,
	planned_was: (session) => `Gepland: ${session}`,
	goal_day: 'Doeldag',
	season_done: 'Seizoen klaar',
	goal_was: (date) => `Het doel was ${date}`,
	rest_day: 'Rustdag',
	not_today: 'Vandaag niet',
	sport_done: (sport) => capital(`${noun(sport)} gedaan`),

	check_lines: {
		'guardrail-soreness': (value) =>
			value === null
				? 'Je meldde veel spierpijn: hou het vandaag rustig.'
				: `Spierpijn ${value} van 7: hou het vandaag rustig.`,
		'guardrail-hooper-load': (value) =>
			value === null
				? 'Je welzijnsscore is hoog: hou het vandaag rustig.'
				: `Welzijnsscore ${value} van 28: hou het vandaag rustig.`,
		'guardrail-hrv-below-baseline': () => 'HRV is lager dan gewoonlijk: hou het vandaag rustig.',
		'guardrail-yesterday-hard': () => 'Gisteren was zwaarder dan gepland: hou het vandaag rustig.',
		'guardrail-today-hard': () =>
			'Je recente training was zwaarder dan gepland: hou de volgende zware dag rustig.',
		'guardrail-high-zone-time': () =>
			'Veel zware minuten in 48 u: hou de volgende zware dag rustig.',
		'guardrail-high-session-rpe': () =>
			'Een recente training voelde heel zwaar: hou de volgende zware dag rustig.',
		'guardrail-weekly-load-spike': () => 'Vorige week ging ver over het plan.',
		'guardrail-polarization-breach': () => 'Weinig makkelijke minuten in de laatste 7 dagen.',
		'guardrail-training-monotony': () => 'Je dagen lijken te veel op elkaar.'
	},
	held_reasons: {
		'guardrail-soreness': 'Je meldde veel spierpijn.',
		'guardrail-hooper-load': 'Je welzijnsscore is hoog.',
		'guardrail-hrv-below-baseline': 'Je HRV is lager dan gewoonlijk.',
		'guardrail-yesterday-hard': 'Gisteren was zwaarder dan gepland.',
		'guardrail-today-hard': 'Je recente training was zwaarder dan gepland.',
		'guardrail-high-zone-time': 'Je had veel zware minuten in 48 u.',
		'guardrail-high-session-rpe': 'Een recente training voelde heel zwaar.'
	},

	skipped: (sport) => `Je hebt deze ${noun(sport)} overgeslagen.`,
	marked_missed: (sport) => `Je hebt deze ${noun(sport)} als gemist gemarkeerd.`,
	counted_missed: 'Telt als gemist.',
	check_held: (sport) => `Een controle hield deze ${noun(sport)} tegen.`,
	none_for_days: (sport, days) =>
		`Al ${days} dagen geen ${noun(sport)} geregistreerd, dus vandaag geen zware ${noun(sport)}.`,
	none_yet: (sport) =>
		`Nog geen ${noun(sport, 2)} geregistreerd, dus vandaag geen zware ${noun(sport)}.`,
	too_few: (sport) => `Te weinig recente ${noun(sport, 2)} voor een zware ${noun(sport)} vandaag.`,
	checks_failed: 'De controles van vandaag zijn niet gelukt.',
	hard_unconfirmed: (sport) =>
		`Weinig recente training geregistreerd: doe deze ${noun(sport)} voorzichtig.`,
	days_unknown:
		'Dit plan kwam zonder je trainingsdagen. Kies ze onder Doel of dagen wijzigen, zodat het je training kan volgen.',
	all_clear: 'Niets staat vandaag in de weg.',

	why_hard: (week, hard, sport) =>
		hard === 1
			? `Week ${week} heeft één zware ${noun(sport)}, en dit is hem.`
			: `Week ${week} heeft ${hard} zware ${noun(sport, 2)}.`,
	why_long: (week, sport) => `Week ${week} heeft één lange ${noun(sport)}, en dit is hem.`,
	last_hard: (sport, days) =>
		`Je laatste zware ${noun(sport)} was ${days} ${days === 1 ? 'dag' : 'dagen'} geleden.`,
	within_longest: (planned, sport, longest) =>
		`${planned} is niet langer dan je langste ${noun(sport)} van de laatste 30 dagen, ${longest}.`,
	planned_done: (planned, done) => `Gepland ${planned}, gedaan ${done}.`,
	rest_of_week: 'De rest van de week blijft zoals gepland.',
	none_on_day: (sport, weekday) => `Geen ${noun(sport)} gepland op ${weekday}.`,
	yesterday_hard: (sport) => `Gisteren was je zware ${noun(sport)}.`,
	day_is_long: (weekday, sport) => capital(`${weekday} is je lange ${noun(sport)}.`),
	not_in_time: 'Hij is niet op tijd geregistreerd.',
	none_since: (sport, date) => `Geen ${noun(sport)} geregistreerd sinds ${date}.`,
	no_hard_ones: (sport) => `Zonder genoeg recente ${noun(sport, 2)} geeft de coach geen zware.`,
	plan_unchanged: 'De rest van je plan is niet veranderd.',

	states: {
		done: 'gedaan',
		planned: 'gepland',
		held: 'tegengehouden',
		open: 'niet geregistreerd',
		missed: 'niet gedaan',
		skipped: 'overgeslagen',
		elsewhere: 'gepland in Intervals.icu'
	},
	simulated: 'gesimuleerd',
	rest: 'rust',
	nothing_recorded: 'niets geregistreerd',
	nothing_planned: 'niets gepland',
	plus_unknown: (count) => ` + ${count} onbekend`,
	done_of: (done, planned) => `${done} van ${planned}`,

	swap_with: (session) => `Wisselen met ${session}`,
	free: 'Vrij',
	rules: {
		'hard-spacing': 'Twee zware dagen op rij',
		'taper-integrity': 'Zwaar werk dicht bij het doel',
		'recovery-week': 'Dit is een herstelweek',
		'session-spike-cap': 'Langer dan je gewend bent',
		'ramp-rate': 'Een grote week'
	},
	more_than_planned: 'Meer dan je coach had gepland',

	change_none: (session, on) => `Geen ${session} op ${on}`,
	change_moved: (session, on) => `${session}${on ? ` op ${on}` : ''}`,
	change_other: (session, time, on) => `Een andere ${session} van ${time} op ${on}`,
	change_instead: (session, time, old, on) =>
		`${session} van ${time} in plaats van ${old} op ${on}`,

	threshold_pace: (pace) => `drempeltempo ${pace}`,
	threshold_hr: (bpm) => `drempelhartslag ${bpm} bpm`,

	checks: {
		yesterday: 'Belasting van gisteren',
		today: 'Belasting van vandaag',
		'high-zone': 'Tijd in hoge zones, 48 u',
		polarization: 'Polarisatie, 7 dagen',
		spike: 'Piek in weekbelasting',
		monotony: 'Eentonigheid, 14 dagen',
		soreness: 'Spierpijn',
		hooper: 'Welzijnsscore',
		hrv: 'HRV, 7 dagen',
		'session-rpe': 'Zwaarte van trainingen, 3 dagen',
		strain: 'Trainingsdruk, 14 dagen'
	}
};
