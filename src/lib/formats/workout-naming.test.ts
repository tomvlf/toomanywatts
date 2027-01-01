// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { SwfWorkout } from './swf';
import {
	code,
	describeWorkout,
	flatten,
	fold,
	fullTitle,
	outlineOf,
	shortName
} from './workout-naming';

const workout = (
	content: SwfWorkout['content'],
	sport: 'cycling' | 'running' = 'cycling'
): SwfWorkout => ({
	title: 'Test',
	sport,
	content
});

const step = (
	seconds: number,
	percent: number,
	phase: 'warmup' | 'main' | 'cooldown' = 'main'
): SwfWorkout['content'][number] => ({
	type: 'section',
	phase,
	content: [
		{
			type: 'step',
			volume: { type: 'constant', quantity: 'duration', value: seconds },
			intensity: {
				type: 'constant',
				quantity: 'power',
				value: { percent, of: 'ftp' }
			}
		}
	]
});

const repeat = (
	count: number,
	seconds: number,
	percent: number,
	restSeconds: number,
	restPercent: number
): SwfWorkout['content'][number] => ({
	type: 'repeat',
	count,
	content: [
		{
			type: 'step',
			volume: { type: 'constant', quantity: 'duration', value: seconds },
			intensity: {
				type: 'constant',
				quantity: 'power',
				value: { percent, of: 'ftp' }
			}
		},
		{
			type: 'step',
			volume: { type: 'constant', quantity: 'duration', value: restSeconds },
			intensity: {
				type: 'constant',
				quantity: 'power',
				value: { percent: restPercent, of: 'ftp' }
			}
		}
	]
});

describe('flatten', () => {
	it('expands sections and repeats into flat steps', () => {
		const w = workout([
			step(300, 50, 'warmup'),
			repeat(3, 720, 90, 180, 50),
			step(300, 50, 'cooldown')
		]);
		const flat = flatten(w);
		expect(flat.length).toBeGreaterThanOrEqual(6);
		expect(flat[0]).toEqual([300, 50, 50, 'warmup']);
	});

	it('joins neighbours with the same target and phase', () => {
		const w = workout([step(300, 50), step(300, 50)]);
		const flat = flatten(w);
		expect(flat).toHaveLength(1);
		expect(flat[0][0]).toBe(600);
	});

	it('handles ramp targets', () => {
		const w = workout([
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'duration', value: 600 },
				intensity: {
					type: 'ramp',
					quantity: 'power',
					start: { percent: 50, of: 'ftp' },
					end: { percent: 90, of: 'ftp' }
				}
			}
		]);
		const flat = flatten(w);
		expect(flat[0]).toEqual([600, 50, 90, 'main']);
	});
});

describe('fold', () => {
	it('does not fold a single repeated step (size must be > 1)', () => {
		const list: [number, number, number, string | null][] = [
			[300, 50, 50, 'main'],
			[300, 50, 50, 'main'],
			[300, 50, 50, 'main']
		];
		const folded = fold(list);
		expect(folded).toHaveLength(3);
	});

	it('folds repeated blocks of multiple steps', () => {
		const list: [number, number, number, string | null][] = [
			[300, 50, 50, 'main'],
			[180, 50, 50, 'main'],
			[300, 50, 50, 'main'],
			[180, 50, 50, 'main'],
			[300, 50, 50, 'main'],
			[180, 50, 50, 'main']
		];
		const folded = fold(list);
		expect(folded).toHaveLength(1);
		expect(folded[0][0]).toBe(3);
	});
});

describe('describeWorkout', () => {
	it('names a sweet spot workout', () => {
		const w = workout([
			step(600, 50, 'warmup'),
			repeat(3, 720, 90, 180, 50),
			step(600, 50, 'cooldown')
		]);
		const flat = flatten(w);
		const [name, shape, seconds, count] = describeWorkout(flat, {
			sport: 'ride',
			emphasis: 'sweetspot'
		});
		expect(name).toBe('3 × 12 min');
		expect(shape).toBe('long');
		expect(seconds).toBe(720);
		expect(count).toBe(3);
	});

	it('names a burst workout', () => {
		const w = workout([
			step(300, 50, 'warmup'),
			repeat(12, 30, 115, 30, 50),
			step(300, 50, 'cooldown')
		]);
		const flat = flatten(w);
		const [name, shape, seconds, count] = describeWorkout(flat, {
			sport: 'ride',
			emphasis: 'vo2'
		});
		expect(name).toBe('12 × 30/30 s');
		expect(shape).toBe('burst');
		expect(seconds).toBe(30);
		expect(count).toBe(12);
	});

	it('names a steady workout', () => {
		const w = workout([step(3600, 68)]);
		const flat = flatten(w);
		const [name, shape] = describeWorkout(flat, { sport: 'ride', emphasis: 'endurance' });
		expect(name).toBe('Steady');
		expect(shape).toBe('steady');
	});

	it('names a test workout', () => {
		const w = workout([step(1200, 50), step(1200, 95)]);
		const flat = flatten(w);
		const [, shape] = describeWorkout(flat, { sport: 'ride', emphasis: 'test' });
		expect(shape).toBe('test');
	});
});

describe('code', () => {
	it('encodes a flat step list', () => {
		const list: [number, number, number, string | null][] = [
			[300, 50, 50, 'main'],
			[720, 90, 90, 'main'],
			[300, 50, 50, 'main']
		];
		expect(code(list)).toBe('300@50 720@90 300@50');
	});

	it('encodes ramps with ~', () => {
		const list: [number, number, number, string | null][] = [[300, 50, 75, 'main']];
		expect(code(list)).toBe('300@50~75');
	});
});

describe('outlineOf', () => {
	it('produces a round-trippable outline', () => {
		const w = workout([
			step(600, 50, 'warmup'),
			repeat(3, 720, 90, 180, 50),
			step(600, 50, 'cooldown')
		]);
		const outline = outlineOf(w);
		expect(outline).toBeTruthy();
		expect(outline).toContain('720@90');
	});
});

describe('shortName', () => {
	it('returns name, shape, effort seconds and count', () => {
		const w = workout([
			step(600, 50, 'warmup'),
			repeat(3, 720, 90, 180, 50),
			step(600, 50, 'cooldown')
		]);
		const result = shortName(w, 'sweetspot');
		expect(result.name).toBe('3 × 12 min');
		expect(result.shape).toBe('long');
		expect(result.effortSeconds).toBe(720);
		expect(result.efforts).toBe(3);
	});
});

describe('fullTitle', () => {
	it('builds a complete title from emphasis and short name', () => {
		expect(fullTitle('3 × 12 min', 'ride', 'sweetspot')).toBe('Sweet spot 3 × 12 min');
		expect(fullTitle('Steady + 5 × 1 min', 'ride', 'endurance')).toBe(
			'Endurance steady + 5 × 1 min'
		);
	});

	it('returns the short name for runs and tests', () => {
		expect(fullTitle('Cruise intervals 3 × 8 min', 'run', 'tempo')).toBe(
			'Cruise intervals 3 × 8 min'
		);
		expect(fullTitle('Ramp test', 'ride', 'test')).toBe('Ramp test');
		expect(fullTitle('3 × 12 min', 'row', 'threshold')).toBe('Threshold 3 × 12 min');
		expect(fullTitle('10 × 100 m', 'swim', 'threshold')).toBe('10 × 100 m');
	});
});
