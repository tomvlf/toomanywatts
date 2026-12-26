// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { workoutStore } from '../../../persistence/infrastructure/database';
import { builtins, type Workout } from '../../domain/model';
import { workouts } from './workouts.idb';

it('seeds once without overwriting old rows and reopens a native run in IndexedDB', async () => {
	const legacy = { ...builtins[2], name: 'My tempo' };
	const run: Workout = {
		id: 'local-run',
		name: 'Loop',
		sport: 'run',
		steps: [{ minutes: 8, target: { kind: 'pace', min: 245, max: 260 } }]
	};
	const store = workoutStore();
	await store.appendMissing([legacy]);
	await workouts(store).appendMissing([run]);
	const reopened = workouts(workoutStore());
	expect(await reopened.get('tempo')).toEqual(legacy);
	expect(await reopened.get(run.id)).toEqual(run);
	expect(await reopened.list()).toHaveLength(4);
});

it('adds the built-in workouts again after a failed first try', async () => {
	const store = workoutStore();
	let fail = true;
	const library = workouts({
		...store,
		appendMissing: async (rows) => {
			if (fail) throw new Error('Storage is busy.');
			await store.appendMissing(rows);
		}
	});
	await expect(library.list()).rejects.toThrow('Storage is busy.');
	fail = false;
	expect((await library.list()).length).toBeGreaterThanOrEqual(builtins.length);
});
