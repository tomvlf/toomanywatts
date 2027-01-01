// SPDX-License-Identifier: Apache-2.0
// The app's one scale of effort: four words, and which kind of training belongs to which word.
// Home, Coach, Calendar, Library and the workout page all read it here.

import { getLocale, type Locale } from './locale';

/** How hard a ride or run is, easiest first. */
export type Effort = 'easy' | 'medium' | 'hard' | 'all-out';

/** What a workout mainly trains. */
export type Emphasis =
	'recovery' | 'endurance' | 'tempo' | 'sweetspot' | 'threshold' | 'vo2' | 'anaerobic' | 'test';

/** What each effort is called on screen, in English; workout files keep these words. */
export const EFFORT_NAMES: Readonly<Record<Effort, string>> = {
	easy: 'Easy',
	medium: 'Medium',
	hard: 'Hard',
	'all-out': 'All out'
};

/** What each kind of training is called on screen, in English; workout files keep these words. */
export const EMPHASIS_NAMES: Readonly<Record<Emphasis, string>> = {
	recovery: 'Recovery',
	endurance: 'Endurance',
	tempo: 'Tempo',
	sweetspot: 'Sweet spot',
	threshold: 'Threshold',
	vo2: 'VO2 max',
	anaerobic: 'Anaerobic',
	test: 'Fitness test'
};

/** The effort words on screen, per locale. */
const EFFORT_WORDS: Record<Locale, Record<Effort, string>> = {
	en: EFFORT_NAMES,
	fr: { easy: 'Facile', medium: 'Moyen', hard: 'Difficile', 'all-out': 'À fond' },
	nl: { easy: 'Makkelijk', medium: 'Gemiddeld', hard: 'Zwaar', 'all-out': 'Maximaal' }
};

/** The kind-of-training words on screen, per locale. */
const EMPHASIS_WORDS: Record<Locale, Record<Emphasis, string>> = {
	en: EMPHASIS_NAMES,
	fr: {
		recovery: 'Récupération',
		endurance: 'Endurance',
		tempo: 'Tempo',
		sweetspot: 'Sweet spot',
		threshold: 'Seuil',
		vo2: 'VO2 max',
		anaerobic: 'Anaérobie',
		test: 'Test physique'
	},
	nl: {
		recovery: 'Herstel',
		endurance: 'Duur',
		tempo: 'Tempo',
		sweetspot: 'Sweet spot',
		threshold: 'Drempel',
		vo2: 'VO2 max',
		anaerobic: 'Anaeroob',
		test: 'Conditietest'
	}
};

/** The effort's name on screen in a locale; the active one when none is given. */
export const effortName = (effort: Effort, locale: Locale = getLocale()): string =>
	EFFORT_WORDS[locale][effort];

/** The kind of training's name on screen in a locale; the active one when none is given. */
export const emphasisName = (emphasis: Emphasis, locale: Locale = getLocale()): string =>
	EMPHASIS_WORDS[locale][emphasis];

/** The kinds of training under each effort. Sweet spot is Hard, as the coach plans it. */
export const EFFORT_KINDS: Readonly<Record<Effort, readonly Emphasis[]>> = {
	easy: ['recovery', 'endurance'],
	medium: ['tempo'],
	hard: ['sweetspot', 'threshold', 'vo2'],
	'all-out': ['anaerobic']
};

/** The effort of a kind of training. A test has none: it measures, it is not chosen by effort. */
export const effortOf = (emphasis: Emphasis): Effort | null =>
	(Object.keys(EFFORT_KINDS) as Effort[]).find((effort) =>
		EFFORT_KINDS[effort].includes(emphasis)
	) ?? null;

/** One step of a workout as the app draws it (ui/effort/EffortShape.svelte). */
export type EffortBlock = Readonly<{
	/** How long the step lasts. */
	seconds: number;
	/** % of threshold at the start and at the end. */
	from: number;
	/** % of threshold at the end; the same as `from` for a steady step. */
	to: number;
	/** Zone of the harder end; null for a step without a target or a known zone. */
	zone: number | null;
	/** Distance of a swim step; absent for a step measured in time. */
	metres?: number;
	/** Whether this is a rest between swim efforts. */
	rest?: boolean;
}>;
