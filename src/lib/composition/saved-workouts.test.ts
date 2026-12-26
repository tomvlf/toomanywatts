// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { recordStore } from '../contexts/persistence/infrastructure/database';
import { savedWorkouts, type SavedWorkout } from './saved-workouts';

const KEY = 'tmw:saved-workouts';
const store = recordStore<SavedWorkout>('workouts.saved');
let now = 1_000;
const clock = { now: () => now++ };
function storage(initial: string | null = null) {
	let value = initial;
	return {
		getItem: (key: string) => (key === KEY ? value : null),
		removeItem: (key: string) => {
			expect(key).toBe(KEY);
			value = null;
		}
	};
}
afterEach(async () => deleteDB('tmw'));

it('saves each workout once, in order, and removes it again', async () => {
	const saved = savedWorkouts(store, () => storage(), clock);
	expect(await saved.read()).toEqual({ ok: true, value: [] });
	for (const id of ['z', 'a', 'z']) expect((await saved.save(id)).ok).toBe(true);
	expect(await saved.read()).toEqual({ ok: true, value: ['z', 'a'] });
	expect((await saved.remove('z')).ok).toBe(true);
	expect(await saved.read()).toEqual({ ok: true, value: ['a'] });
});

it('moves the old list out of the local storage once, in its own order', async () => {
	const old = storage('["z","a"]');
	const saved = savedWorkouts(store, () => old, clock);
	expect((await saved.save('m')).ok).toBe(true);
	expect(await saved.read()).toEqual({ ok: true, value: ['z', 'a', 'm'] });
	expect(old.getItem(KEY)).toBeNull();
});

it('keeps the old list until the database has it, and tries again', async () => {
	const old = storage('["a"]');
	const putAll = vi.fn(store.putAll).mockRejectedValueOnce(new Error('quota'));
	const saved = savedWorkouts({ ...store, putAll }, () => old, clock);
	expect((await saved.read()).ok).toBe(false);
	expect(old.getItem(KEY)).toBe('["a"]');
	expect(await saved.read()).toEqual({ ok: true, value: ['a'] });
	expect(old.getItem(KEY)).toBeNull();
});

it('never throws away an old list it cannot read', async () => {
	const damaged = storage('{oops');
	const saved = savedWorkouts(store, () => damaged, clock);
	expect((await saved.save('b')).ok).toBe(false);
	expect(damaged.getItem(KEY)).toBe('{oops');
});
