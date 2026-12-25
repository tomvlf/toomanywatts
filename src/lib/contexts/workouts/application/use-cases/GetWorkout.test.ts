// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { builtins, type CatalogEntry, type Workout } from '../../domain/model';
import { memoryLibrary, memoryWorkouts } from '../../domain/memory';
import { GetWorkout } from './GetWorkout';
const get = GetWorkout(memoryWorkouts(builtins));
it('returns a failure when storage rejects the lookup', async () => {
	const broken = GetWorkout({
		...memoryWorkouts(),
		get: () => Promise.reject(new Error('blocked'))
	});
	expect(await broken('tempo')).toMatchObject({
		ok: false,
		error: expect.stringContaining('blocked')
	});
});
it('selects a workout by stable ID', async () => {
	expect(await get('tempo')).toMatchObject({
		ok: true,
		value: { name: 'Tempo repeats', minutes: 35 }
	});
});
it('reports missing IDs', async () => {
	expect(await get('unknown')).toEqual({ ok: false, error: 'Workout not found.' });
});

const entry: CatalogEntry = {
	name: 'Test',
	shape: null,
	effortSeconds: null,
	efforts: null,
	outline: null,
	copyOf: null,
	id: 'library:endurance-60',
	sport: 'ride',
	title: 'Endurance 60',
	category: 'endurance',
	durationMin: 60,
	tssAtFtp: 42.3,
	if: 0.65,
	difficulty: 'easy',
	emphasis: 'endurance',
	loadMethod: 'powerTSS',
	zones: [0, 3600, 0, 0, 0, 0, 0],
	tags: []
};
const libraryRide: Workout = {
	id: entry.id,
	name: entry.title,
	sport: 'ride',
	trainingIntensity: 'easy',
	steps: [{ minutes: 60, percent: 65 }]
};

it('opens a library workout once online and keeps a local copy for offline rides', async () => {
	const repo = memoryWorkouts();
	const opened = await GetWorkout(repo, undefined, memoryLibrary([entry], [libraryRide]))(entry.id);
	expect(opened).toMatchObject({ ok: true, value: { name: 'Endurance 60', minutes: 60 } });
	expect(await repo.get(entry.id)).toEqual(libraryRide);
	// Offline afterwards: the saved copy answers without the library.
	const offline = GetWorkout(repo, undefined, memoryLibrary([], [], 'offline'));
	expect(await offline(entry.id)).toMatchObject({ ok: true, value: { name: 'Endurance 60' } });
});

it('reports an unreachable library instead of claiming the workout does not exist', async () => {
	const get = GetWorkout(memoryWorkouts(), undefined, memoryLibrary([], [], 'offline'));
	expect(await get(entry.id)).toEqual({
		ok: false,
		error: 'Cannot open library workout: offline'
	});
});

it('gives a library workout the title the library shows, and keeps the file as it was', async () => {
	const file = { ...libraryRide, name: 'Endurance_60 (60min)' };
	const repo = memoryWorkouts();
	const get = GetWorkout(repo, undefined, memoryLibrary([entry], [file]));
	expect(await get(entry.id)).toMatchObject({ ok: true, value: { name: 'Endurance 60' } });
	expect(await get(entry.id)).toMatchObject({ ok: true, value: { name: 'Endurance 60' } });
	expect(await repo.get(entry.id)).toEqual(file);
	// Without the library the name in the saved file stays.
	const offline = GetWorkout(repo, undefined, memoryLibrary([], [], 'offline'));
	expect(await offline(entry.id)).toMatchObject({ ok: true, value: { name: file.name } });
});
