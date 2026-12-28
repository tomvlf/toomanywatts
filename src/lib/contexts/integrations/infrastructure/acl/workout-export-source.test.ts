// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { WorkoutExportDto } from '$lib/contexts/workouts/application/dto';
import { workoutExportSource } from './workout-export-source';

const workout: WorkoutExportDto = {
	id: 'w1',
	name: 'Sweet spot',
	sport: 'ride',
	steps: [
		{ minutes: 10, percent: 55, kind: 'percent' },
		{ minutes: 20, cadence: 90, percent: 88, kind: 'percent' },
		{ minutes: 5, watts: 300, kind: 'power' },
		{ minutes: 5, min: 240, max: 250, kind: 'pace' }
	]
};

it('rebuilds each step with its kind discriminant and optional cadence', async () => {
	const source = workoutExportSource(async () => ok([workout]));
	const read = await source.get(['w1']);
	expect(read).toEqual(ok([workout]));
	if (read.ok) {
		const [first, second] = read.value[0].steps;
		expect(first).not.toHaveProperty('cadence');
		expect(second.cadence).toBe(90);
		expect(read.value[0].steps[2]).toMatchObject({ kind: 'power', watts: 300 });
		expect(read.value[0].steps[3]).toMatchObject({ kind: 'pace', min: 240, max: 250 });
	}
});

it('keeps a read failure as an error', async () => {
	expect(await workoutExportSource(async () => err('down')).get(['w1'])).toEqual(err('down'));
});
