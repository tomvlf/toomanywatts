// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { fixClock, MIN_SPACING_MS } from './fix-clock';

/** Two manually advanced clocks: the ride's and the phone's. */
function clocks() {
	const state = { ride: 0, phone: 0 };
	return {
		state,
		clock: fixClock(() => state.ride, () => state.phone)
	};
}

describe('fixClock', () => {
	it('throttles a burst to roughly one fix a second', () => {
		const { clock } = clocks();
		clock.start();
		expect(clock.rideTime(0)).toBe(0);
		expect(clock.rideTime(100)).toBeNull();
		expect(clock.rideTime(MIN_SPACING_MS - 1)).toBeNull();
		expect(clock.rideTime(MIN_SPACING_MS)).toBe(MIN_SPACING_MS);
	});

	it('drops an old position when the phone clock did not move', () => {
		const { clock, state } = clocks();
		clock.start();
		expect(clock.rideTime(1000)).toBe(1000);
		state.ride = state.phone = 2000;
		expect(clock.rideTime(500)).toBeNull();
		expect(clock.rideTime(2000)).toBe(2000);
	});

	it('keeps the ride timeline increasing when the phone clock jumps back', () => {
		const { clock, state } = clocks();
		state.ride = state.phone = 10_000;
		clock.start();
		expect(clock.rideTime(10_000)).toBe(10_000);
		// The phone's clock is an hour earlier from here on.
		state.phone -= 3_600_000;
		const times: number[] = [];
		for (let second = 1; second <= 3; second++) {
			state.ride += 1000;
			state.phone += 1000;
			const at = clock.rideTime(10_000 - 3_600_000 + second * 1000);
			if (at !== null) times.push(at);
		}
		expect(times.length).toBeGreaterThanOrEqual(2);
		expect(times.every((time, i) => !i || time > times[i - 1])).toBe(true);
		expect(times[0]).toBeGreaterThan(10_000);
	});

	it('continues the ride timeline across a pause when the phone clock was corrected', () => {
		const { clock, state } = clocks();
		state.ride = state.phone = 10_000;
		clock.start();
		expect(clock.rideTime(10_000)).toBe(10_000);
		// The phone was set back; a new watch must go on from the position before the
		// pause, so start() keeps the previous timeline instead of resetting it.
		state.phone -= 3_600_000;
		state.ride += 1000;
		state.phone += 1000;
		clock.start();
		expect(clock.rideTime(10_000 - 3_600_000 + 2000)).toBe(12_000);
		expect(clock.rideTime(10_000 - 3_600_000 + 3000)).toBe(13_000);
	});

	it('admits the first fix of a new watch immediately, then throttles again', () => {
		const { clock } = clocks();
		clock.start();
		expect(clock.rideTime(1000)).toBe(1000);
		// No clock correction: a new watch resets the spacing and admits its first fix.
		clock.start();
		expect(clock.rideTime(1100)).toBe(1100);
		expect(clock.rideTime(1200)).toBeNull();
		expect(clock.rideTime(2000)).toBe(2000);
	});
});
