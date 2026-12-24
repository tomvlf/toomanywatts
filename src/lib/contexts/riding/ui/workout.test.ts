// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	countdownCue,
	profileBars,
	profilePosition,
	stepLength,
	targetLabel,
	workoutKey
} from './workout';
import type { RunView } from '../application/use-cases/RunWorkout';

const key = (key: string, extra: Partial<Parameters<typeof workoutKey>[0]> = {}) =>
	workoutKey({ key, altKey: false, ctrlKey: false, metaKey: false, target: null, ...extra });

describe('workoutKey', () => {
	it('maps the workout keys', () => {
		expect(
			[' ', 'ArrowRight', 'ArrowLeft', '+', '=', 'ArrowUp', 'ArrowDown', 'e', 'E'].map((k) =>
				key(k)
			)
		).toEqual(['pause', 'skip', 'back', 'extend', 'extend', 'harder', 'easier', 'erg', 'erg']);
		expect(key('x')).toBeNull();
	});

	it('ignores modifiers and typing in fields', () => {
		expect(key('ArrowUp', { ctrlKey: true })).toBeNull();
		expect(key('e', { altKey: true })).toBeNull();
		expect(key('ArrowRight', { metaKey: true })).toBeNull();
		expect(key('e', { target: { tagName: 'INPUT' } })).toBeNull();
		expect(key('ArrowUp', { target: { tagName: 'SELECT' } })).toBeNull();
	});

	it('leaves Space to a focused button but still passes arrows', () => {
		expect(key(' ', { target: { tagName: 'BUTTON' } })).toBeNull();
		expect(key('ArrowRight', { target: { tagName: 'BUTTON' } })).toBe('skip');
	});
});

const view = (index: number, remaining: number, extra: Partial<RunView> = {}): RunView => ({
	index,
	count: 3,
	phase: 'main',
	remaining,
	inStep: 60 - remaining,
	stepSeconds: 60,
	elapsed: 0,
	total: 180,
	durations: [60, 60, 60],
	target: { watts: 200, percent: 100, pace: null, hr: null },
	cadence: null,
	next: null,
	bias: 100,
	erg: true,
	paused: false,
	done: false,
	...extra
});

describe('countdownCue', () => {
	it('beeps short at 3, 2 and 1 seconds left and long on the new step', () => {
		expect(countdownCue(view(0, 5), view(0, 4))).toBeNull();
		expect(countdownCue(view(0, 4), view(0, 3))).toBe('short');
		expect(countdownCue(view(0, 2), view(0, 1))).toBe('short');
		expect(countdownCue(view(0, 1), view(1, 60))).toBe('long');
	});

	it('stays quiet without a change, when paused, done, first or going back', () => {
		expect(countdownCue(view(0, 3), view(0, 3))).toBeNull();
		expect(countdownCue(null, view(0, 3))).toBeNull();
		expect(countdownCue(view(0, 4), view(0, 3, { paused: true }))).toBeNull();
		expect(countdownCue(view(2, 1), view(2, 0, { done: true }))).toBeNull();
		expect(countdownCue(view(1, 50), view(0, 60))).toBeNull();
	});
});

describe('targetLabel', () => {
	const none = { watts: null, percent: null, pace: null, hr: null };
	it('prefers watts, then percent, pace and heart rate', () => {
		expect(targetLabel({ ...none, watts: 250, percent: 100 })).toBe('250 W');
		expect(targetLabel({ ...none, percent: 85 })).toBe('85% FTP');
		expect(targetLabel({ ...none, percent: 85 }, 'pace')).toBe('85% threshold');
		expect(targetLabel({ ...none, pace: 270 })).toBe('4:30 min/km');
		expect(targetLabel({ ...none, hr: 151.6 })).toBe('152 bpm');
	});
	it('shows -- for a step without a target', () => {
		expect(targetLabel(none)).toBe('--');
	});
});

describe('stepLength', () => {
	it('reads durations the way riders say them', () => {
		expect(stepLength(45)).toBe('45 s');
		expect(stepLength(240)).toBe('4 min');
		expect(stepLength(270)).toBe('4 min 30 s');
		expect(stepLength(3600)).toBe('1 h');
		expect(stepLength(3900)).toBe('1 h 5 min');
		expect(stepLength(-3)).toBe('0 s');
	});
});

describe('profile strip', () => {
	const none = { watts: null, percent: null, pace: null, hr: null };
	const step = (seconds: number, from: number | null, to = from) => ({
		seconds,
		phase: 'main' as const,
		from: { ...none, percent: from },
		to: { ...none, percent: to },
		cadence: null
	});

	it('lays steps out by duration with heights relative to the hardest one', () => {
		expect(profileBars([step(60, 50, 100), step(120, 200), step(60, null)])).toEqual([
			{ x0: 0, x1: 0.25, y0: 0.25, y1: 0.5 },
			{ x0: 0.25, x1: 0.75, y0: 1, y1: 1 },
			null
		]);
	});

	it('draws runs by speed so faster paces stand taller', () => {
		const pace = (seconds: number, value: number) => ({
			seconds,
			phase: 'main' as const,
			from: { ...none, pace: value },
			to: { ...none, pace: value },
			cadence: null
		});
		const [easy, fast] = profileBars([pace(60, 400), pace(60, 200)]);
		expect(easy!.y0).toBe(0.5);
		expect(fast!.y0).toBe(1);
	});

	it('draws rides by watts', () => {
		const watts = (seconds: number, value: number) => ({
			seconds,
			phase: 'main' as const,
			from: { ...none, watts: value },
			to: { ...none, watts: value },
			cadence: null
		});
		const [easy, hard] = profileBars([watts(60, 100), watts(60, 400)]);
		expect(easy!.y0).toBe(0.25);
		expect(hard!.y0).toBe(1);
	});

	it('places the marker on the prescribed time line', () => {
		const steps = [step(60, 50), step(60, 100)];
		expect(profilePosition(steps, 0, 30)).toBe(0.25);
		expect(profilePosition(steps, 1, 90)).toBe(1);
		expect(profilePosition([], 0, 0)).toBe(0);
	});
});

describe('profile zones and time axis', () => {
	const none = { watts: null, percent: null, pace: null, hr: null };
	const step = (from: number | null, to = from, watts: number | null = null) => ({
		seconds: 60,
		phase: 'main' as const,
		from: { ...none, percent: from, watts },
		to: { ...none, percent: to, watts },
		cadence: null
	});

	it('colours steps by the zone of their average % FTP, and leaves watt-only steps neutral', async () => {
		const { stepZones } = await import('./workout');
		expect(stepZones([step(50), step(50, 100), step(95), step(null, null, 250)], 'watts')).toEqual([
			1,
			2,
			4,
			null
		]);
	});

	it('labels whole minutes, at most five ticks', async () => {
		const { profileTicks } = await import('./workout');
		expect(profileTicks(0)).toEqual([]);
		expect(profileTicks(240).map((tick) => tick.label)).toEqual(['0′', '1′', '2′', '3′']);
		expect(profileTicks(3600).map((tick) => tick.label)).toEqual(['0′', '15′', '30′', '45′']);
		expect(profileTicks(3600)[2].at).toBe(0.5);
	});
});
