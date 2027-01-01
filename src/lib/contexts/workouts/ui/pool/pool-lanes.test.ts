// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { WorkoutStep } from '../../application/dto';
import { poolLanes, poolMetres, poolSize } from './pool-lanes';

const metres = (far: number, percent: number, restSeconds?: number): WorkoutStep =>
	({ metres: far, percent, ...(restSeconds ? { restSeconds } : {}) }) as WorkoutStep;
const lanes = (steps: WorkoutStep[], pace: number | null = 1000, targets: string[] = []) =>
	poolLanes({ steps, targets }, pace);

describe('the lanes of the pool page', () => {
	it('shows how far, how fast and the rest, with easy ends in words', () => {
		expect(
			lanes([metres(500, 75), metres(400, 100, 45), metres(1400, 80, 75), metres(300, 75)])
		).toEqual([
			{ far: '500 m', pace: 'Warm-up', rest: '' },
			{ far: '400 m', pace: '1:40 /100 m', rest: '45 s rest' },
			{ far: '1,400 m', pace: '2:05 /100 m', rest: '1 min 15 s rest' },
			{ far: '300 m', pace: 'Easy', rest: '' }
		]);
	});

	it('gives the pace of every step when they are all as hard, or only two', () => {
		expect(lanes([metres(100, 100), metres(100, 100), metres(100, 100)])[0]!.pace).toBe(
			'1:40 /100 m'
		);
		expect(lanes([metres(400, 90), metres(200, 100)])[0]!.pace).toBe('1:51 /100 m');
	});

	it('shows the share of the threshold while that pace is unknown', () => {
		expect(lanes([metres(400, 87.5)], null)[0]!.pace).toBe('88% CSS');
	});

	it('shows a step in minutes with its own target', () => {
		const step = { minutes: 30, target: { kind: 'pace', min: 1000, max: 1100 } } as WorkoutStep;
		expect(lanes([step], 1000, ['1:40–1:50 min/100 m'])).toEqual([
			{ far: '30 min', pace: '1:40–1:50 /100 m', rest: '' }
		]);
		expect(lanes([step])[0]!.pace).toBe('--');
	});

	it('adds up the metres, or gives the time when a step is in minutes', () => {
		const swim = [metres(500, 75), metres(400, 100)];
		const timed = [{ minutes: 30, percent: 65 } as WorkoutStep];
		expect(poolMetres(swim)).toBe(900);
		expect(poolMetres(timed)).toBeNull();
		expect(poolSize({ steps: swim, minutes: null })).toBe('900 m');
		expect(poolSize({ steps: timed, minutes: 30 })).toBe('30 min');
		expect(poolSize({ steps: timed, minutes: null })).toBe('--');
	});
});
