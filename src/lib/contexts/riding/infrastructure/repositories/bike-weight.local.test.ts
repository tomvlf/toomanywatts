// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { BIKE_WEIGHT_KEY, localBikeWeightStore } from './bike-weight.local';

const fakeStorage = () => {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		items
	};
};

it('reads null until written, then the stored kilograms', () => {
	const storage = fakeStorage();
	const store = localBikeWeightStore(() => storage);
	expect(store.read()).toEqual({ ok: true, value: null });
	expect(store.write(8.5)).toEqual({ ok: true, value: undefined });
	expect(storage.items.get(BIKE_WEIGHT_KEY)).toBe('8.5');
	expect(store.read()).toEqual({ ok: true, value: 8.5 });
});

it('treats an unreadable value as never set', () => {
	const storage = fakeStorage();
	storage.items.set(BIKE_WEIGHT_KEY, 'heavy');
	expect(localBikeWeightStore(() => storage).read()).toEqual({ ok: true, value: null });
});

it('reports blocked storage instead of guessing', () => {
	const store = localBikeWeightStore(() => {
		throw new Error('blocked');
	});
	expect(store.read().ok).toBe(false);
	expect(store.write(9).ok).toBe(false);
	expect(localBikeWeightStore(() => undefined).read()).toEqual({
		ok: false,
		error: 'The bike setting is unavailable on this device: no local storage'
	});
});
