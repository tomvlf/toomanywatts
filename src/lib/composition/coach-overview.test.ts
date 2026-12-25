// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import type { PlanRepository } from '../contexts/coaching/domain/ports';
import { err, ok, type Result } from '../shared-kernel/types';
import { sharedOverview } from './coach-overview';

function setup() {
	let now = 0;
	let revision = 1;
	const repo = {
		saveAdapted: async () => {
			revision++;
			return ok(true);
		},
		recordDecision: async () => ok(true)
	} as unknown as PlanRepository;
	const load = vi.fn(async (plans: PlanRepository): Promise<Result<number>> => {
		const seen = revision;
		await plans.recordDecision({} as never);
		return ok(seen);
	});
	const shared = sharedOverview(repo, load, { now: () => now }, 5000);
	return { ...shared, load, wait: (ms: number) => (now += ms) };
}
const write = (plans: PlanRepository) => plans.saveAdapted({} as never, {} as never, 1);

it('shares one read for a few seconds', async () => {
	const { overview, load, wait } = setup();
	expect(await Promise.all([overview(), overview()])).toEqual([ok(1), ok(1)]);
	await overview();
	expect(load).toHaveBeenCalledTimes(1);
	wait(5000);
	await overview();
	expect(load).toHaveBeenCalledTimes(2);
});

it('shows the new plan right after a write, also when a read was under way', async () => {
	const { overview, plans } = setup();
	expect(await overview()).toEqual(ok(1));
	await write(plans);
	expect(await overview()).toEqual(ok(2));
	const early = overview();
	await write(plans);
	const late = overview();
	expect(await early).toEqual(ok(2));
	expect(await late).toEqual(ok(3));
	expect(await overview()).toEqual(ok(3));
});

it('reads again after a failure', async () => {
	const { overview, load } = setup();
	load.mockResolvedValueOnce(err('closed'));
	expect(await overview()).toEqual(err('closed'));
	expect(await overview()).toEqual(ok(1));
});
