// SPDX-License-Identifier: Apache-2.0
/**
 * @file The language the app speaks. A closed list of locales, the way the browser's languages
 * match one, the active locale for pure code, and the few words a measurement needs in every
 * locale. Pure: no clock, no storage, no Svelte — the UI layer mirrors the active locale
 * reactively and sets it at boot and whenever the athlete chooses another language.
 */

/** Every language the app ships, as its short code. */
export const SUPPORTED_LOCALES = ['en', 'fr', 'nl'] as const;
/** A language the app can speak. */
export type Locale = (typeof SUPPORTED_LOCALES)[number];
/** The locale used when nothing matches. */
export const DEFAULT_LOCALE: Locale = 'en';
/** Whether a value is a locale the app supports. */
export const isLocale = (value: unknown): value is Locale =>
	typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);

/**
 * The BCP 47 tag a locale's dates and numbers are written with. English keeps the app's one
 * way of writing dates (en-GB: "4 Feb 2027", 24-hour clock), whatever the browser's region.
 */
const INTL_TAGS: Record<Locale, string> = { en: 'en-GB', fr: 'fr', nl: 'nl' };
/** The tag to hand to Intl for a locale. */
export const intlTag = (locale: Locale): string => INTL_TAGS[locale];

/**
 * The first browser language that matches a supported locale, exactly ("fr") or by prefix
 * ("fr-CA" speaks French), or null when none does.
 */
export function matchBrowserLocale(browserLanguages: readonly string[]): Locale | null {
	for (const wanted of browserLanguages) {
		const tag = wanted.toLowerCase();
		const exact = SUPPORTED_LOCALES.find((locale) => locale === tag);
		if (exact) return exact;
		const prefix = SUPPORTED_LOCALES.find((locale) => tag.startsWith(`${locale}-`));
		if (prefix) return prefix;
	}
	return null;
}

/** The active locale for pure code (formats, workers). The UI layer sets it. */
let active: Locale = DEFAULT_LOCALE;
/** The locale pure code speaks now. */
export const getLocale = (): Locale => active;
/** Speak another locale in pure code; the UI layer calls this with its reactive mirror. */
export const setLocale = (locale: Locale): void => {
	active = locale;
};

/** One cached PluralRules per locale: making one is slow, using it is fast. */
const rules = new Map<Locale, Intl.PluralRules>();
/**
 * Counted words in a locale's own grammar: French counts 0 and 1 as "one", English and Dutch
 * only 1. `forms` carries the words; the locale's CLDR rules decide which applies.
 */
export function plural(
	locale: Locale,
	count: number,
	forms: { one: string; other: string }
): string {
	let rule = rules.get(locale);
	if (!rule) {
		rule = new Intl.PluralRules(intlTag(locale));
		rules.set(locale, rule);
	}
	return rule.select(count) === 'one' ? forms.one : forms.other;
}

/** The plural helper of one locale, for its message module: `p(n, { one, other })`. */
export const pluralForms =
	(locale: Locale) =>
	(count: number, forms: { one: string; other: string }): string =>
		plural(locale, count, forms);

/** The words a measurement needs, per locale: durations, paces and ranges. */
const WORDS = {
	en: { hour: 'h', minute: 'min', second: 's', to: 'to', perKm: 'min/km' },
	fr: { hour: 'h', minute: 'min', second: 's', to: 'à', perKm: 'min/km' },
	nl: { hour: 'u', minute: 'min', second: 's', to: 'tot', perKm: 'min/km' }
} as const satisfies Record<
	Locale,
	{ hour: string; minute: string; second: string; to: string; perKm: string }
>;
/** The measurement words of a locale; the active one when none is given. */
export const unitWords = (locale: Locale = getLocale()) => WORDS[locale];
