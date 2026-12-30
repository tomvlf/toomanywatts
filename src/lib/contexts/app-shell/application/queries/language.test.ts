// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryLanguageStore } from '../../domain/memory';
import { readLanguage } from './language';

describe('readLanguage', () => {
	it('answers the saved choice, or the default when nothing was chosen', () => {
		expect(readLanguage(memoryLanguageStore('nl'))()).toEqual({
			ok: true,
			value: { choice: 'nl' }
		});
		expect(readLanguage(memoryLanguageStore())()).toEqual({
			ok: true,
			value: { choice: 'system' }
		});
	});

	it('reports a storage failure instead of guessing', () => {
		const result = readLanguage(memoryLanguageStore(null, 'Storage is full'))();
		expect(result).toEqual({ ok: false, error: 'Storage is full' });
	});
});
