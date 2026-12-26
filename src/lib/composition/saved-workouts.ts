// SPDX-License-Identifier: Apache-2.0
/**
 * @file The workouts marked "saved for later" in the library.
 */

import { err, ok, type ClockPort, type Result } from '../shared-kernel/types';
import type { RecordStorePort } from '../contexts/persistence/domain/ports';

/** Where the list was before December 2026: in the local storage, outside every backup. */
const OLD_KEY = 'tmw:saved-workouts';

/** One workout saved for later, by its ID. */
export type SavedWorkout = Readonly<{
	/** The workout. */
	id: string;
	/** When it was saved, in Unix ms; the list keeps this order. */
	savedAt: number;
}>;
/** The three storage actions the list needs. */
type Store = Pick<RecordStorePort<SavedWorkout>, 'list' | 'putAll' | 'remove'>;

/** The workouts the athlete saved for later, oldest first, in the database and its backups. */
export function savedWorkouts(
	store: Store,
	storage: () => Pick<Storage, 'getItem' | 'removeItem'>,
	clock: ClockPort
) {
	/** Move the old list once. It stays where it is until the database holds all of it. */
	async function adoptOldList() {
		const old = storage().getItem(OLD_KEY);
		if (old === null) return;
		const ids: unknown = JSON.parse(old);
		if (!Array.isArray(ids)) throw new Error('The old list is damaged.');
		const known = new Set((await store.list()).map(({ id }) => id));
		const now = clock.now();
		await store.putAll(
			ids
				.filter((id): id is string => typeof id === 'string' && id !== '' && !known.has(id))
				.map((id, index) => ({ id, savedAt: now - ids.length + index }))
		);
		storage().removeItem(OLD_KEY);
	}
	let adopting: Promise<void> | null = null;
	/** Everything waits for the move; one that failed is tried again by the next call. */
	const ready = () =>
		(adopting ??= adoptOldList().catch((error: unknown) => {
			adopting = null;
			throw error;
		}));

	/** Runs one change to the saved list and turns a storage error into words. */
	const change = async (edit: () => Promise<void>): Promise<Result<void>> => {
		try {
			await ready();
			await edit();
			return ok(undefined);
		} catch (error) {
			return err(`This browser did not store the change: ${String(error)}`);
		}
	};
	/** The ids of the saved workouts. */
	const read = async (): Promise<Result<string[]>> => {
		try {
			await ready();
			const rows = await store.list();
			return ok(rows.sort((a, b) => a.savedAt - b.savedAt).map(({ id }) => id));
		} catch (error) {
			return err(`Your saved workouts cannot be read: ${String(error)}`);
		}
	};
	return {
		read,
		save: (id: string) =>
			change(async () => {
				if ((await store.list()).some((row) => row.id === id)) return;
				await store.putAll([{ id, savedAt: clock.now() }]);
			}),
		remove: (id: string) => change(() => store.remove(id))
	};
}
