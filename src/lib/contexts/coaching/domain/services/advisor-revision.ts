// SPDX-License-Identifier: Apache-2.0
import type { PlannedSession } from '../model';

/**
 * A session the AI advisor changed for the athlete (`RevisePlan`). Automatic replanning
 * keeps it as saved: a recalculation must not silently undo a change that was asked for.
 */
export const advisorRevised = (session: PlannedSession): boolean =>
	session.appliedRules.some((rule) => rule.id === 'ai-revision');
