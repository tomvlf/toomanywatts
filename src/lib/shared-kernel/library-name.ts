// SPDX-License-Identifier: Apache-2.0
/**
 * @file A library workout's name in the active language. The library names its workouts in
 * English from a few fixed words ("Endurance steady + 3 × 30 s"); only what is shown changes.
 */

import { getLocale, type Locale } from './locale';

/** Words to find in a library name and what they become, in this order. */
type NameWords = readonly (readonly [RegExp, string])[];

/** The library's words in the languages that have other ones. */
const NAME_WORDS: Partial<Record<Locale, NameWords>> = {
	fr: [
		[/^Ramp test$/, 'Test par paliers'],
		[/^(.+) test$/, 'Test de $1'],
		[/^Endurance steady/, 'Endurance régulière'],
		[/^Recovery steady/, 'Récupération régulière'],
		[/^Steady/, 'Régulier'],
		[/^Endurance rolling/, 'Endurance vallonnée'],
		[/^Recovery rolling/, 'Récupération vallonnée'],
		[/^(.+) (over-unders|mixed|ladder|pyramid)/, '$1, $2'],
		[/^Anaerobic/, 'Anaérobie'],
		[/^Threshold/, 'Seuil'],
		[/\bmixed/i, 'mixte'],
		[/\bladder/i, 'échelle'],
		[/\bpyramid/i, 'pyramide']
	],
	nl: [
		[/^Ramp test$/, 'Ramptest'],
		[/^(.+) test$/, 'Test van $1'],
		[/^Endurance steady/, 'Gelijkmatige duur'],
		[/^Recovery steady/, 'Gelijkmatig herstel'],
		[/^Steady/, 'Gelijkmatig'],
		[/^Endurance rolling/, 'Golvende duur'],
		[/^Recovery rolling/, 'Golvend herstel'],
		[/^(.+) (over-unders|mixed|ladder|pyramid)/, '$1, $2'],
		[/^Anaerobic/, 'Anaeroob'],
		[/^Endurance/, 'Duur'],
		[/^Threshold/, 'Drempel'],
		[/\bmixed/i, 'gemengd'],
		[/\bladder/i, 'ladder'],
		[/\bpyramid/i, 'piramide'],
		[/\befforts/, 'inspanningen']
	]
};

/** The workouts every installation starts with, by their id. */
const STARTERS: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
	cadence: { en: 'Cadence ladder', fr: 'Échelle de cadence', nl: 'Cadansladder' },
	endurance: { en: 'Steady endurance', fr: 'Endurance régulière', nl: 'Gelijkmatige duur' },
	tempo: { en: 'Tempo repeats', fr: 'Répétitions tempo', nl: 'Tempoherhalingen' }
};

/** The name to show for a workout; one the athlete made keeps the name they gave it. */
export function libraryName(id: string, name: string, locale: Locale = getLocale()): string {
	const starter = Object.hasOwn(STARTERS, id) ? STARTERS[id]! : null;
	if (starter?.en === name) return starter[locale];
	const words = NAME_WORDS[locale];
	if (!words || !id.startsWith('library:')) return name;
	const said = words.reduce((text, [pattern, word]) => text.replace(pattern, word), name);
	return said.charAt(0).toUpperCase() + said.slice(1);
}
