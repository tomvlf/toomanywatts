// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { BASEMAP_KEY, localBasemapStore } from './basemap.local';

/** A Map-backed stand-in for window.localStorage under Node. */
function fakeStorage(entries: Record<string, string> = {}) {
	const items = new Map(Object.entries(entries));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
}

describe('localBasemapStore', () => {
	it('reads nothing chosen as null and round-trips a choice under one key', () => {
		const storage = fakeStorage();
		const store = localBasemapStore(() => storage);
		expect(store.read()).toEqual({ ok: true, value: null });
		expect(store.write('openstreetmap')).toEqual({ ok: true, value: undefined });
		expect(storage.items.get(BASEMAP_KEY)).toBe('openstreetmap');
		expect(store.read()).toEqual({ ok: true, value: 'openstreetmap' });
	});

	it('treats a corrupted stored value as never chosen, so tiles stay off', () => {
		const store = localBasemapStore(() =>
			fakeStorage({ [BASEMAP_KEY]: 'https://evil.example/{z}' })
		);
		expect(store.read()).toEqual({ ok: true, value: null });
	});

	it('reports missing or throwing storage instead of failing silently', () => {
		expect(localBasemapStore(() => undefined).read().ok).toBe(false);
		expect(localBasemapStore(() => undefined).write('none').ok).toBe(false);
		const blocked = localBasemapStore(() => {
			throw new DOMException('denied', 'SecurityError');
		});
		const read = blocked.read();
		expect(read.ok).toBe(false);
		if (!read.ok) expect(read.error).toMatch(/Map settings are unavailable/);
		const full = localBasemapStore(() => ({
			getItem: () => null,
			setItem: () => {
				throw new DOMException('full', 'QuotaExceededError');
			}
		}));
		expect(full.write('openstreetmap').ok).toBe(false);
	});
});
