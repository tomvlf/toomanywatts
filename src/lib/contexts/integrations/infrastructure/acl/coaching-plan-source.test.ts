// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { PlanSyncDto } from '$lib/contexts/coaching/application/dto';
import { coachingPlanSource } from './coaching-plan-source';

const plan: PlanSyncDto = {
	id: 'p1',
	revision: 3,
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
			sport: 'ride',
			minutes: 60,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: null,
			status: 'planned'
		}
	]
};

it('maps the newest plan through, keeping null loads', async () => {
	const source = coachingPlanSource(async () => ok(plan));
	const read = await source.latest();
	expect(read).toEqual(ok(plan));
	if (read.ok && read.value) expect(read.value.sessions[0]).not.toBe(plan.sessions[0]);
});

it('keeps null as null and a read failure as an error', async () => {
	expect(await coachingPlanSource(async () => ok(null)).latest()).toEqual(ok(null));
	expect(await coachingPlanSource(async () => err('down')).latest()).toEqual(err('down'));
});
