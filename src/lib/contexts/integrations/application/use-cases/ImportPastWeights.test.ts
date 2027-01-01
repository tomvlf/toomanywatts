// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	memoryConnectionStore,
	memoryPastWeights,
	memoryWeightImport,
	scriptedIntervalsGateway
} from '../../domain/memory';
import { ImportPastWeights } from './ImportPastWeights';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 7,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
const weighings = ok([
	{ day: '2026-12-20', kg: 72 },
	{ day: '2025-08-26', kg: 74.5 },
	{ day: '2021-05-01', kg: 78 }
]);

function setup(answers: Parameters<typeof scriptedIntervalsGateway>[0] = { weights: weighings }) {
	const { gateway, calls } = scriptedIntervalsGateway(answers);
	const past = memoryPastWeights();
	const deps = {
		gateway,
		store: memoryConnectionStore(connection),
		pastWeights: past.weights,
		weightImport: memoryWeightImport(),
		clock: fixedClock(new Date(2026, 11, 25, 12).getTime()),
		riding: () => false
	};
	return { deps, calls, recorded: past.recorded };
}

it('brings in ten years once per connection, each weight on its own day, in one request', async () => {
	const { deps, calls, recorded } = setup();
	expect(await ImportPastWeights(deps)()).toEqual(ok(3));
	expect(calls.weights).toHaveLength(1);
	expect(calls.weights[0]).toEqual(['2016-12-28', '2026-12-25']);
	expect(recorded).toEqual([
		{ day: '2021-05-01', weightKg: 78 },
		{ day: '2025-08-26', weightKg: 74.5 },
		{ day: '2026-12-20', weightKg: 72 }
	]);
	expect(await ImportPastWeights(deps)()).toEqual(ok(null));
	expect(calls.weights).toHaveLength(1);
	// Connecting again fetches them again.
	const again = { ...deps, store: memoryConnectionStore({ ...connection, connectedAt: 8 }) };
	expect(await ImportPastWeights(again)()).toEqual(ok(3));
	expect(calls.weights).toHaveLength(2);
});

it('saves nothing and stays due when the request fails or a ride starts', async () => {
	const down = setup({ weights: err('down') });
	expect(await ImportPastWeights(down.deps)()).toEqual(err('down'));
	expect(down.deps.weightImport.read()).toEqual(ok(null));

	// A ride that starts while the request is in flight: nothing saved, still due.
	const cut = setup();
	const riding = () => cut.calls.weights.length >= 1;
	expect(await ImportPastWeights({ ...cut.deps, riding })()).toEqual(ok(null));
	expect(cut.calls.weights).toHaveLength(1);
	expect(cut.recorded).toEqual([]);
	expect(cut.deps.weightImport.read()).toEqual(ok(null));
});

it('sends nothing during a ride or without a key, and reports storage failures', async () => {
	const { deps, calls } = setup();
	const refused = [
		{ riding: () => true },
		{ store: memoryConnectionStore() },
		{ store: { ...memoryConnectionStore(), read: () => err('blocked') } },
		{ weightImport: { ...memoryWeightImport(), read: () => err('blocked') } }
	];
	for (const part of refused)
		expect((await ImportPastWeights({ ...deps, ...part })()).ok).toBe(false);
	expect(calls.weights).toEqual([]);
	expect(
		await ImportPastWeights({ ...deps, pastWeights: { record: async () => err('disk') } })()
	).toEqual(err('disk'));
	expect(deps.weightImport.read()).toEqual(ok(null));
	const full = { ...memoryWeightImport(), write: () => err('full') };
	expect(await ImportPastWeights({ ...deps, weightImport: full })()).toEqual(err('full'));
});
