// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the history it needs for a goal plan.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { ReadGoalHistory } from '$lib/contexts/analysis/application/queries/goal-history';
import type { GoalHistoryReader } from '../../domain/goal-ports';

/**
 * Goal-history ACL (GB 2.2). Backed only by Analysis's public goal-history
 * query — never a sibling's internals. The 28-day PlanningHistoryReader for
 * legacy planning stays unchanged.
 */
export const analysisGoalHistoryReader = (readHistory: ReadGoalHistory): GoalHistoryReader => ({
	/** What the athlete trained before, up to the given day. */
	async get(timeZone: string, asOfDay: string) {
		const result = await readHistory(timeZone, asOfDay);
		if (!result.ok) return err(`Analysis could not read goal history: ${result.error}`);
		return ok(result.value.map((entry) => ({ ...entry })));
	}
});
