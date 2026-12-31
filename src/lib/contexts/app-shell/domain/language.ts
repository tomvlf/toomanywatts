// SPDX-License-Identifier: Apache-2.0
/**
 * @file The language the app speaks: a closed list of choices, "system" following the browser.
 * The list is closed so a stored value can only ever select a locale the app ships messages for.
 */

import {
	DEFAULT_LOCALE,
	matchBrowserLocale,
	SUPPORTED_LOCALES,
	type Locale
} from '$lib/shared-kernel/locale';

/** Every language choice, "system" first: follow the browser until the athlete picks one. */
export const LANGUAGE_CHOICES = ['system', ...SUPPORTED_LOCALES] as const;
/** A language the athlete can pick, or "system". */
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number];
/** Whether a value is a choice the app offers. */
export const isLanguageChoice = (value: unknown): value is LanguageChoice =>
	typeof value === 'string' && (LANGUAGE_CHOICES as readonly string[]).includes(value);
/** Follow the browser until the athlete picks a language. */
export const DEFAULT_LANGUAGE: LanguageChoice = 'system';

/** The locale a choice speaks, given the browser's languages. */
export function resolveLocale(choice: LanguageChoice, browserLanguages: readonly string[]): Locale {
	if (choice !== 'system') return choice;
	return matchBrowserLocale(browserLanguages) ?? DEFAULT_LOCALE;
}
