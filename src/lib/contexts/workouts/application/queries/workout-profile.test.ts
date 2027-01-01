// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { CatalogEntry, Workout } from '../../domain/model';
import { memoryLibrary, memoryWorkouts } from '../../domain/memory';
import { GetWorkoutProfile } from './workout-profile';

const cadence = (id = 'cadence'): Workout => ({
	id,
	name: 'Cadence ladder',
	sport: 'ride',
	steps: [
		{ minutes: 5, percent: 50 },
		{ minutes: 5, percent: 95 }
	]
});

it('samples a stored workout with its display label', async () => {
	const profile = GetWorkoutProfile(memoryWorkouts([cadence()]));
	const result = await profile('cadence');
	expect(result).toMatchObject({
		ok: true,
		value: {
			id: 'cadence',
			sportLabel: 'Ride',
			axis: 'percent',
			seconds: 600
		}
	});
	if (result.ok) expect(result.value.samples[0]).toMatchObject({ t: 0, value: 50, zone: 1 });
});

it('resolves watts for a relative ride when the athlete FTP is wired in', async () => {
	const profile = GetWorkoutProfile(memoryWorkouts([cadence()]), undefined, undefined, {
		ftp: 200
	});
	const result = await profile('cadence');
	expect(result).toMatchObject({ ok: true, value: { axis: 'watts' } });
	if (result.ok) expect(result.value.samples[300]!.value).toBe(190); // 95% of 200 W.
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

it('loads a library workout read-only when it is not stored yet', async () => {
	const repo = memoryWorkouts();
	const library = memoryLibrary(
		[entry],
		[{ id: entry.id, name: entry.title, sport: 'ride', steps: [{ minutes: 60, percent: 80 }] }]
	);
	const result = await GetWorkoutProfile(repo, undefined, library)(entry.id);
	expect(result).toMatchObject({
		ok: true,
		value: { id: entry.id, axis: 'percent', seconds: 3600 }
	});
	// The query never writes: the library workout is not persisted by looking at its profile.
	expect(await repo.get(entry.id)).toBeUndefined();
});

it('reports an unreachable library instead of claiming the workout does not exist', async () => {
	const result = await GetWorkoutProfile(
		memoryWorkouts(),
		undefined,
		memoryLibrary([], [], 'offline')
	)('library:tempo-60');
	expect(result).toMatchObject({
		ok: false,
		error: expect.stringContaining('Cannot open library workout')
	});
});

it('reports missing IDs and storage failures honestly', async () => {
	const profile = GetWorkoutProfile(memoryWorkouts([cadence()]));
	expect(await profile('unknown')).toEqual({ ok: false, error: 'Workout not found.' });
	const broken = GetWorkoutProfile({
		...memoryWorkouts(),
		get: () => Promise.reject(new Error('blocked'))
	});
	expect(await broken('cadence')).toMatchObject({
		ok: false,
		error: expect.stringContaining('Cannot read workout profile')
	});
});

it('fails on unsupported sports and invalid steps instead of drawing a guess', async () => {
	const curling: Workout = {
		id: 'curling',
		name: 'Curling',
		sport: 'Curling',
		steps: [{ minutes: 10, percent: 60 }]
	};
	expect(await GetWorkoutProfile(memoryWorkouts([curling]))('curling')).toMatchObject({
		ok: false,
		error: 'Unsupported sport: Curling'
	});
	const broken: Workout = {
		id: 'broken',
		name: 'Broken',
		sport: 'ride',
		steps: [{ minutes: 0, percent: 60 }]
	};
	expect(await GetWorkoutProfile(memoryWorkouts([broken]))('broken')).toMatchObject({
		ok: false,
		error: expect.stringContaining('invalid duration')
	});
});
