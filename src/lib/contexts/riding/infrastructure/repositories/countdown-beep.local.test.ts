// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { COUNTDOWN_BEEP_KEY, localCountdownBeepStore } from './countdown-beep.local';

function fakeStorage(entries: Record<string, string> = {}) {
	const items = new Map(Object.entries(entries));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
}

it('round-trips the choice under one key and reads never chosen as null', () => {
	const storage = fakeStorage();
	const store = localCountdownBeepStore(() => storage);
	expect(store.read()).toEqual({ ok: true, value: null });
	expect(store.write(true)).toEqual({ ok: true, value: undefined });
	expect(storage.items.get(COUNTDOWN_BEEP_KEY)).toBe('on');
	expect(store.read()).toEqual({ ok: true, value: true });
	store.write(false);
	expect(store.read()).toEqual({ ok: true, value: false });
});

it('treats a corrupted value as never chosen', () => {
	expect(
		localCountdownBeepStore(() => fakeStorage({ [COUNTDOWN_BEEP_KEY]: 'loud' })).read()
	).toEqual({ ok: true, value: null });
});

it('reports missing or throwing storage', () => {
	expect(localCountdownBeepStore(() => undefined).read().ok).toBe(false);
	expect(localCountdownBeepStore(() => undefined).write(true).ok).toBe(false);
	const blocked = localCountdownBeepStore(() => {
		throw new DOMException('denied', 'SecurityError');
	});
	const read = blocked.read();
	expect(read.ok).toBe(false);
	if (!read.ok) expect(read.error).toMatch(/Cockpit settings are unavailable/);
	expect(blocked.write(false).ok).toBe(false);
});
