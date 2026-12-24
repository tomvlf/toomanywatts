// SPDX-License-Identifier: Apache-2.0
import { beforeEach, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { LibraryWorkoutDto } from '../../application/dto';
import { readRecent } from './recent';
import { when } from './when';

const readRecentWorkouts = vi.hoisted(() => vi.fn());
vi.mock('$lib/composition', () => ({ application: async () => ({ readRecentWorkouts }) }));

const item = (id: string, sport: string) => ({ id, sport }) as LibraryWorkoutDto;
const items = [item('tempo', 'ride'), item('strides', 'run')];
const at = Date.UTC(2026, 11, 20, 9);

beforeEach(() => readRecentWorkouts.mockReset());

it('lists the workouts of this sport, a calendar copy as the workout it came from', async () => {
	readRecentWorkouts.mockResolvedValue(
		ok([
			{ workoutId: 'copy-1', recordedAt: at },
			{ workoutId: 'strides', recordedAt: at },
			{ workoutId: 'gone', recordedAt: at }
		])
	);
	expect(await readRecent(items, new Map([['copy-1', 'tempo']]), 'ride')).toEqual([
		{ item: items[0], when: when(at) }
	]);
	expect(readRecentWorkouts).toHaveBeenCalledWith(5);
});

it('lists nothing when the rides cannot be read', async () => {
	readRecentWorkouts.mockResolvedValue(err('Cannot read recordings.'));
	expect(await readRecent(items, new Map(), 'ride')).toEqual([]);
});
