// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the recent training it needs to make a plan.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { ReadCoachingPlanningHistory } from '$lib/contexts/analysis/application/queries/coaching-planning-history';
import type { PlanningHistoryReader } from '../../domain/ports';

/** Give composition a training-history lookup backed only by the public Analysis query. */
export const analysisPlanningHistoryReader = (
	readHistory: ReadCoachingPlanningHistory
): PlanningHistoryReader => ({
	/** Keep Analysis's assessment intact and identify its errors for reporting. */
	async get() {
		const result = await readHistory();
		if (!result.ok) return err(`Analysis could not read training history: ${result.error}`);
		return ok(result.value.map((entry) => ({ ...entry })));
	}
});
