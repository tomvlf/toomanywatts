// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { memoryReader } from '$lib/shared-kernel/types';
import type { CatalogEntry, Workout } from '../../domain/model';
import { memoryLibrary } from '../../domain/memory';
import { readWorkoutCatalog, readWorkoutCatalogStatus } from './workout-catalog';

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
				title: 'Easy ride',
				minutes: 30,
				trainingIntensity: 'easy',
				estimatedTss: null,
				if: null,
				loadMethod: null,
				difficulty: null,
				emphasis: null,
				source: 'local',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null
			},
			{
				id: 'endurance',
				sport: 'Ride',
				title: 'Steady endurance',
				minutes: 60,
				trainingIntensity: 'easy',
				estimatedTss: null,
				if: null,
				loadMethod: null,
				difficulty: null,
				emphasis: null,
				source: 'local',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null
			},
			{
				id: 'legacy-run',
				sport: 'Run',
				title: 'Legacy run',
				minutes: 20,
				trainingIntensity: null,
				estimatedTss: null,
				if: null,
				loadMethod: null,
				difficulty: null,
				emphasis: null,
				source: 'local',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null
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

const sweetSpot: CatalogEntry = {
	name: 'Sweet spot',
	shape: null,
	effortSeconds: null,
	efforts: null,
	outline: null,
	copyOf: null,
	id: 'library:sweet-spot-4x8',
	sport: 'ride',
	title: 'Sweet spot 4x8',
	category: 'sweetspot',
	durationMin: 68,
	tssAtFtp: 67.2,
	if: 0.77,
	difficulty: 'moderate',
	emphasis: 'sweetspot',
	loadMethod: 'powerTSS',
	zones: [0, 0, 1920, 0, 0, 0, 0],
	tags: []
};

/** Library rows carry calibrated load; moderate work is spaced like hard work. */
it('merges calibrated library entries after local workouts and lets them replace local copies', async () => {
	const localCopy: Workout = { ...easyRide, id: sweetSpot.id, name: 'Saved copy' };
	const read = readWorkoutCatalog(memoryReader([easyRide, localCopy]), memoryLibrary([sweetSpot]));
	const result = await read();
	expect(result.ok && result.value.map((item) => item.id)).toEqual(['easy-ride', sweetSpot.id]);
	expect(result.ok && result.value[1]).toEqual({
		id: sweetSpot.id,
		sport: 'ride',
		title: 'Sweet spot 4x8',
		minutes: 68,
		trainingIntensity: 'hard',
		estimatedTss: 67.2,
		if: 0.77,
		loadMethod: 'powerTSS',
		difficulty: 'moderate',
		emphasis: 'sweetspot',
		source: 'library',
		surface: null,
		terrain: null,
		elevationM: null,
		scalableMinutes: null
	});
});

/** Offline before the library ever loaded: keep built-ins usable and say the library is missing. */
it('labels an unreachable library instead of hiding it in an apparently complete list', async () => {
	const read = readWorkoutCatalogStatus(memoryReader([easyRide]), memoryLibrary([], [], 'offline'));
	expect(await read()).toMatchObject({
		ok: true,
		value: { items: [{ id: 'easy-ride' }], library: { available: false, error: 'offline' } }
	});
});

/** Authored specificity metadata and scalable variants pass through exactly as written. */
it('projects authored specificity metadata and scalable duration variants', async () => {
	const read = readWorkoutCatalog(
		memoryReader([
			{
				...easyRide,
				surface: 'road',
				terrain: 'rolling',
				elevationM: 800,
				scalableMinutes: [45, 60, 90]
			}
		])
	);

	const result = await read();
	expect(result.ok && result.value[0]).toMatchObject({
		id: 'easy-ride',
		surface: 'road',
		terrain: 'rolling',
		elevationM: 800,
		scalableMinutes: [45, 60, 90]
	});
});

/** Malformed metadata fails the query; Coaching never receives invented specificity. */
it('rejects malformed specificity metadata instead of projecting it', async () => {
	const badSurface = readWorkoutCatalog(memoryReader([{ ...easyRide, surface: 'trail' as never }]));
	expect(await badSurface()).toEqual({
		ok: false,
		error: 'Workout easy-ride has an invalid surface metadata value.'
	});

	const badTerrain = readWorkoutCatalog(
		memoryReader([{ ...easyRide, terrain: 'alpine' as never }])
	);
	expect(await badTerrain()).toEqual({
		ok: false,
		error: 'Workout easy-ride has an invalid terrain metadata value.'
	});

	const badElevation = readWorkoutCatalog(memoryReader([{ ...easyRide, elevationM: -5 }]));
	expect(await badElevation()).toEqual({
		ok: false,
		error: 'Workout easy-ride has an invalid elevationM metadata value.'
	});

	const badVariants = readWorkoutCatalog(memoryReader([{ ...easyRide, scalableMinutes: [60, 0] }]));
	expect(await badVariants()).toEqual({
		ok: false,
		error: 'Workout easy-ride has an invalid scalableMinutes variant.'
	});
});

it('refuses a stored swim with an impossible distance or duration', async () => {
	const read = (steps: Workout['steps'], sport = 'swim') =>
		readWorkoutCatalog(memoryReader([{ id: 'w', name: 'W', sport, steps }]))();
	expect(await read([{ metres: 0, percent: 90 }])).toEqual({
		ok: false,
		error: 'Workout w step 1 has an invalid distance.'
	});
	expect(await read([{ metres: 100, percent: 90 }], 'ride')).toMatchObject({ ok: false });
	expect(await read([{ minutes: 0, percent: 90 }])).toEqual({
		ok: false,
		error: 'Workout w step 1 has an invalid duration in minutes.'
	});
});
