// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { MemoryRecordingRepository } from '../../../domain/memory';
import { RateSessionEffort } from './RateSessionEffort';

const fixture = () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'ride', sport: 'ride' },
		{ id: 'sim', sport: 'ride', simulated: true }
	]);
	const bus = new EventBus();
	const rated = vi.fn();
	bus.on('SessionEffortRated', rated);
	return { repo, rated, rate: RateSessionEffort(repo, repo, bus) };
};

it('sets and clears the session RPE of a real recording', async () => {
	const { repo, rated, rate } = fixture();
	expect(await rate('ride', 7)).toEqual({ ok: true, value: 7 });
	expect(await repo.get('ride')).toMatchObject({ sessionRpe: 7 });
	expect(rated).toHaveBeenLastCalledWith({ id: 'ride', sessionRpe: 7 });
	expect(await rate('ride', null)).toEqual({ ok: true, value: null });
	expect(await repo.get('ride')).toMatchObject({ sessionRpe: null });
});

it.each([
	['ride', 11, /0 to 10/],
	['ride', 6.5, /0 to 10/],
	['missing', 5, /no longer exists/],
	['sim', 5, /Simulated rides/]
])('rejects %s rated %s without writing', async (id, rpe, error) => {
	const { repo, rated, rate } = fixture();
	expect(await rate(id, rpe)).toMatchObject({ ok: false, error: expect.stringMatching(error) });
	expect((await repo.list()).some((recording) => 'sessionRpe' in recording)).toBe(false);
	expect(rated).not.toHaveBeenCalled();
});
