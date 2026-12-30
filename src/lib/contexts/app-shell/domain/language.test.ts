// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_LANGUAGE,
	isLanguageChoice,
	LANGUAGE_CHOICES,
	resolveLocale
} from './language';

describe('language', () => {
	it('accepts only the closed list of choices', () => {
		expect(LANGUAGE_CHOICES).toEqual(['system', 'en', 'fr', 'nl']);
		expect(LANGUAGE_CHOICES.every(isLanguageChoice)).toBe(true);
		for (const value of ['', 'English', 'de', null, undefined, 3, 'url(x)'])
			expect(isLanguageChoice(value)).toBe(false);
	});

	it('follows the browser by default and keeps a fixed choice whatever it prefers', () => {
		expect(DEFAULT_LANGUAGE).toBe('system');
		expect(resolveLocale('system', ['fr-CA', 'en-US'])).toBe('fr');
		expect(resolveLocale('system', ['de-DE'])).toBe('en');
		expect(resolveLocale('system', [])).toBe('en');
		expect(resolveLocale('nl', ['fr'])).toBe('nl');
		expect(resolveLocale('fr', [])).toBe('fr');
	});
});
