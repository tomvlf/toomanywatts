// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { memoryLibrary, memoryWorkouts } from '../../domain/memory';
import type { CatalogEntry } from '../../domain/model';
import { ListCatalog } from './ListCatalog';

const entry = (id: string, overrides: Partial<CatalogEntry>): CatalogEntry => ({
	name: 'Test',
	shape: null,
	effortSeconds: null,
	efforts: null,
	outline: null,
	copyOf: null,
	id: `library:${id}`,
	sport: 'ride',
	title: id,
	category: 'endurance',
	durationMin: 60,
	tssAtFtp: 40,
	if: 0.63,
	difficulty: 'easy',
	emphasis: 'endurance',
	loadMethod: 'powerTSS',
	zones: [],
	tags: [],
	...overrides
});
const library = memoryLibrary([
	entry('endurance-45', { durationMin: 45, tssAtFtp: 30 }),
	entry('endurance-90', { durationMin: 90, tssAtFtp: 61 }),
	entry('threshold-2x20', {
		durationMin: 70,
		tssAtFtp: 80,
		difficulty: 'hard',
		emphasis: 'threshold'
	}),
	entry('unknown-load', { durationMin: 60, tssAtFtp: null, difficulty: null, emphasis: null }),
	entry('run-easy-45', { sport: 'run', loadMethod: 'rTSS', durationMin: 45 })
]);
const list = ListCatalog(memoryWorkouts(), library);
const ids = async (filter: Parameters<typeof list>[0]) => {
	const result = await list(filter);
	return result.ok ? result.value.items.map((item) => item.id.replace('library:', '')) : result;
};

it('filters by sport, calibrated difficulty, emphasis and duration', async () => {
	expect(await ids({ sport: 'ride', difficulty: 'easy' })).toEqual([
		'endurance-45',
		'endurance-90'
	]);
	expect(await ids({ sport: 'Ride', emphasis: 'threshold' })).toEqual(['threshold-2x20']);
	expect(await ids({ sport: 'ride', minDuration: 50, maxDuration: 75 })).toEqual([
		'threshold-2x20',
		'unknown-load'
	]);
	expect(await ids({ sport: 'run' })).toEqual(['run-easy-45']);
});

it('orders by closeness to a target load, ties by ID, unknown load last', async () => {
	expect(await ids({ sport: 'ride', targetTss: 55 })).toEqual([
		'endurance-90',
		'endurance-45',
		'threshold-2x20',
		'unknown-load'
	]);
});

it('rejects impossible filters', async () => {
	expect((await list({ sport: 'ride', minDuration: 90, maxDuration: 30 })).ok).toBe(false);
	expect((await list({ sport: 'ride', targetTss: Number.NaN })).ok).toBe(false);
});
