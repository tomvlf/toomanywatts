// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '../shared-kernel/types';

const KEY = 'tmw:saved-workouts';

/**
 * The workouts the athlete saved for later, by ID, in this browser's local storage. A list
 * that cannot be read is an error, so saving never replaces it with a shorter one.
 */
export function savedWorkouts(storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
	const read = (): Result<string[]> => {
		try {
			const ids: unknown = JSON.parse(storage().getItem(KEY) ?? '[]');
			if (Array.isArray(ids)) return ok(ids.filter((id) => typeof id === 'string'));
			return err('Your saved workouts cannot be read.');
		} catch (error) {
			return err(`Your saved workouts cannot be read: ${String(error)}`);
		}
	};
	const change = (edit: (ids: string[]) => string[]): Result<void> => {
		const ids = read();
		if (!ids.ok) return ids;
		try {
			storage().setItem(KEY, JSON.stringify(edit(ids.value)));
			return ok(undefined);
		} catch (error) {
			return err(`This browser did not store the change: ${String(error)}`);
		}
	};
	return {
		read,
		save: (id: string) => change((ids) => (ids.includes(id) ? ids : [...ids, id])),
		remove: (id: string) => change((ids) => ids.filter((saved) => saved !== id))
	};
}
