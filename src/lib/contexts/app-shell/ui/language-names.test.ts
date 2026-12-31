// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { LANGUAGE_CHOICES } from '../domain/language';
import { LANGUAGE_NAMES, LANGUAGE_OPTIONS } from './language-names';

describe('language names', () => {
	it('offers exactly the domain’s closed list, in chooser order', () => {
		expect([...LANGUAGE_OPTIONS]).toEqual([...LANGUAGE_CHOICES]);
	});

	it('names every supported locale in its own tongue', () => {
		expect(LANGUAGE_NAMES).toEqual({ en: 'English', fr: 'Français', nl: 'Nederlands' });
	});
});
