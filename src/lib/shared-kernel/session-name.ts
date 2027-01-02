// SPDX-License-Identifier: Apache-2.0
/**
 * @file The name of a session by its effort: "Hard ride", "Sortie difficile", "Zware rit". The
 * adjective agrees with the noun and stands where the language puts it, so nobody glues an effort
 * word to a sport word.
 */

import type { Effort } from './effort';
import { getLocale, type Locale } from './locale';
import { hasNoun, sportNoun, type SportId } from './sports';

/** What makes a session what it is: its effort, or that it is the long one. */
export type SessionWord = Effort | 'long';

/** The adjectives; every French noun here is feminine and every Dutch one takes "de". */
const ADJECTIVES: Record<Locale, Record<SessionWord, string>> = {
	en: { easy: 'easy', medium: 'medium', hard: 'hard', 'all-out': 'all out', long: 'long' },
	fr: {
		easy: 'facile',
		medium: 'moyenne',
		hard: 'difficile',
		'all-out': 'à fond',
		long: 'longue'
	},
	nl: {
		easy: 'makkelijke',
		medium: 'gemiddelde',
		hard: 'zware',
		'all-out': 'maximale',
		long: 'lange'
	}
};

/** The text with a capital first letter. */
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The session inside a sentence: "hard ride". `label` names a sport without a word of its own. */
export function sessionWords(
	kind: SessionWord,
	sport: SportId,
	label: string,
	locale: Locale = getLocale()
): string {
	const noun = hasNoun(sport) ? sportNoun(sport, label, 1, locale) : label.toLowerCase();
	const adjective = ADJECTIVES[locale][kind];
	return locale === 'fr' ? `${noun} ${adjective}` : `${adjective} ${noun}`;
}

/** The session on its own, as a title: "Hard ride". */
export const sessionTitle = (
	kind: SessionWord,
	sport: SportId,
	label: string,
	locale: Locale = getLocale()
): string => capital(sessionWords(kind, sport, label, locale));
