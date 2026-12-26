// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { ok } from '../shared-kernel/types';
import type { Bindings } from './container';

vi.mock('../contexts/persistence/infrastructure/repositories/ride-session.idb', () => ({
	rideSessionReader: () => ({
		workoutSessions: async () =>
			ok([
				{ recordingId: 'old', workoutId: 'threshold' },
				{ recordingId: 'new', workoutId: 'threshold' },
				{ recordingId: 'middle', workoutId: 'sprints' },
				{ recordingId: 'undated', workoutId: 'endurance' },
				{ recordingId: 'removed', workoutId: 'tempo' }
			])
	})
}));
const { composeWorkouts } = await import('./workouts');

it('lists the workouts ridden lately once each, newest first, from one read of the history', async () => {
	const summaries = vi.fn(async () => [
		{ id: 'old', recordedAt: 100 },
		{ id: 'new', recordedAt: 300 },
		{ id: 'middle', recordedAt: 200 },
		{ id: 'undated', recordedAt: null }
	]);
	const { readRecentWorkouts } = composeWorkouts({
		recordingRepository: { summaries }
	} as unknown as Bindings);
	expect(await readRecentWorkouts()).toEqual(
		ok([
			{ workoutId: 'threshold', recordedAt: 300 },
			{ workoutId: 'sprints', recordedAt: 200 }
		])
	);
	expect(await readRecentWorkouts(1)).toEqual(ok([{ workoutId: 'threshold', recordedAt: 300 }]));
	expect(summaries).toHaveBeenCalledTimes(2);

	summaries.mockRejectedValue(new Error('closed'));
	expect((await readRecentWorkouts()).ok).toBe(false);
});
