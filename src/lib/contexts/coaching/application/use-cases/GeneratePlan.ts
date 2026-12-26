// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes and saves a new plan for an athlete without an event.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type { GeneratePlanInput, PlanGeneratedAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository, WorkoutCatalog } from '../../domain/ports';
import type { buildSeasonPlan } from '../../domain/services/season-planner';
import '../../domain/events';

/** Keep planning pure while letting browser composition run it off the UI thread. */
type SeasonPlanner = (
	...args: Parameters<typeof buildSeasonPlan>
) => ReturnType<typeof buildSeasonPlan> | Promise<ReturnType<typeof buildSeasonPlan>>;

/**
 * Bind the create-only planning command. Give the pure planner one clock
 * reading and a catalog snapshot, then publish only after the first revision
 * and its reasoning are stored together. Browser composition supplies a worker;
 * a failed planner Result leaves both stores untouched.
 */
export const GeneratePlan =
	(
		repo: PlanRepository,
		catalog: WorkoutCatalog,
		clock: Clock,
		bus: EventBus,
		registry?: SportRegistry,
		planSeason?: SeasonPlanner
	) =>
	async (input: GeneratePlanInput) => {
		// Fail fast on reuse; saveGenerated must still reject a concurrent create.
		const existing = await repo.get(input.id);
		if (!existing.ok) return err(`Cannot load plan: ${existing.error}`);
		if (existing.value)
			return err(`Plan ${input.id} already exists; generation will not overwrite it.`);
		const references = await catalog.list();
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		// Non-browser callers can use the pure planner; don't load it on the browser UI thread.
		const planner =
			planSeason ?? (await import('../../domain/services/season-planner')).buildSeasonPlan;
		const result = await planner(input, references.value, clock.now(), registry);
		if (!result.ok) return result;
		const plan = result.value;
		// Preserve repeated week and session reasons so the audit explains individual choices.
		const appliedRules = [
			...plan.appliedRules,
			...plan.weeks.flatMap((week) => [
				...week.appliedRules,
				...week.sessions.flatMap((session) => session.appliedRules)
			])
		];
		const audit: PlanGeneratedAuditEntry = {
			id: `${plan.id}:generated:1`,
			planId: plan.id,
			at: plan.generatedAt,
			kind: 'plan-generated',
			confidence: plan.confidence,
			explanation: [
				...(input.reason ? [`Reason: ${input.reason}`] : []),
				...appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`)
			].join('\n'),
			appliedRules,
			...(input.source ? { source: input.source } : {})
		};
		const saved = await repo.saveGenerated(plan, audit);
		if (!saved.ok) return err(`Cannot save plan and audit: ${saved.error}`);
		bus.emit('PlanGenerated', { id: plan.id, revision: plan.revision, auditId: audit.id });
		return ok(plan);
	};
