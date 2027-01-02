// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import { coachWords } from '.';
import { en } from './en';
import { fr } from './fr';
import { nl } from './nl';

afterEach(() => setLocale('en'));

describe('the sentences of the coach', () => {
	it('are whole in French and Dutch', () => {
		setLocale('fr');
		expect(coachWords().done_of('1 h', '5 h')).toBe('1 h sur 5 h');
		expect(coachWords().skipped('ride')).toBe('Vous avez sauté cette sortie.');
		setLocale('nl');
		expect(coachWords().done_of('1 u', '5 u')).toBe('1 u van 5 u');
	});
	it('know every check the English ones know', () => {
		for (const words of [fr, nl]) {
			expect(Object.keys(words.check_lines)).toEqual(Object.keys(en.check_lines));
			expect(Object.keys(words.held_reasons)).toEqual(Object.keys(en.held_reasons));
			expect(Object.keys(words.checks)).toEqual(Object.keys(en.checks));
		}
	});
});
