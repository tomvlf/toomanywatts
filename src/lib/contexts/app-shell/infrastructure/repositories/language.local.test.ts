// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { LANGUAGE_KEY, localLanguageStore } from './language.local';

/** A Map-backed stand-in for window.localStorage under Node. */
function fakeStorage(entries: Record<string, string> = {}) {
	const items = new Map(Object.entries(entries));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
}

describe('localLanguageStore', () => {
	it('reads nothing chosen as null and round-trips a choice under one key', () => {
		const storage = fakeStorage();
		const store = localLanguageStore(() => storage);
		expect(store.read()).toEqual({ ok: true, value: null });
		expect(store.write('fr')).toEqual({ ok: true, value: undefined });
		expect(storage.items.get(LANGUAGE_KEY)).toBe('fr');
		expect(store.read()).toEqual({ ok: true, value: 'fr' });
	});

	it('treats a corrupted stored value as never chosen', () => {
		const store = localLanguageStore(() => fakeStorage({ [LANGUAGE_KEY]: 'klingon' }));
		expect(store.read()).toEqual({ ok: true, value: null });
	});

	it('reports missing or throwing storage instead of failing silently', () => {
		expect(localLanguageStore(() => undefined).read().ok).toBe(false);
		expect(localLanguageStore(() => undefined).write('nl').ok).toBe(false);
		const blocked = localLanguageStore(() => {
			throw new DOMException('denied', 'SecurityError');
		});
		const read = blocked.read();
		expect(read.ok).toBe(false);
		if (!read.ok) expect(read.error).toMatch(/Language settings are unavailable/);
		const full = localLanguageStore(() => ({
			getItem: () => null,
			setItem: () => {
				throw new DOMException('full', 'QuotaExceededError');
			}
		}));
		expect(full.write('en').ok).toBe(false);
	});
});
