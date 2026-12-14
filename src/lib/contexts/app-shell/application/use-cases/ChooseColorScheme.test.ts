// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryColorSchemeStore } from '../../domain/memory';
import { ChooseColorScheme } from './ChooseColorScheme';

describe('ChooseColorScheme', () => {
	it('saves a known scheme', () => {
		const store = memoryColorSchemeStore();
		expect(ChooseColorScheme(store)('dusk')).toEqual({ ok: true, value: { choice: 'dusk' } });
		expect(store.saved).toBe('dusk');
	});

	it('rejects an unknown scheme and keeps the previous one', () => {
		const store = memoryColorSchemeStore('sage');
		const result = ChooseColorScheme(store)('neon');
		expect(result).toEqual({ ok: false, error: 'Unknown color scheme: neon' });
		expect(store.saved).toBe('sage');
	});

	it('reports a storage failure', () => {
		const store = memoryColorSchemeStore(null, 'Storage is full');
		expect(ChooseColorScheme(store)('volt')).toEqual({ ok: false, error: 'Storage is full' });
	});
});
