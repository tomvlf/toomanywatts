// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { ImportPlanInput } from '$lib/contexts/coaching/application/dto';
import type { ImportedPlanDraft } from '../../domain/plan-sync';
import { coachingPlanImporter } from './coaching-plan-importer';

const draft: ImportedPlanDraft = {
	planId: 'p1',
	remoteRevision: 4,
	importedAt: 100,
	goal: { id: 'g1', name: 'Gran fondo', date: '2027-06-01', priority: 'A' },
	startDate: '2026-12-01',
	phase: 'base',
	periodization: 'linear',
	generatedAt: 1,
	sessions: [
		{
			id: 's1',
			date: '2026-12-02',
			workoutId: 'w1',
			workoutName: 'Sweet spot',
			sport: 'ride',
			minutes: 60,
			intensity: 'hard',
			phase: 'base',
			estimatedTss: 75,
			status: 'planned'
		}
	]
};

it('drops the workout title and status, keeping every load field', async () => {
	const inputs: ImportPlanInput[] = [];
	const importer = coachingPlanImporter(async (input) => {
		inputs.push(input);
		return ok({ planId: input.planId as ID, revision: 1 });
	});
	expect(await importer.import(draft)).toEqual(ok({ planId: 'p1', revision: 1 }));
	expect(inputs).toHaveLength(1);
	const [session] = inputs[0].sessions;
	expect(session).toEqual({
		id: 's1',
		date: '2026-12-02',
		workoutId: 'w1',
		sport: 'ride',
		minutes: 60,
		intensity: 'hard',
		phase: 'base',
		estimatedTss: 75
	});
	expect(inputs[0]).toMatchObject({
		planId: 'p1',
		remoteRevision: 4,
		importedAt: 100,
		startDate: '2026-12-01'
	});
});

it('keeps a command failure as an error', async () => {
	const importer = coachingPlanImporter(async () => err('refused'));
	expect(await importer.import(draft)).toEqual(err('refused'));
});
