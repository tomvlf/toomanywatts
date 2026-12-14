// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { COLOR_SCHEME_KEY, localColorSchemeStore } from './color-scheme.local';

/** A Map-backed stand-in for window.localStorage under Node. */
function fakeStorage(entries: Record<string, string> = {}) {
	const items = new Map(Object.entries(entries));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
}

describe('localColorSchemeStore', () => {
	it('reads nothing chosen as null and round-trips a choice under one key', () => {
		const storage = fakeStorage();
		const store = localColorSchemeStore(() => storage);
		expect(store.read()).toEqual({ ok: true, value: null });
		expect(store.write('charcoal')).toEqual({ ok: true, value: undefined });
		expect(storage.items.get(COLOR_SCHEME_KEY)).toBe('charcoal');
		expect(store.read()).toEqual({ ok: true, value: 'charcoal' });
	});

	it('treats a corrupted stored value as never chosen', () => {
		const store = localColorSchemeStore(() => fakeStorage({ [COLOR_SCHEME_KEY]: 'neon' }));
		expect(store.read()).toEqual({ ok: true, value: null });
	});

	it('reports missing or throwing storage instead of failing silently', () => {
		expect(localColorSchemeStore(() => undefined).read().ok).toBe(false);
		expect(localColorSchemeStore(() => undefined).write('sage').ok).toBe(false);
		const blocked = localColorSchemeStore(() => {
			throw new DOMException('denied', 'SecurityError');
		});
		const read = blocked.read();
		expect(read.ok).toBe(false);
		if (!read.ok) expect(read.error).toMatch(/Color settings are unavailable/);
		const full = localColorSchemeStore(() => ({
			getItem: () => null,
			setItem: () => {
				throw new DOMException('full', 'QuotaExceededError');
			}
		}));
		expect(full.write('volt').ok).toBe(false);
	});
});
