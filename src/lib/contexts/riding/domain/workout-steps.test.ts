// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { RunStep } from './workout-run';
import { stepRoles } from './workout-steps';

const step = (
	phase: RunStep['phase'],
	watts: number | null,
	to: number | null = watts,
	percent: number | null = null
): RunStep => ({
	phase,
	seconds: 600,
	from: { watts, percent, pace: null, hr: null },
	to: { watts: to, percent, pace: null, hr: null },
	cadence: null
});

describe('stepRoles', () => {
	it('names warm-up, work, recovery and cool-down by their section', () => {
		const phases = ['warmup', 'main', 'main', 'main', 'cooldown'] as const;
		const watts = [120, 252, 135, 252, 120];
		expect(stepRoles(watts.map((value, i) => step(phases[i]!, value)))).toEqual([
			{ kind: 'warmup', interval: null },
			{ kind: 'work', interval: 1 },
			{ kind: 'easy', interval: null },
			{ kind: 'work', interval: 2 },
			{ kind: 'cooldown', interval: null }
		]);
	});

	it('works them out for a plain list of steps', () => {
		const watts = [120, 252, 135, 252, 120];
		expect(stepRoles(watts.map((value) => step('main', value)))).toEqual([
			{ kind: 'warmup', interval: null },
			{ kind: 'work', interval: 1 },
			{ kind: 'easy', interval: null },
			{ kind: 'work', interval: 2 },
			{ kind: 'cooldown', interval: null }
		]);
	});

	it('calls one steady effort all work, and returns null without steps', () => {
		expect(stepRoles([step('main', 180), step('main', 180)])).toEqual([
			{ kind: 'work', interval: 1 },
			{ kind: 'work', interval: 2 }
		]);
		expect(stepRoles(null)).toBeNull();
	});

	it('numbers the intervals over the easy steps between them', () => {
		const roles = stepRoles([
			step('warmup', 100),
			step('main', 250),
			step('main', 120),
			step('main', 260),
			step('main', 130),
			step('main', 270),
			step('cooldown', 100)
		]);
		expect(roles?.map(({ kind, interval }) => [kind, interval])).toEqual([
			['warmup', null],
			['work', 1],
			['easy', null],
			['work', 2],
			['easy', null],
			['work', 3],
			['cooldown', null]
		]);
	});

	it('judges a ramp by the middle of its ends and percents without watts', () => {
		// The ramp's middle (200) is work against the 150 step; its start alone (100) would not be.
		const ramp = step('main', 100, 300);
		expect(
			stepRoles([step('warmup', 50), ramp, step('main', 150), step('cooldown', 50)])?.map(
				({ kind }) => kind
			)
		).toEqual(['warmup', 'work', 'easy', 'cooldown']);
		const percent = (value: number) => step('main', null, null, value);
		expect(
			stepRoles([step('warmup', 50), percent(95), percent(60), step('cooldown', 50)])?.map(
				({ kind }) => kind
			)
		).toEqual(['warmup', 'work', 'easy', 'cooldown']);
	});

	it('treats a main set within 15% as steady, and marks steps without a step unknown', () => {
		const steady = stepRoles([step('main', 200), step('main', 220)]);
		expect(steady?.every(({ kind }) => kind === 'work')).toBe(true);
		const missing = stepRoles([step('main', 250), null, step('main', 250)]);
		expect(missing?.map(({ kind }) => kind)).toEqual(['work', 'unknown', 'work']);
	});

	it('keeps a warm-up section out of the work even when it is the hardest step', () => {
		const roles = stepRoles([step('warmup', 300), step('main', 200), step('cooldown', 300)]);
		expect(roles?.map(({ kind }) => kind)).toEqual(['warmup', 'work', 'cooldown']);
	});
});
