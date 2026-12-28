// SPDX-License-Identifier: Apache-2.0
/**
 * @file The ride clock shared by the GPS gateways: at most one fix about every second on
 * the ride's own timeline, even when the phone's clock moves. Pure; both clocks are
 * supplied by the caller, so the web and native gateways share exactly one implementation.
 */

/** Deliver at most one position per this many milliseconds, so roughly one a second. */
export const MIN_SPACING_MS = 900;

/**
 * Maps device position timestamps onto the ride's timeline. A timestamp that goes back
 * is an old position, unless the phone's clock was set back during a ride; then the
 * shift moves forward to the ride clock. Positions closer than the spacing are dropped.
 */
export function fixClock(now: () => number, phoneNow: () => number = () => Date.now()) {
	let last = -Infinity;
	let shift = 0;
	/** Milliseconds added to the phone's timestamps since its clock was set back. */
	const setBack = () => now() - phoneNow();
	return {
		/** Admit the first fix immediately after a clock correction or a new watch. */
		start() {
			if (setBack() < MIN_SPACING_MS) {
				last = -Infinity;
				shift = 0;
			}
		},
		/** The time of a position on the ride's clock, or null when too soon or old. */
		rideTime(timestamp: number): number | null {
			if (timestamp + shift <= last) {
				const current = setBack();
				// A few milliseconds of difference are only the time between two readings.
				if (current - shift >= MIN_SPACING_MS) shift = current;
			}
			const at = timestamp + shift;
			if (at - last < MIN_SPACING_MS) return null;
			last = at;
			return at;
		}
	};
}
