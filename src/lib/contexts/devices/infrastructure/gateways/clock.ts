// SPDX-License-Identifier: Apache-2.0
/**
 * @file The real clock. Tests use one they can move by hand.
 */

import type { DeviceClock } from '../../domain/ports';

/** The ride that holds the clock: the latest time it was told, and the milliseconds added to do so. */
type Hold = { latest: number; shift: number };
/** The current ride's hold; undefined when no ride runs and the phone's own time is used. */
let held: Hold | undefined;

/** The real clock and timers behind DeviceClock in production; tests use a fake one. */
export const browserClock: DeviceClock = {
	/** Timestamp samples and saved connections in Unix milliseconds. During a ride it never goes back. */
	now() {
		const phone = Date.now();
		if (!held) return phone;
		// The phone corrected its clock backwards: carry on from the last time instead.
		if (phone + held.shift < held.latest) held.shift = held.latest - phone;
		held.latest = phone + held.shift;
		return held.latest;
	},
	/** Keeps the time moving forward for one ride, until the returned function is called. */
	hold() {
		const mine: Hold = { latest: Date.now(), shift: 0 };
		held = mine;
		return () => {
			// A ride that ended earlier must not let go of the clock of the next one.
			if (held === mine) held = undefined;
		};
	},
	/** Back retries, simulated samples and command deadlines with a cancellable one-shot timer. */
	after(ms, run) {
		const timer = setTimeout(run, ms);
		return () => clearTimeout(timer);
	}
};
