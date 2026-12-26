// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the calendar the recorded activities.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import type { DoneActivity } from '../../domain/model';
import type { DoneActivityReader } from '../../domain/ports';

/**
 * Give the plan calendar the saved activities through Analysis's public activity list only.
 * An activity without a start time has no calendar day and is left out, not guessed.
 */
export const analysisActivityReader = (
	readActivities: () => Promise<Result<ActivityListItemDto[]>>,
	dayOf: (time: number) => string
): DoneActivityReader => ({
	/** The activities that were done, in the coach's own words. */
	async list() {
		const result = await readActivities();
		if (!result.ok) return err(`Analysis could not list activities: ${result.error}`);
		return ok(
			result.value.flatMap((item): DoneActivity[] =>
				item.recordedAt == null
					? []
					: [
							{
								id: item.id,
								sport: item.sport,
								day: dayOf(item.recordedAt),
								durationMinutes: item.durationMinutes,
								tss: item.tss,
								simulated: item.simulated,
								name: item.name
							}
						]
			)
		);
	}
});
