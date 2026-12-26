// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides when the athlete stands still, at a traffic light for example.
 */

import type { SportDescriptor } from '$lib/shared-kernel/sports';

/** Five sustained seconds below the descriptor's threshold pause the track. */
export const AUTOPAUSE_DWELL_MS = 5000;

/** Per-session stop detector; one instance holds the dwell across the whole track. */
export interface AutoPause {
	/** Apply one fix's speed decision at time `at`; unknown speed cannot prove a stop. */
	decide(at: number, speedMps: number | null): boolean;
	/** A GPS gap clears the accumulated dwell; the last decision stands until disproven. */
	reset(): void;
}

/** Pause after sustained near-zero speed, judged against the sport's own threshold. */
export function autoPause(sport: Pick<SportDescriptor, 'autoPauseSpeed'>): AutoPause {
	let belowSince: number | undefined;
	let paused = false;
	return {
		/** True when the ride counts as paused at this moment; an unknown speed changes nothing. */
		decide(at, speedMps) {
			// Unknown speed cannot prove a stop. Count elapsed milliseconds, not GPS packets.
			if (speedMps === null) {
				belowSince = undefined;
				return paused;
			}
			if (speedMps >= sport.autoPauseSpeed) {
				paused = false;
				belowSince = undefined;
				return paused;
			}
			belowSince ??= at;
			paused = at - belowSince >= AUTOPAUSE_DWELL_MS;
			return paused;
		},
		/** Forgets what came before. */
		reset() {
			belowSince = undefined;
		}
	};
}
