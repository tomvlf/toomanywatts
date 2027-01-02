// SPDX-License-Identifier: Apache-2.0
/**
 * @file The sentences the coach's read models build, in French. Every noun of a sport is feminine
 * here, so the adjectives around it are too.
 */

import { capital } from '$lib/shared-kernel/session-name';
import { hasNoun, sportNoun } from '$lib/shared-kernel/sports';
import type { CoachWords } from './en';

/** The noun of a sport, by its id; a sport without one is a "séance". */
const noun = (sport: string, count = 1): string =>
	hasNoun(sport) ? sportNoun(sport, sport, count, 'fr') : count > 1 ? 'séances' : 'séance';

export const fr: CoachWords = {
	tomorrow: 'demain',
	starts_in: (days) => (days === 1 ? 'Début demain' : `Début dans ${days} jours`),
	first_up: (session) => `D’abord : ${session}`,
	next_up: (session) => `Ensuite : ${session}`,
	planned_was: (session) => `Prévu : ${session}`,
	goal_day: 'Jour de l’objectif',
	season_done: 'Saison terminée',
	goal_was: (date) => `L’objectif était le ${date}`,
	rest_day: 'Jour de repos',
	not_today: 'Pas aujourd’hui',
	sport_done: (sport) => capital(`${noun(sport)} terminée`),

	check_lines: {
		'guardrail-soreness': (value) =>
			value === null
				? 'Fortes courbatures signalées : restez facile aujourd’hui.'
				: `Courbatures ${value} sur 7 : restez facile aujourd’hui.`,
		'guardrail-hooper-load': (value) =>
			value === null
				? 'Votre score de bien-être est élevé : restez facile aujourd’hui.'
				: `Score de bien-être ${value} sur 28 : restez facile aujourd’hui.`,
		'guardrail-hrv-below-baseline': () =>
			'VFC sous votre niveau habituel : restez facile aujourd’hui.',
		'guardrail-yesterday-hard': () => 'Hier était plus dur que prévu : restez facile aujourd’hui.',
		'guardrail-today-hard': () =>
			'L’entraînement récent était plus dur que prévu : gardez le prochain jour difficile facile.',
		'guardrail-high-zone-time': () =>
			'Beaucoup de minutes dures en 48 h : gardez le prochain jour difficile facile.',
		'guardrail-high-session-rpe': () =>
			'Une séance récente a semblé très dure : gardez le prochain jour difficile facile.',
		'guardrail-weekly-load-spike': () => 'La semaine dernière a nettement dépassé le plan.',
		'guardrail-polarization-breach': () => 'Peu de minutes faciles ces 7 derniers jours.',
		'guardrail-training-monotony': () => 'Vos journées se ressemblent trop.'
	},
	held_reasons: {
		'guardrail-soreness': 'Vous avez signalé de fortes courbatures.',
		'guardrail-hooper-load': 'Votre score de bien-être est élevé.',
		'guardrail-hrv-below-baseline': 'Votre VFC est sous votre niveau habituel.',
		'guardrail-yesterday-hard': 'Hier était plus dur que prévu.',
		'guardrail-today-hard': 'L’entraînement récent était plus dur que prévu.',
		'guardrail-high-zone-time': 'Beaucoup de minutes dures en 48 h.',
		'guardrail-high-session-rpe': 'Une séance récente a semblé très dure.'
	},

	skipped: (sport) => `Vous avez sauté cette ${noun(sport)}.`,
	marked_missed: (sport) => `Vous avez marqué cette ${noun(sport)} comme manquée.`,
	counted_missed: 'Comptée comme manquée.',
	check_held: (sport) => `Un contrôle a retenu cette ${noun(sport)}.`,
	none_for_days: (sport, days) =>
		`Aucune ${noun(sport)} enregistrée depuis ${days} jours, donc rien de difficile aujourd’hui.`,
	none_yet: (sport) =>
		`Aucune ${noun(sport)} enregistrée pour l’instant, donc rien de difficile aujourd’hui.`,
	too_few: (sport) =>
		`Trop peu de ${noun(sport, 2)} récentes pour une séance difficile aujourd’hui.`,
	checks_failed: 'Impossible de lancer les contrôles du jour.',
	hard_unconfirmed: (sport) =>
		`Peu d’entraînement récent enregistré : abordez cette ${noun(sport)} avec prudence.`,
	days_unknown:
		'Ce plan est arrivé sans vos jours d’entraînement. Choisissez-les sous Changer l’objectif ou les jours, pour qu’il suive votre entraînement.',
	all_clear: 'Rien ne s’y oppose aujourd’hui.',

	why_hard: (week, hard, sport) =>
		hard === 1
			? `La semaine ${week} a une seule ${noun(sport)} difficile, et c’est celle-ci.`
			: `La semaine ${week} a ${hard} ${noun(sport, 2)} difficiles.`,
	why_long: (week, sport) =>
		`La semaine ${week} a une seule ${noun(sport)} longue, et c’est celle-ci.`,
	last_hard: (sport, days) =>
		`Votre dernière ${noun(sport)} difficile date d’il y a ${days} ${days === 1 ? 'jour' : 'jours'}.`,
	within_longest: (planned, sport, longest) =>
		`${planned} ne dépasse pas votre plus longue ${noun(sport)} des 30 derniers jours, ${longest}.`,
	planned_done: (planned, done) => `Prévu ${planned}, fait ${done}.`,
	rest_of_week: 'Le reste de la semaine se déroule comme prévu.',
	none_on_day: (sport, weekday) => `Aucune ${noun(sport)} prévue le ${weekday}.`,
	yesterday_hard: (sport) => `Hier, c’était votre ${noun(sport)} difficile.`,
	day_is_long: (weekday, sport) => capital(`${weekday}, c’est votre ${noun(sport)} longue.`),
	not_in_time: 'Elle n’a pas été enregistrée à temps.',
	none_since: (sport, date) => `Aucune ${noun(sport)} enregistrée depuis le ${date}.`,
	no_hard_ones: (sport) =>
		`Sans assez de ${noun(sport, 2)} récentes, le coach n’en donne pas de difficiles.`,
	plan_unchanged: 'Le reste de votre plan n’a pas changé.',

	states: {
		done: 'fait',
		planned: 'prévu',
		held: 'retenu',
		open: 'non enregistré',
		missed: 'non fait',
		skipped: 'sauté',
		elsewhere: 'prévu dans Intervals.icu'
	},
	simulated: 'simulé',
	rest: 'repos',
	nothing_recorded: 'rien d’enregistré',
	nothing_planned: 'rien de prévu',
	plus_unknown: (count) => ` + ${count} ${count === 1 ? 'inconnue' : 'inconnues'}`,
	done_of: (done, planned) => `${done} sur ${planned}`,

	swap_with: (session) => `Échanger avec ${session}`,
	free: 'Libre',
	rules: {
		'hard-spacing': 'Deux jours difficiles de suite',
		'taper-integrity': 'Travail dur proche de l’objectif',
		'recovery-week': 'Ceci est une semaine de récupération',
		'session-spike-cap': 'Plus long que d’habitude',
		'ramp-rate': 'Une grosse semaine'
	},
	more_than_planned: 'Plus que ce que votre coach a prévu',

	change_none: (session, on) => `Pas de ${session} ${on}`,
	change_moved: (session, on) => (on ? `${session} ${on}` : session),
	change_other: (session, time, on) => `Une autre ${session} de ${time} ${on}`,
	change_instead: (session, time, old, on) => `${session} de ${time} au lieu de ${old} ${on}`,

	threshold_pace: (pace) => `allure seuil ${pace}`,
	threshold_hr: (bpm) => `fréquence cardiaque seuil ${bpm} bpm`,

	checks: {
		yesterday: 'Charge d’hier',
		today: 'Charge d’aujourd’hui',
		'high-zone': 'Temps en zones hautes, 48 h',
		polarization: 'Polarisation, 7 jours',
		spike: 'Pic de charge hebdomadaire',
		monotony: 'Monotonie, 14 jours',
		soreness: 'Courbatures',
		hooper: 'Score de bien-être',
		hrv: 'VFC, 7 jours',
		'session-rpe': 'Effort des séances, 3 jours',
		strain: 'Contrainte, 14 jours'
	}
};
