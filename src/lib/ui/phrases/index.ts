// SPDX-License-Identifier: Apache-2.0
/**
 * @file Says an English sentence from below the pages in the language on screen.
 */

import { hasNoun, sportNoun } from '$lib/shared-kernel/sports';
import { getLocale } from '$lib/shared-kernel/locale';
import { PHRASES, type Phrase } from './phrases';

/** The pattern that finds an English sentence, whatever its values are. */
const patternOf = (en: string): RegExp =>
	new RegExp(
		en
			.split(/\{\d\}/)
			.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.join('(.+?)'),
		'g'
	);

/** The patterns, made once and only for somebody who does not read English. */
let patterns: readonly (readonly [RegExp, Phrase])[] | null = null;

/** A value inside a sentence: a sport by its noun, a number with a comma, a French "14 %". */
function valueOf(value: string): string {
	if (hasNoun(value)) return sportNoun(value, value);
	if (getLocale() === 'fr' && /^\d+%$/.test(value)) return value.replace('%', ' %');
	return /^\d+\.\d+$/.test(value) ? value.replace('.', ',') : value;
}

/**
 * The text with every sentence the app knows in the language on screen. What it does not know,
 * such as the browser's own words, stays as it is.
 */
export function phrase(text: string): string {
	const locale = getLocale();
	if (locale === 'en' || !text) return text;
	patterns ??= PHRASES.map((item) => [patternOf(item[0]), item] as const);
	let said = text;
	for (const [pattern, [, fr, nl]] of patterns)
		said = said.replace(pattern, (...found: unknown[]) =>
			(locale === 'fr' ? fr : nl).replace(/\{(\d)\}/g, (_, place: string) =>
				valueOf(String(found[Number(place)]))
			)
		);
	return said;
}
