// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	BAILOUT_RESISTANCE,
	NO_BAILOUT,
	desiredCommand,
	shouldSend,
	trackCadence,
	type Bailout
} from './trainer-control';
import type { RunView } from './workout-run';

const ride = (state: Bailout, cadences: (number | null)[]) =>
	cadences.reduce((current, cadence) => trackCadence(current, cadence, 1), state);

describe('cadence bailout', () => {
	it('starts after three seconds under 40 rpm and ends after two at 60 rpm or more', () => {
		let state = ride(NO_BAILOUT, [85, 30, 30]);
		expect(state.active).toBe(false);
		state = ride(state, [20]);
		expect(state).toEqual({ active: true, streak: 0, sensed: true });
		state = ride(state, [55, 65]);
		expect(state.active).toBe(true);
		state = ride(state, [70]);
		expect(state.active).toBe(false);
	});

	it('resets the streak when cadence recovers in between', () => {
		expect(ride(NO_BAILOUT, [30, 30, 80, 30, 30]).active).toBe(false);
	});

	it('never decides without a cadence reading', () => {
		const state = ride(NO_BAILOUT, [null, null, null, null]);
		expect(state).toEqual(NO_BAILOUT);
		expect(ride(state, [30, null, 30, 30]).active).toBe(false);
	});
});

const base: RunView = {
	index: 0,
	count: 1,
	phase: 'main',
	remaining: 60,
	inStep: 0,
	stepSeconds: 60,
	elapsed: 0,
	total: 60,
	durations: [60],
	target: { watts: 200, percent: 100, pace: null, hr: null },
	cadence: null,
	next: null,
	bias: 100,
	erg: true,
	paused: false,
	done: false
};

describe('desiredCommand', () => {
	it('sends ERG watts, or a light resistance during a bailout', () => {
		expect(desiredCommand(base, NO_BAILOUT)).toEqual({ mode: 'erg', value: 200 });
		expect(desiredCommand(base, { active: true, streak: 0, sensed: true })).toEqual({
			mode: 'resistance',
			value: BAILOUT_RESISTANCE
		});
	});

	it('leaves the trainer alone when ERG is off, paused, done or without watts', () => {
		expect(desiredCommand({ ...base, erg: false }, NO_BAILOUT)).toBeNull();
		expect(desiredCommand({ ...base, paused: true }, NO_BAILOUT)).toBeNull();
		expect(desiredCommand({ ...base, done: true }, NO_BAILOUT)).toBeNull();
		expect(
			desiredCommand({ ...base, target: { ...base.target, watts: null } }, NO_BAILOUT)
		).toBeNull();
	});
});

describe('shouldSend', () => {
	const erg = (value: number) => ({ mode: 'erg' as const, value });
	it('sends the first command and any mode change', () => {
		expect(shouldSend(erg(200), null, null, 0)).toBe(true);
		expect(
			shouldSend({ mode: 'resistance', value: 10 }, { command: erg(200), at: 0 }, null, 1)
		).toBe(true);
	});

	it('sends ramps in 5 W steps or after 5 s, never an unchanged target', () => {
		const last = { command: erg(200), at: 0 };
		expect(shouldSend(erg(200), last, null, 60_000)).toBe(false);
		expect(shouldSend(erg(203), last, null, 1000)).toBe(false);
		expect(shouldSend(erg(205), last, null, 1000)).toBe(true);
		expect(shouldSend(erg(203), last, null, 5000)).toBe(true);
	});

	it('sends any resistance change and nothing when there is no command', () => {
		expect(
			shouldSend(
				{ mode: 'resistance', value: 12 },
				{ command: { mode: 'resistance', value: 10 }, at: 0 },
				null,
				1
			)
		).toBe(true);
		expect(shouldSend(null, null, null, 0)).toBe(false);
	});

	it('waits three seconds after a refused command before retrying', () => {
		expect(shouldSend(erg(200), null, 1000, 3999)).toBe(false);
		expect(shouldSend(erg(200), null, 1000, 4000)).toBe(true);
	});
});
