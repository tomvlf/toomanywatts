// SPDX-License-Identifier: Apache-2.0
import type { DeviceClock } from '../../domain/ports';
export const browserClock: DeviceClock = {
	/** Timestamp samples and saved connections in Unix milliseconds. */
	now: () => Date.now(),
	/** Back retries, simulated samples and command deadlines with a cancellable one-shot timer. */
	after(ms, run) {
		const timer = setTimeout(run, ms);
		return () => clearTimeout(timer);
	}
};
