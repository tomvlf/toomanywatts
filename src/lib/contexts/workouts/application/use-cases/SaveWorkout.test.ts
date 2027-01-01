// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { SPORTS } from '$lib/shared-kernel/sports';
import { memoryWorkouts } from '../../domain/memory';
import { builtins } from '../../domain/model';
import { draftStep, editorSports } from '../editor';
import type { Workout } from '../dto';
import { GetWorkout } from './GetWorkout';
import { ListWorkouts } from './ListWorkouts';
import { SaveWorkout } from './SaveWorkout';

const run: Workout = {
	id: 'run-a',
	name: 'Park loops',
	sport: 'run',
	steps: [
		draftStep({ minutes: 10, kind: 'pace', from: '4:07', to: '5:00' }),
		draftStep({ minutes: 3, kind: 'hr', from: '110', to: '135' })
	]
};

it('saves explicit pace and heart rate ranges and emits only after the workout is persisted', async () => {
	const repo = memoryWorkouts(builtins);
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('WorkoutAdded', ({ id }) => events.push(id));
	const save = SaveWorkout(repo, bus);
	expect(await save(run)).toMatchObject({
		ok: true,
		value: {
			sportLabel: 'Run',
			minutes: 13,
			targets: ['4:07–5:00 min/km', '110–135 bpm']
		}
	});
	expect(await repo.get(run.id)).toEqual({
		...run,
		steps: [
			{ minutes: 10, target: { kind: 'pace', min: 247, max: 300 } },
			{ minutes: 3, target: { kind: 'hr', min: 110, max: 135 } }
		]
	});
	expect((await save({ ...run, name: 'Replacement' })).ok).toBe(false);
	expect(await repo.get(run.id)).toEqual(run);
	expect(events).toEqual([run.id]);
});

it('keeps percentages relative and preserves original sport values alongside native watts', async () => {
	const repo = memoryWorkouts(builtins);
	const save = SaveWorkout(repo, new EventBus());
	expect(
		await save({
			id: 'test',
			name: 'Watts',
			sport: 'ride',
			steps: [draftStep({ minutes: 5, kind: 'power', from: '185', to: '' })]
		})
	).toMatchObject({ ok: true, value: { sportLabel: 'Ride', targets: ['185 W'] } });
	expect(
		(await save({ id: 'zwo', name: 'ZWO', sport: 'ride', steps: [{ minutes: 1, percent: 75 }] })).ok
	).toBe(true);
	const all = await ListWorkouts(repo)();
	expect(all.ok && all.value.map(({ sport, targets }) => [sport, targets[0]])).toEqual([
		['Ride', '50% of threshold power'],
		['Ride', '50% of threshold power'],
		['Run', '60% of threshold speed'],
		['ride', '185 W'],
		['ride', '75% of threshold power']
	]);
	expect(await GetWorkout(repo)('tempo')).toMatchObject({ ok: true, value: builtins[2] });
});

it('labels expanded ramp percentages to 0.1% without changing the stored step', async () => {
	const repo = memoryWorkouts([]);
	const steps = [{ minutes: 1, percent: 51.5625 }];
	expect(
		await SaveWorkout(repo, new EventBus())({ id: 'ramp', name: 'Ramp', sport: 'ride', steps })
	).toMatchObject({ ok: true, value: { targets: ['51.6% of threshold power'] } });
	expect(await repo.get('ramp')).toMatchObject({ steps: [{ percent: 51.5625 }] });
});

it('derives supported targets from descriptors and does not guess unknown sport units', async () => {
	const hike = { ...SPORTS.run, id: 'hike', label: 'Hike', outdoorSensors: [] };
	const registry = { hike };
	const repo = memoryWorkouts();
	const save = SaveWorkout(repo, new EventBus(), registry);
	expect(editorSports(registry)).toEqual([
		{ id: 'hike', label: 'Hike', kinds: ['pace'], paceMetres: 1000, distance: false }
	]);
	expect((await save({ ...run, sport: 'hike' })).ok).toBe(false);
	expect((await save({ ...run, sport: 'hike', steps: run.steps.slice(0, 1) })).ok).toBe(true);
	expect(await GetWorkout(repo)(run.id)).toMatchObject({
		ok: true,
		value: { sportLabel: 'hike', targets: ['--'] }
	});
	expect(await GetWorkout(repo, registry)(run.id)).toMatchObject({
		ok: true,
		value: { sportLabel: 'Hike', targets: ['4:07–5:00 min/km'] }
	});
});

it('rejects empty, incompatible, non-finite and inverted targets before writing', async () => {
	const repo = memoryWorkouts();
	const save = SaveWorkout(repo, new EventBus());
	const inputs: Workout[] = [
		{ ...run, sport: 'unknown' },
		{ ...run, name: '  ' },
		{ ...run, steps: [] },
		{ ...run, sport: 'Ride' },
		{ ...run, steps: [{ minutes: 1, target: { kind: 'power', watts: 100 } }] },
		{ ...run, sport: 'ride', steps: [{ minutes: 1, target: { kind: 'power', watts: NaN } }] },
		{ ...run, steps: [{ minutes: 1, target: { kind: 'pace', min: 320, max: 280 } }] },
		{ ...run, steps: [{ minutes: 1, target: { kind: 'hr', min: 0, max: 100 } }] },
		{ ...run, steps: [{ minutes: 1, target: { kind: 'hr', min: 120, max: Infinity } }] },
		{ ...run, steps: [{ minutes: 1, percent: 80 }] },
		{ ...run, steps: [draftStep({ minutes: 1, kind: 'pace', from: '5:61', to: '6:30' })] },
		{ ...run, steps: [draftStep({ minutes: 1, kind: 'hr', from: '', to: '138' })] },
		{ ...run, steps: [draftStep({ kind: 'pace', from: '4:00', to: '6:30' })] }
	];
	for (const input of inputs) expect((await save(input)).ok).toBe(false);
	expect(await repo.list()).toEqual([]);
	expect(await GetWorkout(memoryWorkouts([inputs[5]]))(run.id)).toMatchObject({
		ok: true,
		value: { targets: ['--'] }
	});
});

it('reports failures and lost append races without claiming success', async () => {
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('WorkoutAdded', ({ id }) => events.push(id));
	const repo = memoryWorkouts();
	const blocked = SaveWorkout(
		{ ...repo, appendMissing: () => Promise.reject(new Error('blocked')) },
		bus
	);
	expect(await blocked(run)).toMatchObject({
		ok: false,
		error: expect.stringContaining('blocked')
	});
	const racing = SaveWorkout(
		{ ...repo, appendMissing: () => repo.appendMissing([{ ...run, name: 'Other tab' }]) },
		bus
	);
	expect((await racing(run)).ok).toBe(false);
	expect(events).toEqual([]);
});

it('describes a swim in metres with its rest', async () => {
	const save = SaveWorkout(memoryWorkouts([]), new EventBus());
	expect(
		await save({
			id: 'swim',
			name: 'Swim',
			sport: 'swim',
			steps: [
				{ metres: 400, percent: 90, restSeconds: 45 },
				{ metres: 100, percent: 70 }
			]
		})
	).toMatchObject({
		ok: true,
		value: { minutes: null, targets: ['400 m at 90% CSS + 45s rest', '100 m at 70% CSS'] }
	});
});
