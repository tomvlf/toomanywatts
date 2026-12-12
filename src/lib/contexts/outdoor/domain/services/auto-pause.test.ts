// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { autoPause } from './auto-pause';

it('pauses after five sustained seconds below the sport threshold', () => {
	const ride = autoPause({ autoPauseSpeed: 1 });
	expect(ride.decide(0, 0.5)).toBe(false);
	expect(ride.decide(4999, 0.5)).toBe(false);
	expect(ride.decide(5000, 0.5)).toBe(true);
	expect(ride.decide(6000, 0.5)).toBe(true);
	expect(ride.decide(7000, 2)).toBe(false);
});

it('keeps the last decision when speed is unknown and resets dwell on gaps', () => {
	const run = autoPause({ autoPauseSpeed: 0.5 });
	expect(run.decide(0, 1)).toBe(false);
	expect(run.decide(1000, 0.1)).toBe(false);
	run.reset();
	// The dwell restarts; a gap did not silently unpause or pause the athlete.
	expect(run.decide(10_000, 0.1)).toBe(false);
	expect(run.decide(13_000, 0.1)).toBe(false);
	// Unknown speed cannot prove a stop: the decision stands and the dwell is cleared.
	expect(run.decide(13_500, null)).toBe(false);
	expect(run.decide(14_000, 0.1)).toBe(false);
	expect(run.decide(19_000, 0.1)).toBe(true);
});

it('applies each sport its own threshold', () => {
	const walk = autoPause({ autoPauseSpeed: 0.2 });
	expect(walk.decide(0, 0.4)).toBe(false);
	const run = autoPause({ autoPauseSpeed: 0.8 });
	expect(run.decide(0, 0.4)).toBe(false);
	expect(run.decide(5000, 0.4)).toBe(true);
});
