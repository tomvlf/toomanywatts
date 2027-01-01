// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { CatalogEntry, Workout } from '../../domain/model';
import { memoryLibrary, memoryWorkouts } from '../../domain/memory';
import { readWorkoutExport } from './workout-export';

const ride: Workout = {
	id: 'ride-mixed',
	name: 'Ride mixed',
	sport: 'ride',
	steps: [
		{ minutes: 10, percent: 55, cadence: 85 },
		{ minutes: 10, target: { kind: 'power', watts: 220 }, cadence: 95 },
		{ minutes: 5, percent: 90 }
	]
};

const run: Workout = {
	id: 'run-targets',
	name: 'Run targets',
	sport: 'run',
	steps: [
		{ minutes: 20, target: { kind: 'pace', min: 250, max: 300 } },
		{ minutes: 10, target: { kind: 'hr', min: 140, max: 155 }, cadence: 170 }
	]
};

const rideDto = {
	id: 'ride-mixed',
	name: 'Ride mixed',
	sport: 'ride',
	steps: [
		{ minutes: 10, kind: 'percent', percent: 55, cadence: 85 },
		{ minutes: 10, kind: 'power', watts: 220, cadence: 95 },
		{ minutes: 5, kind: 'percent', percent: 90 }
	]
};

const runDto = {
	id: 'run-targets',
	name: 'Run targets',
	sport: 'run',
	steps: [
		{ minutes: 20, kind: 'pace', min: 250, max: 300 },
		{ minutes: 10, kind: 'hr', min: 140, max: 155, cadence: 170 }
	]
};

it('projects a local workout with every target kind and cadence as authored', async () => {
	const result = await readWorkoutExport(memoryWorkouts([ride, run]))([ride.id, run.id]);
	expect(result).toEqual({ ok: true, value: [rideDto, runDto] });
});

const entry: CatalogEntry = {
	name: 'Tempo 60',
	shape: null,
	effortSeconds: null,
	efforts: null,
	outline: null,
	copyOf: null,
	id: 'library:tempo-60',
	sport: 'ride',
	title: 'Tempo 60',
	category: 'tempo',
	durationMin: 60,
	tssAtFtp: 61.4,
	if: 0.79,
	difficulty: 'moderate',
	emphasis: 'tempo',
	loadMethod: 'powerTSS',
	zones: [0, 3600, 0, 0, 0, 0, 0],
	tags: []
};

it('loads a library workout read-only when the local reader misses it', async () => {
	const repo = memoryWorkouts();
	const library = memoryLibrary(
		[entry],
		[
			{
				id: entry.id,
				name: entry.title,
				sport: 'ride',
				steps: [{ minutes: 60, percent: 80, cadence: 90 }]
			}
		]
	);
	const result = await readWorkoutExport(repo, library)([entry.id]);
	expect(result).toEqual({
		ok: true,
		value: [
			{
				id: entry.id,
				name: 'Tempo 60',
				sport: 'ride',
				steps: [{ minutes: 60, kind: 'percent', percent: 80, cadence: 90 }]
			}
		]
	});
	// The query never writes: the library workout is not persisted by reading its steps.
	expect(await repo.get(entry.id)).toBeUndefined();
});

it('leaves missing IDs absent while returning the workouts that were found', async () => {
	const repo = memoryWorkouts([ride]);
	// The library index knows the entry but holds no executable copy of it.
	const library = memoryLibrary([entry], []);
	const result = await readWorkoutExport(repo, library)(['unknown', ride.id, entry.id]);
	expect(result).toEqual({ ok: true, value: [rideDto] });
});

it('preserves the requested order of the found workouts', async () => {
	const result = await readWorkoutExport(memoryWorkouts([ride, run]))([run.id, ride.id]);
	expect(result).toMatchObject({ ok: true });
	if (result.ok) expect(result.value.map((workout) => workout.id)).toEqual([run.id, ride.id]);
});

it('returns duplicate IDs once', async () => {
	const result = await readWorkoutExport(memoryWorkouts([ride, run]))([
		ride.id,
		run.id,
		ride.id,
		ride.id
	]);
	expect(result).toMatchObject({ ok: true });
	if (result.ok) expect(result.value.map((workout) => workout.id)).toEqual([ride.id, run.id]);
});

it('fails the call when the storage itself throws', async () => {
	const broken = readWorkoutExport({
		...memoryWorkouts([ride]),
		get: () => Promise.reject(new Error('blocked'))
	});
	expect(await broken([ride.id])).toMatchObject({
		ok: false,
		error: expect.stringContaining('Cannot read workout export')
	});
});

it('exports a swim in metres with the rest as authored', async () => {
	const swim: Workout = {
		id: 'swim',
		name: 'Swim',
		sport: 'swim',
		steps: [
			{ metres: 400, percent: 90, restSeconds: 45 },
			{ metres: 100, percent: 70 }
		]
	};
	expect(await readWorkoutExport(memoryWorkouts([swim]))(['swim'])).toMatchObject({
		ok: true,
		value: [
			{
				steps: [
					{ metres: 400, kind: 'percent', percent: 90, restSeconds: 45 },
					{ metres: 100, kind: 'percent', percent: 70 }
				]
			}
		]
	});
});
