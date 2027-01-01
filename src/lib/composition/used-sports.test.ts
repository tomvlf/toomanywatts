// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '../shared-kernel/types';
import { readUsedSports } from './used-sports';

/** The three stores with one sport each. */
function stores({ threshold = '', planned = '', activity = '' } = {}) {
	const row = (sport: string) => (sport ? [{ sport }] : []);
	return {
		thresholds: { list: async () => row(threshold) },
		plans: {
			getLatest: async () => ok(planned ? { weeks: [{ sessions: [{ sport: planned }] }] } : null)
		},
		recordings: { summaries: vi.fn(async () => row(activity)) }
	} as unknown as Parameters<typeof readUsedSports>[0] & {
		recordings: { summaries: ReturnType<typeof vi.fn> };
	};
}

it('finds a sport by its threshold, its planned session or its activity', async () => {
	expect(await readUsedSports(stores())()).toEqual(ok([]));
	expect(await readUsedSports(stores({ threshold: 'swim' }))()).toEqual(ok(['swim']));
	expect(await readUsedSports(stores({ planned: 'swim' }))()).toEqual(ok(['swim']));
	expect(await readUsedSports(stores({ activity: 'Swimming' }))()).toEqual(ok(['swim']));
	expect(await readUsedSports(stores({ activity: 'Rowing' }))()).toEqual(ok(['row']));
});

it('leaves the activities alone once every sport is found', async () => {
	const all = stores();
	all.thresholds.list = async () =>
		['ride', 'run', 'swim', 'row'].map((sport) => ({ sport })) as Awaited<
			ReturnType<typeof all.thresholds.list>
		>;
	expect((await readUsedSports(all)()).ok).toBe(true);
	expect(all.recordings.summaries).not.toHaveBeenCalled();
});

it('reports a plan or an activity list that cannot be read', async () => {
	const plan = stores();
	plan.plans.getLatest = async () => err('closed');
	expect(await readUsedSports(plan)()).toEqual(err('closed'));
	const list = stores();
	list.recordings.summaries.mockRejectedValue(new Error('closed'));
	expect(await readUsedSports(list)()).toMatchObject({ ok: false });
});
