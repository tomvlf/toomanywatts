// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "is there a session to start today?" for the Train button.
 */

import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
import { hours } from '$lib/shared-kernel/format';
import { sportId } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';

/** Today's session as the Train sheet offers it. */
export type TrainToday = Readonly<{
	/** The workout and its length. */
	line: string;
	/** The plan it belongs to. */
	planId: ID;
	/** The planned session. */
	plannedSessionId: ID;
	/** The swim to read at the pool; null for a sport the app records. */
	swimId: ID | null;
}>;

/**
 * What the Train sheet says about today, from the coach's decision; null on a day without a
 * session to start, and for a session the coach holds back. A workout without a readable name is
 * still offered: the start screen says what is wrong with it.
 */
export function trainToday(
	decision: CoachDecision | null,
	workoutName: string | null
): TrainToday | null {
	const session = decision?.session;
	if (!session?.workoutId || session.status !== 'planned') return null;
	// The length stays on one line where the row wraps.
	const length = hours(session.minutes).replaceAll(' ', '\u00a0');
	return {
		line: [workoutName, length].filter(Boolean).join(', '),
		planId: decision!.planId,
		plannedSessionId: session.id,
		swimId: sportId(session.sport) === 'swim' ? session.workoutId : null
	};
}
