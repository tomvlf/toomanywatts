// SPDX-License-Identifier: Apache-2.0
/**
 * @file Says when an activity was much shorter or longer than planned.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { AppliedRule } from '../model';

/** Explain duration deviations without inferring load or changing the prescription. */
export function durationDeviation(
	sessionId: ID,
	plannedMinutes: number,
	actualMinutes: number | null
): AppliedRule | null {
	if (actualMinutes === null || actualMinutes === plannedMinutes) return null;
	if (actualMinutes < plannedMinutes)
		return {
			id: 'session-short',
			explanation: `Recorded duration for ${sessionId} was shorter than planned; do not add make-up duration.`
		};
	return {
		id: 'session-over',
		explanation: `Recorded duration for ${sessionId} exceeded planned duration; preserve recovery and evaluate measured load before adding any work.`
	};
}
