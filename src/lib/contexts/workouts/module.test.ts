// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { workoutStore } from '../persistence/infrastructure/database';
import { workoutProfile } from './module';

/** A minimal container: register only touches the store and the two bind methods it fills. */
const container = {
	store: workoutStore(),
	bindWorkouts: () => {},
	bindWorkoutLibrary: () => {}
} as unknown as import('$lib/composition').Container;

it('fails closed before registration and answers after composition wires the storage', async () => {
	expect(await workoutProfile('cadence')).toEqual({
		ok: false,
		error: 'Workout storage is not ready yet.'
	});
	const { register } = await import('./infrastructure/module');
	register(container);
	// The seeded built-ins answer through the same repository the composition root binds.
	const profile = await workoutProfile('cadence');
	expect(profile).toMatchObject({ ok: true, value: { id: 'cadence', seconds: 1800 } });
	expect(await workoutProfile('unknown')).toEqual({ ok: false, error: 'Workout not found.' });
});
