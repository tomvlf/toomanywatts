// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the plan with today's advice.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type { CoachOverviewDto } from '../dto';
import type { Clock, PlanRepository } from '../../domain/ports';
import { GetTodaysSession } from './GetTodaysSession';

/**
 * Bind the coach page query. An empty repository is a valid empty state.
 * Reading today's recommendation can append its audit, so read history last.
 */
export const GetCoachOverview =
	(repo: PlanRepository, clock: Clock, bus: EventBus, registry?: SportRegistry) =>
	async (): Promise<Result<CoachOverviewDto | null>> => {
		const latest = await repo.getLatest();
		if (!latest.ok) return err(`Cannot load the latest coaching plan: ${latest.error}`);
		if (!latest.value) return ok(null);

		const decision = await GetTodaysSession(repo, clock, bus, registry)(latest.value.id);
		if (!decision.ok) return decision;

		// These reads are not one transaction. Keep the chosen ID and detect removal mid-query.
		const currentPlan = await repo.get(latest.value.id);
		if (!currentPlan.ok) return err(`Cannot reload coaching plan: ${currentPlan.error}`);
		if (!currentPlan.value)
			return err(`Plan ${latest.value.id} was removed while its overview was loading.`);

		const audit = await repo.listAudit(currentPlan.value.id);
		if (!audit.ok) return err(`Cannot load coaching audit: ${audit.error}`);
		return ok({ plan: currentPlan.value, decision: decision.value, audit: audit.value });
	};
