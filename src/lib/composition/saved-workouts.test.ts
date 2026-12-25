// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { savedWorkouts } from './saved-workouts';

const KEY = 'tmw:saved-workouts';
function storage(initial: string | null = null) {
	let value = initial;
	return {
		getItem: () => value,
		setItem: (key: string, next: string) => {
			expect(key).toBe(KEY);
			value = next;
		}
	};
}

it('saves each workout once and removes it again', () => {
	const kept = storage();
	const saved = savedWorkouts(() => kept);
	expect(saved.read()).toEqual({ ok: true, value: [] });
	saved.save('a');
	saved.save('a');
	saved.save('b');
	expect(saved.read()).toEqual({ ok: true, value: ['a', 'b'] });
	expect(saved.remove('a').ok).toBe(true);
	expect(saved.read()).toEqual({ ok: true, value: ['b'] });
});

it('reports a refused write and never overwrites a list it cannot read', () => {
	const full = {
		getItem: () => '["a"]',
		setItem: () => {
			throw Error('quota');
		}
	};
	expect(savedWorkouts(() => full).save('b')).toMatchObject({ ok: false });
	const corrupt = storage('{oops');
	expect(savedWorkouts(() => corrupt).save('b').ok).toBe(false);
	expect(corrupt.getItem()).toBe('{oops');
	expect(
		savedWorkouts(() => {
			throw Error('blocked');
		}).read().ok
	).toBe(false);
});
