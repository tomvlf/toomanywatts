// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { WorkoutProfileDto } from '../../application/queries/workout-profile';
import { duration, keyboardTime, profileRows, sortRows } from './profile-table';

const none = { watts: null, percent: null, pace: null, hr: null };
const segment = (
	start: number,
	end: number,
	phase: 'warmup' | 'main' | 'cooldown',
	fromValue: number | null,
	toValue: number | null,
	zone: 1 | 2 | 3 | 4 | 5 | 6 | 7 | null
) => ({ start, end, phase, from: none, to: none, fromValue, toValue, zone });

/** Ramp warm-up, two threshold blocks around a recovery, and one unprescribed free block. */
const ride: WorkoutProfileDto = {
	id: 'fixture',
	sport: 'ride',
	sportLabel: 'Ride',
	axis: 'percent',
	seconds: 1500,
	samples: [],
	segments: [
		segment(0, 300, 'warmup', 50, 75, 2),
		segment(300, 600, 'main', 100, 100, 4),
		segment(600, 780, 'main', 50, 50, 1),
		segment(780, 1080, 'main', 100, 100, 4),
		segment(1080, 1500, 'cooldown', null, null, null)
	],
	bands: []
};

const run: WorkoutProfileDto = {
	...ride,
	sport: 'run',
	sportLabel: 'Run',
	axis: 'pace',
	segments: [segment(0, 600, 'main', 330, 330, 2), segment(600, 900, 'main', 270, 250, 5)]
};

describe('profileRows', () => {
	it('lists every drawn segment with phase, duration, target and named zone', () => {
		const rows = profileRows(ride);
		expect(rows).toHaveLength(5);
		expect(rows[0]).toEqual({
			step: 1,
			start: 0,
			seconds: 300,
			phase: 'Warm-up',
			target: '50% → 75%',
			intensity: 75,
			zone: 'Z2 endurance',
			zoneNumber: 2
		});
		expect(rows[1]!.target).toBe('100%');
		expect(rows[1]!.zone).toBe('Z4 threshold');
	});
	it('keeps unprescribed targets and zones as --, never zero', () => {
		const free = profileRows(ride)[4]!;
		expect(free).toMatchObject({ phase: 'Cool-down', target: '--', intensity: null, zone: '--' });
	});
	it('ranks faster paces as harder', () => {
		const [easy, hard] = profileRows(run);
		expect(hard!.target).toBe('4:30 min/km → 4:10 min/km');
		expect(hard!.intensity!).toBeGreaterThan(easy!.intensity!);
	});
});

describe('sortRows', () => {
	const rows = profileRows(ride);
	it('sorts by intensity with ties in step order and missing values last', () => {
		expect(sortRows(rows, 'intensity', true).map((row) => row.step)).toEqual([2, 4, 1, 3, 5]);
		expect(sortRows(rows, 'intensity', false).map((row) => row.step)).toEqual([3, 1, 2, 4, 5]);
	});
	it('sorts by duration and zone, and back to step order', () => {
		expect(sortRows(rows, 'seconds', true)[0]!.step).toBe(5);
		expect(sortRows(rows, 'zoneNumber', false).map((row) => row.step)).toEqual([3, 1, 2, 4, 5]);
		expect(sortRows(sortRows(rows, 'seconds', true), 'step', false)).toEqual(rows);
	});
	it('keeps two missing values in step order', () => {
		const twoFree = profileRows({
			...ride,
			segments: [...ride.segments, segment(1500, 1600, 'cooldown', null, null, null)]
		});
		expect(
			sortRows(twoFree, 'zoneNumber', true)
				.slice(-2)
				.map((row) => row.step)
		).toEqual([5, 6]);
	});
	it('does not modify its input', () => {
		const copy = [...rows];
		sortRows(rows, 'seconds', true);
		expect(rows).toEqual(copy);
	});
});

describe('duration', () => {
	it('formats as a clock', () => {
		expect(duration(300)).toBe('5:00');
		expect(duration(3720)).toBe('1:02:00');
	});
});

describe('keyboardTime', () => {
	it('jumps between segment starts with the arrow keys', () => {
		expect(keyboardTime(ride, null, 'ArrowRight')).toBe(0);
		expect(keyboardTime(ride, 0, 'ArrowRight')).toBe(300);
		expect(keyboardTime(ride, 450, 'ArrowRight')).toBe(600);
		expect(keyboardTime(ride, 450, 'ArrowLeft')).toBe(300);
		expect(keyboardTime(ride, 0, 'ArrowLeft')).toBe(0);
		expect(keyboardTime(ride, 1080, 'ArrowRight')).toBe(1080);
	});
	it('goes to the ends with Home and End', () => {
		expect(keyboardTime(ride, 600, 'Home')).toBe(0);
		expect(keyboardTime(ride, 600, 'End')).toBe(1499);
	});
	it('moves by a twentieth of the workout when there are no segments', () => {
		const plain = { ...ride, segments: [] };
		expect(keyboardTime(plain, null, 'ArrowRight')).toBe(74);
		expect(keyboardTime(plain, 1480, 'ArrowRight')).toBe(1499);
		expect(keyboardTime(plain, 30, 'ArrowLeft')).toBe(0);
	});
	it('ignores other keys so they keep their meaning', () => {
		expect(keyboardTime(ride, 0, 'ArrowUp')).toBeNull();
		expect(keyboardTime(ride, 0, ' ')).toBeNull();
	});
});
