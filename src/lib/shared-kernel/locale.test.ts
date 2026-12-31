// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import {
	DEFAULT_LOCALE,
	getLocale,
	intlTag,
	isLocale,
	matchBrowserLocale,
	plural,
	pluralForms,
	setLocale,
	SUPPORTED_LOCALES,
	unitWords
} from './locale';

afterEach(() => setLocale(DEFAULT_LOCALE));

describe('locales', () => {
	it('keeps a closed list and guards stored values', () => {
		expect(SUPPORTED_LOCALES).toEqual(['en', 'fr', 'nl']);
		expect(isLocale('fr')).toBe(true);
		expect(isLocale('de')).toBe(false);
		expect(isLocale(null)).toBe(false);
		expect(isLocale(4)).toBe(false);
	});
	it('writes English the app way, whatever the browser region', () => {
		expect(intlTag('en')).toBe('en-GB');
		expect(intlTag('fr')).toBe('fr');
		expect(intlTag('nl')).toBe('nl');
	});
});

describe('matchBrowserLocale', () => {
	it('matches exactly and by prefix, in the browser order', () => {
		expect(matchBrowserLocale(['fr-CA', 'en-US'])).toBe('fr');
		expect(matchBrowserLocale(['nl-BE'])).toBe('nl');
		expect(matchBrowserLocale(['de-DE', 'fr'])).toBe('fr');
		expect(matchBrowserLocale(['en'])).toBe('en');
	});
	it('returns null when no browser language is supported', () => {
		expect(matchBrowserLocale(['de-DE', 'es'])).toBeNull();
		expect(matchBrowserLocale([])).toBeNull();
	});
});

describe('active locale', () => {
	it('starts at the default and follows what the UI sets', () => {
		expect(getLocale()).toBe('en');
		setLocale('nl');
		expect(getLocale()).toBe('nl');
	});
});

describe('plural', () => {
	it('counts 0 and 1 as one in French, only 1 in English and Dutch', () => {
		expect(plural('fr', 0, { one: 'une sortie', other: 'des sorties' })).toBe('une sortie');
		expect(plural('fr', 1, { one: 'une sortie', other: 'des sorties' })).toBe('une sortie');
		expect(plural('fr', 2, { one: 'une sortie', other: 'des sorties' })).toBe('des sorties');
		expect(plural('en', 0, { one: 'one ride', other: 'rides' })).toBe('rides');
		expect(plural('en', 1, { one: 'one ride', other: 'rides' })).toBe('one ride');
		expect(plural('nl', 1, { one: 'één rit', other: 'ritten' })).toBe('één rit');
		expect(plural('nl', 0, { one: 'één rit', other: 'ritten' })).toBe('ritten');
	});
	it('offers a per-locale helper for message modules', () => {
		const p = pluralForms('fr');
		expect(p(1, { one: '1 activité', other: `${1} activités` })).toBe('1 activité');
		expect(p(3, { one: '1 activité', other: '3 activités' })).toBe('3 activités');
	});
});

describe('unitWords', () => {
	it('gives each locale its own measurement words', () => {
		expect(unitWords('en')).toMatchObject({ hour: 'h', minute: 'min', to: 'to' });
		expect(unitWords('fr')).toMatchObject({ hour: 'h', minute: 'min', to: 'à' });
		expect(unitWords('nl')).toMatchObject({ hour: 'u', minute: 'min', to: 'tot' });
	});
	it('reads the active locale when none is given', () => {
		setLocale('nl');
		expect(unitWords().hour).toBe('u');
	});
});
