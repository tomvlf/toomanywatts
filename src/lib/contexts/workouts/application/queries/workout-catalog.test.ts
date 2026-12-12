// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { memoryReader } from '$lib/shared-kernel/types';
import type { Workout } from '../../domain/model';
import { readWorkoutCatalog } from './workout-catalog';

/** Represent a workout with explicit author intent rather than inferred target zones. */
const easyRide: Workout = {
	id: 'easy-ride',
	name: 'Easy ride',
	sport: 'Ride',
	trainingIntensity: 'easy',
	steps: [
		{ minutes: 25, percent: 60 },
		{ minutes: 5, percent: 45 }
	]
};

/** Confirm Coaching receives only stable workout facts and missing TSS stays null. */
it('projects stable workout facts without steps or invented load', async () => {
	const read = readWorkoutCatalog(
		memoryReader([
			easyRide,
			{
				id: 'endurance',
				name: 'Steady endurance',
				sport: 'Ride',
				steps: [
					{ minutes: 10, percent: 50 },
					{ minutes: 40, percent: 70 },
					{ minutes: 10, percent: 45 }
				]
			},
			{
				id: 'legacy-run',
				name: 'Legacy run',
				sport: 'Run',
				steps: [{ minutes: 20, percent: 65 }]
			}
		])
	);

	expect(await read()).toEqual({
		ok: true,
		value: [
			{
				id: 'easy-ride',
				sport: 'Ride',
				minutes: 30,
				trainingIntensity: 'easy',
				estimatedTss: null
			},
			{
				id: 'endurance',
				sport: 'Ride',
				minutes: 60,
				trainingIntensity: 'easy',
				estimatedTss: null
			},
			{
				id: 'legacy-run',
				sport: 'Run',
				minutes: 20,
				trainingIntensity: null,
				estimatedTss: null
			}
		]
	});
});

/** Ensure storage failure remains visible instead of becoming a success-shaped empty catalog. */
it('reports unreadable storage rather than an empty catalog', async () => {
	const read = readWorkoutCatalog({
		...memoryReader<Workout>([]),
		list: () => Promise.reject(new Error('blocked'))
	});

	expect(await read()).toEqual({
		ok: false,
		error: 'Cannot read workout catalog: Error: blocked'
	});
});

/** Reject corrupted duration data so adaptation cannot select an invalid replacement. */
it('rejects malformed duration instead of returning a misleading replacement candidate', async () => {
	const read = readWorkoutCatalog(
		memoryReader([
			{
				...easyRide,
				steps: [{ minutes: 0, percent: 60 }]
			}
		])
	);

	expect(await read()).toEqual({
		ok: false,
		error: 'Workout easy-ride step 1 has an invalid duration in minutes.'
	});
});

/** Keep unusable legacy rows explicit instead of handing Coaching incomplete candidate facts. */
it('rejects blank IDs and workouts without steps', async () => {
	const readBlankId = readWorkoutCatalog(memoryReader([{ ...easyRide, id: '  ' }]));
	expect(await readBlankId()).toEqual({
		ok: false,
		error: 'Workout catalog contains an empty workout ID.'
	});

	const readWithoutSteps = readWorkoutCatalog(
		memoryReader([{ ...easyRide, id: 'empty-workout', steps: [] }])
	);
	expect(await readWithoutSteps()).toEqual({
		ok: false,
		error: 'Workout empty-workout has no steps for a catalog duration.'
	});
});
