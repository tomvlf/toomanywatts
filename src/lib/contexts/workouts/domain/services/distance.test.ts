// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { getSport } from '$lib/shared-kernel/sports';
import type { CatalogEntry, Workout } from '../model';
import {
	catalogMetrics,
	distanceStepSeconds,
	distanceWorkoutName,
	workoutMetrics
} from './distance';
import { validateStep } from './targets';

const swim = (steps: Workout['steps']): Workout => ({
	id: 'swim-test',
	name: 'Swim test',
	sport: 'swim',
	steps
});

describe('distance workout metrics', () => {
	it('uses distance, relative CSS speed and rest without inventing a pace', () => {
		const step = { metres: 100, percent: 50, restSeconds: 20 } as const;
		expect(distanceStepSeconds(step, 1000)).toBe(200);
		expect(distanceStepSeconds(step, 2000)).toBe(400);
		expect(distanceStepSeconds(step, null)).toBeNull();
		const metrics = workoutMetrics(swim([step]), 1000);
		expect(metrics.minutes).toBeCloseTo(220 / 60);
		expect(metrics.tss).toBeCloseTo((0.5 ** 2 * 100) / 36);
		expect(workoutMetrics(swim([step]))).toEqual({ minutes: null, tss: null });
	});

	it('takes longer and scores more for a slower swimmer at the same relative effort', () => {
		const workout = swim(
			Array.from({ length: 10 }, () => ({ metres: 100, percent: 100, restSeconds: 20 }))
		);
		const fast = workoutMetrics(workout, 1000);
		const slow = workoutMetrics(workout, 2000);
		expect(fast.minutes).toBeCloseTo(20);
		expect(slow.minutes).toBeCloseTo(36.6667, 3);
		expect(fast.tss).toBeCloseTo(27.7778, 3);
		expect(slow.tss).toBeCloseTo(55.5556, 3);
		expect(slow.minutes!).toBeGreaterThan(fast.minutes!);
	});

	it('scores timed swims without CSS and leaves rest out of distance load', () => {
		expect(workoutMetrics(swim([{ minutes: 60, percent: 75 }]))).toEqual({
			minutes: 60,
			tss: 42.1875
		});
		const entry: Pick<CatalogEntry, 'durationMin' | 'tssAtFtp' | 'distance'> = {
			durationMin: null,
			tssAtFtp: null,
			distance: { timeNumerator: 1000, loadNumerator: 1000, restSeconds: 200 }
		};
		expect(catalogMetrics(entry, 1000).minutes).toBeCloseTo(20);
		expect(catalogMetrics(entry, 1000).tss).toBeCloseTo(27.7778, 3);
		expect(catalogMetrics(entry, null)).toEqual({ minutes: null, tss: null });
	});

	it('names repeated distance sets and rejects distance for ride and run', () => {
		expect(
			distanceWorkoutName([
				{ metres: 100, percent: 90 },
				{ metres: 100, percent: 90 }
			])
		).toBe('2 × 100 m');
		for (const id of ['ride', 'run'] as const) {
			const sport = getSport(id);
			expect(sport.ok && validateStep({ metres: 100, percent: 80 }, sport.value).ok).toBe(false);
		}
	});
});

describe('workouts with missing or mixed parts', () => {
	it('knows no time for an impossible distance or duration', () => {
		expect(distanceStepSeconds({ metres: 0, percent: 90 }, 1000)).toBeNull();
		expect(distanceStepSeconds({ metres: 100, percent: 0 }, 1000)).toBeNull();
		expect(workoutMetrics(swim([{ minutes: 0, percent: 75 }]))).toEqual({
			minutes: null,
			tss: null
		});
	});

	it('scores a swim step in a pace range with CSS, and no step by heart rate', () => {
		const pace = { minutes: 60, target: { kind: 'pace', min: 900, max: 1100 } } as const;
		expect(workoutMetrics(swim([pace]), 1000)).toEqual({ minutes: 60, tss: 100 });
		expect(workoutMetrics(swim([pace]))).toEqual({ minutes: 60, tss: null });
		const heart = { minutes: 30, target: { kind: 'hr', min: 120, max: 140 } } as const;
		expect(workoutMetrics(swim([heart]), 1000)).toEqual({ minutes: 30, tss: null });
	});

	it('knows the time of a ride but leaves its load to the catalog', () => {
		const ride = { sport: 'ride', steps: [{ minutes: 30, percent: 75 }] };
		expect(workoutMetrics(ride)).toEqual({ minutes: 30, tss: null });
	});

	it('names one distance, and nothing when the distances differ', () => {
		expect(distanceWorkoutName([{ metres: 400, percent: 90 }])).toBe('400 m');
		expect(distanceWorkoutName([{ minutes: 20, percent: 70 }])).toBeNull();
		expect(
			distanceWorkoutName([
				{ metres: 400, percent: 90 },
				{ metres: 200, percent: 90 }
			])
		).toBeNull();
	});
});

it('refuses a swim step with an impossible distance, effort or rest', () => {
	const sport = getSport('swim');
	if (!sport.ok) throw Error(sport.error);
	const check = (step: Workout['steps'][number]) => {
		const result = validateStep(step, sport.value);
		return result.ok ? 'fine' : result.error;
	};
	expect(check({ metres: 100, percent: 90 })).toBe('fine');
	expect(check({ metres: 100, percent: 90, restSeconds: 20 })).toBe('fine');
	expect(check({ metres: 99.5, percent: 90 })).toContain('whole distance');
	expect(check({ metres: 100, percent: 0 })).toContain('percentage of CSS');
	expect(check({ metres: 100, percent: 90, restSeconds: -1 })).toContain('Rest must be');
});
