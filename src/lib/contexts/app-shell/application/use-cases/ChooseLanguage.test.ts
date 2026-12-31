// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryLanguageStore } from '../../domain/memory';
import { ChooseLanguage } from './ChooseLanguage';

describe('ChooseLanguage', () => {
	it('saves a known language', () => {
		const store = memoryLanguageStore();
		expect(ChooseLanguage(store)('fr')).toEqual({ ok: true, value: { choice: 'fr' } });
		expect(store.saved).toBe('fr');
		expect(ChooseLanguage(store)('system')).toEqual({ ok: true, value: { choice: 'system' } });
		expect(store.saved).toBe('system');
	});

	it('rejects an unknown language and keeps the previous one', () => {
		const store = memoryLanguageStore('nl');
		const result = ChooseLanguage(store)('de');
		expect(result).toEqual({ ok: false, error: 'Unknown language: de' });
		expect(store.saved).toBe('nl');
	});

	it('reports a storage failure', () => {
		const store = memoryLanguageStore(null, 'Storage is full');
		expect(ChooseLanguage(store)('en')).toEqual({ ok: false, error: 'Storage is full' });
	});
});
