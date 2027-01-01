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
	expect(readRecentWorkouts).toHaveBeenCalledWith(25);
});

it('shows a workout once when two copies of it were ridden, and five at most', async () => {
	const many = Array.from({ length: 7 }, (_, index) => item(`w${index}`, 'ride'));
	readRecentWorkouts.mockResolvedValue(
		ok([
			{ workoutId: 'copy-1', recordedAt: at + 2 },
			{ workoutId: 'w0', recordedAt: at + 1 },
			...many.slice(1).map(({ id }) => ({ workoutId: id, recordedAt: at }))
		])
	);
	const recent = await readRecent(many, new Map([['copy-1', 'w0']]), 'ride');
	expect(recent.map((row) => row.item.id)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4']);
});

it('lists nothing when the rides cannot be read', async () => {
	readRecentWorkouts.mockResolvedValue(err('Cannot read recordings.'));
	expect(await readRecent(items, new Map(), 'ride')).toEqual([]);
});
