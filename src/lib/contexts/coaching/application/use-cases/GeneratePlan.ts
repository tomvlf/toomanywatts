import { err, ok } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type { GeneratePlanInput, PlanGeneratedAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository, WorkoutCatalog } from '../../domain/ports';
import { buildSeasonPlan } from '../../domain/services/season-planner';
import '../../domain/events';

export const GeneratePlan =
	(
		repo: PlanRepository,
		catalog: WorkoutCatalog,
		clock: Clock,
		bus: EventBus,
		registry?: SportRegistry
	) =>
	async (input: GeneratePlanInput) => {
		const existing = await repo.get(input.id);
		if (!existing.ok) return err(`Cannot load plan: ${existing.error}`);
		if (existing.value)
			return err(`Plan ${input.id} already exists; generation will not overwrite it.`);
		const references = await catalog.list();
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		const result = buildSeasonPlan(input, references.value, clock.now(), registry);
		if (!result.ok) return result;
		const plan = result.value;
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
			explanation: appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`).join('\n'),
			appliedRules
		};
		const saved = await repo.saveGenerated(plan, audit);
		if (!saved.ok) return err(`Cannot save plan and audit: ${saved.error}`);
		bus.emit('PlanGenerated', { id: plan.id, revision: plan.revision, auditId: audit.id });
		return ok(plan);
	};
