// SPDX-License-Identifier: Apache-2.0
/**
 * @file The real clock. Tests use one they can move by hand.
 */

import type { DeviceClock } from '../../domain/ports';
/** The real clock and timers behind DeviceClock in production; tests use a fake one. */
export const browserClock: DeviceClock = {
	/** Timestamp samples and saved connections in Unix milliseconds. */
	now: () => Date.now(),
	/** Back retries, simulated samples and command deadlines with a cancellable one-shot timer. */
	after(ms, run) {
		const timer = setTimeout(run, ms);
		return () => clearTimeout(timer);
	}
};
