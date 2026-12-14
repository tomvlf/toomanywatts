// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { WorkoutProfileDto } from '../../application/queries/workout-profile';
import { keyboardTime } from './profile-table';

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
