// SPDX-License-Identifier: Apache-2.0

/**
 * Goal-based coaching composition seam (GB 0.3 / GB 1.x).
 *
 * One registration function keeps the existing composition facade small.
 * Goal-based use cases, ports and workers register here as they land in
 * fases 1–6. The mode dispatcher in the UI calls through this seam.
 *
 * Domain modules must not import sibling-context internals. UI calls
 * application use cases and queries only. Workers receive clone-safe domain
 * data and perform no storage writes or event publication.
 */

import type { PlanningMode } from '../contexts/coaching/application/dto';
import type { ID, ClockPort, Result } from '../shared-kernel/types';
import type { EventBus } from '../shared-kernel/events';
import type { AuditSource } from '../contexts/coaching/domain/model';
import type {
	GoalAvailableDay,
	GoalRequirements,
	GoalTemplate
} from '../contexts/coaching/domain/goal-model';
import type { GoalHistoryReader, GoalWorkoutCatalog } from '../contexts/coaching/domain/goal-ports';
import type { PlanRepository } from '../contexts/coaching/domain/ports';
import {
	AssessGoal,
	PreviewGoalPlan,
	GenerateGoalPlan,
	type GoalPlanPreview,
	type GoalPlanRunner
} from '../contexts/coaching/application/use-cases/GoalPlan';
import { GOAL_TEMPLATES, getGoalTemplate } from '../contexts/coaching/domain/services/goal-templates';

/** Registration surface for goal-based coaching modules. */
export type GoalCoachingRegistration = {
	/** The planning modes this registration handles. */
	modes: readonly PlanningMode[];
	/** Human-readable name for diagnostics. */
	name: string;
};

const registrations: GoalCoachingRegistration[] = [];

/**
 * Register a goal-based coaching module. Called from the composition root
 * as each fase lands. Duplicate names are rejected.
 */
export function registerGoalCoaching(registration: GoalCoachingRegistration): void {
	if (registrations.some((r) => r.name === registration.name)) {
		throw new Error(`Goal coaching module "${registration.name}" is already registered.`);
	}
	registrations.push(registration);
}

/** All registered goal-based coaching modules. Read-only. */
export function goalCoachingRegistrations(): readonly GoalCoachingRegistration[] {
	return registrations;
}

/** Whether a planning mode has a registered goal-based handler. */
export function hasGoalCoachingMode(mode: PlanningMode): boolean {
	return registrations.some((r) => r.modes.includes(mode));
}

/** Reset registrations. For tests only. */
export function resetGoalCoachingForTests(): void {
	registrations.length = 0;
}

/**
 * The goal form's input, as the CreatePlan dispatcher passes it through.
 * Structurally the same shape GoalForm.svelte builds; kept here so the
 * composition root never imports a component. The athlete chooses a template
 * explicitly by id; the goal's sport comes from that template.
 */
export type GoalPlanFormInput = Readonly<{
	goalName: string;
	templateId: string;
	goal: GoalRequirements;
	startDate: string;
	goalDate: string;
	timeZone: string;
	days: readonly GoalAvailableDay[];
	/** The plan this one replaces after a mode switch; the old plan stays saved. */
	replaces?: ID;
	/** AI-authored plans record who asked; absent on the athlete's own form. */
	source?: AuditSource;
}>;

/** The goal-based use cases and form-level commands, bound to real ports. */
export type GoalCoaching = Readonly<{
	assess: ReturnType<typeof AssessGoal>;
	/** Every owner-approved template the form offers, in stable order. */
	templates: readonly GoalTemplate[];
	/** Read-only preview: assessment plus proposed sessions. Saves nothing. */
	previewGoal: (input: GoalPlanFormInput) => Promise<Result<GoalPlanPreview>>;
	/** Generate and save a goal-based plan; returns the new plan ID. */
	createGoal: (input: GoalPlanFormInput) => Promise<Result<ID>>;
}>;

/**
 * Wire the goal-based use cases to their ports and register the module.
 * One call from the composition root keeps the facade small. The workout
 * catalog comes from the Workouts goal-catalog ACL (fase 5). The athlete
 * chooses a template explicitly by id; an unknown id fails with
 * `goal-template-unavailable`, never invented constants, and the goal's
 * sport always comes from the chosen template.
 */
export function composeGoalCoaching(deps: {
	history: GoalHistoryReader;
	catalog: GoalWorkoutCatalog;
	plans: PlanRepository;
	clock: ClockPort;
	bus: EventBus;
	newId: () => ID;
	/** Planner runner; the composition root binds the planning worker here. */
	runPlan?: GoalPlanRunner;
}): GoalCoaching {
	const assess = AssessGoal({ history: deps.history, clock: deps.clock });
	const preview = PreviewGoalPlan({
		history: deps.history,
		catalog: deps.catalog,
		clock: deps.clock,
		runPlan: deps.runPlan
	});
	const generate = GenerateGoalPlan({
		history: deps.history,
		catalog: deps.catalog,
		plans: deps.plans,
		clock: deps.clock,
		bus: deps.bus,
		runPlan: deps.runPlan
	});

	registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });

	return {
		assess,
		templates: GOAL_TEMPLATES,
		async previewGoal(input) {
			const matched = getGoalTemplate(input.templateId);
			if (!matched.ok) return matched;
			return preview({
				goal: { ...input.goal, sport: matched.value.sport },
				template: matched.value,
				startDay: input.startDate,
				goalDay: input.goalDate,
				timeZone: input.timeZone,
				days: input.days
			});
		},
		async createGoal(input) {
			const matched = getGoalTemplate(input.templateId);
			if (!matched.ok) return matched;
			return generate({
				id: deps.newId(),
				goal: { ...input.goal, sport: matched.value.sport },
				goalName: input.goalName,
				startDate: input.startDate,
				goalDate: input.goalDate,
				timeZone: input.timeZone,
				days: input.days,
				template: matched.value,
				replaces: input.replaces,
				source: input.source
			});
		}
	};
}
