// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { BODY_CHOICE_KEY, localBodyChoiceStore } from './body-choice.local';

const fakeStorage = () => {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		items
	};
};

it('reads null until written, then the chosen figure', () => {
	const storage = fakeStorage();
	const store = localBodyChoiceStore(() => storage);
	expect(store.read()).toEqual({ ok: true, value: null });
	expect(store.write('woman')).toEqual({ ok: true, value: undefined });
	expect(storage.items.get(BODY_CHOICE_KEY)).toBe('woman');
	expect(store.read()).toEqual({ ok: true, value: 'woman' });
	expect(store.write('man')).toEqual({ ok: true, value: undefined });
	expect(store.read()).toEqual({ ok: true, value: 'man' });
});

it('treats an unknown value as never chosen', () => {
	const storage = fakeStorage();
	storage.items.set(BODY_CHOICE_KEY, 'robot');
	expect(localBodyChoiceStore(() => storage).read()).toEqual({ ok: true, value: null });
});

it('reports blocked storage instead of guessing', () => {
	const store = localBodyChoiceStore(() => {
		throw new Error('blocked');
	});
	expect(store.read().ok).toBe(false);
	expect(store.write('man').ok).toBe(false);
	expect(localBodyChoiceStore(() => undefined).read()).toEqual({
		ok: false,
		error: 'The body setting is unavailable on this device: no local storage'
	});
});
