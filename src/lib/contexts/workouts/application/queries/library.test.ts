// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryLibrary, memoryWorkouts } from '../../domain/memory';
import { builtins, type CatalogEntry, type Workout } from '../../domain/model';
import { readLibrary } from './library';

const entry = (values: Partial<CatalogEntry> = {}): CatalogEntry => ({
	id: 'library:tempo-60',
	sport: 'ride',
	title: 'Tempo, one hour',
	name: 'Tempo 60',
	shape: 'steady',
	effortSeconds: 3600,
	efforts: 1,
	outline: '3600@80',
	copyOf: null,
	category: 'tempo',
	durationMin: 59.6,
	tssAtFtp: 64.4,
	if: 0.8,
	difficulty: 'moderate',
	emphasis: 'tempo',
	loadMethod: 'powerTSS',
	zones: [],
	tags: [],
	...values
});
const local = (values: Partial<Workout> = {}): Workout => ({
	id: 'mine',
	name: 'Mine',
	sport: 'ride',
	steps: [{ minutes: 10, percent: 50 }],
	...values
});
async function read(
	entries: CatalogEntry[],
	workouts: Workout[],
	unavailable: string | null = null
) {
	const result = await readLibrary(
		memoryWorkouts(workouts),
		memoryLibrary(entries, [], unavailable)
	)();
	if (!result.ok) throw Error(result.error);
	return result.value;
}

describe('readLibrary', () => {
	it('lists the library in whole minutes and load, without its copies', async () => {
		const { workouts, copies, library } = await read(
			[
				entry(),
				entry({ id: 'library:copy', copyOf: 'library:tempo-60' }),
				entry({ id: 'library:unnamed', name: '', tssAtFtp: null })
			],
			[]
		);
		expect(workouts).toMatchObject([
			{ id: 'library:tempo-60', name: 'Tempo 60', minutes: 60, load: 64, order: 0, own: false },
			{ id: 'library:unnamed', name: 'Tempo, one hour', load: null, order: 2 }
		]);
		expect([...copies]).toEqual([['library:copy', 'library:tempo-60']]);
		expect(library).toEqual({ available: true });
	});

	it('tells own, built-in and opened library workouts apart', async () => {
		const basic = local({ id: builtins[0]!.id });
		const opened = local({ id: 'library:tempo-60' });
		const older = local({ id: 'library:gone' });
		const { local: rows } = await read([entry()], [local(), basic, opened, older]);
		expect(rows.map(({ id, source }) => [id, source])).toEqual([
			['mine', 'own'],
			[basic.id, 'basic'],
			['library:gone', 'library']
		]);
		expect(rows[0]).toMatchObject({ minutes: 10, outline: '600@50', load: null, own: true });
	});

	it('gives built-ins and old rows the sport ID the page filters on', async () => {
		const { local: rows } = await read([], [...builtins, local({ id: 'old', sport: 'Run' })]);
		expect(rows.map(({ sport }) => sport)).toEqual(['ride', 'ride', 'run', 'run']);
	});

	it('still lists opened library workouts when the library cannot load, and says why', async () => {
		const {
			local: rows,
			library,
			workouts
		} = await read([], [local({ id: 'library:x' })], 'Offline.');
		expect(rows).toMatchObject([{ id: 'library:x', source: 'own' }]);
		expect(workouts).toEqual([]);
		expect(library).toEqual({ available: false, error: 'Offline.' });
	});

	it('skips one unreadable workout and keeps the rest', async () => {
		const broken = { ...local({ id: 'broken' }), steps: null } as unknown as Workout;
		const { local: rows } = await read([], [broken, local()]);
		expect(rows.map(({ id }) => id)).toEqual(['mine']);
	});

	it('works without a library and reports unreadable storage', async () => {
		const reader = memoryWorkouts([local()]);
		expect(await readLibrary(reader)()).toMatchObject({
			ok: true,
			value: { workouts: [], local: [{ id: 'mine' }] }
		});
		reader.list = () => Promise.reject(Error('closed'));
		expect(await readLibrary(reader)()).toEqual({
			ok: false,
			error: 'Cannot read your workouts: Error: closed'
		});
	});
});
