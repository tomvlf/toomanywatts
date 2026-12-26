// SPDX-License-Identifier: Apache-2.0

/**
 * Goal-based coaching composition seam (GB 0.3 / GB 1.x).
 *
 * Wires the goal-based use cases to their ports, which keeps the composition
 * facade small. The plan setup in the UI calls through this seam: an event goal is
 * planned here, a plan without an event by the legacy season planner.
 *
 * Domain modules must not import sibling-context internals. UI calls
 * application use cases and queries only. Workers receive clone-safe domain
 * data and perform no storage writes or event publication.
 */

import type { ID, ClockPort, Result } from '../shared-kernel/types';
import type { EventBus } from '../shared-kernel/events';
import type { GoalTemplate } from '../contexts/coaching/domain/goal-model';
import type { GoalHistoryReader, GoalWorkoutCatalog } from '../contexts/coaching/domain/goal-ports';
import type { PlanRepository } from '../contexts/coaching/domain/ports';
import {
	AssessGoal,
	PreviewGoalPlan,
	GenerateGoalPlan,
	type GoalPlanFormInput,
	type GoalPlanPreview,
	type GoalPlanRunner
} from '../contexts/coaching/application/use-cases/GoalPlan';
import { GOAL_TEMPLATES } from '../contexts/coaching/domain/services/goal-templates';
import { goalTemplateFor } from '../contexts/coaching/domain/services/route-goal';

/** The goal-based use cases and form-level commands, bound to real ports. */
export type GoalCoaching = Readonly<{
	/** Judges whether a goal fits the athlete's training so far. */
	assess: ReturnType<typeof AssessGoal>;
	/** Every owner-approved template the plan setup offers, in stable order. */
	templates: readonly GoalTemplate[];
	/** Read-only preview: assessment plus proposed sessions. Saves nothing. */
	previewGoal: (input: GoalPlanFormInput) => Promise<Result<GoalPlanPreview>>;
	/** Generate and save a goal-based plan; returns the new plan ID. */
	createGoal: (input: GoalPlanFormInput) => Promise<Result<ID>>;
}>;

/**
 * Wire the goal-based use cases to their ports. The workout
 * catalog comes from the Workouts goal-catalog ACL. The athlete
 * chooses a template explicitly by id; an unknown id fails with
 * `goal-template-unavailable`, never invented constants, and the goal's
 * sport always comes from the chosen template. A road of the athlete's own
 * brings its numbers along instead.
 */
export function composeGoalCoaching(deps: {
	/** Reads what the athlete did before. */
	history: GoalHistoryReader;
	/** The workouts a plan can choose from. */
	catalog: GoalWorkoutCatalog;
	/** Where the plan is saved. */
	plans: PlanRepository;
	/** The current time. */
	clock: ClockPort;
	/** Announces that a plan was made. */
	bus: EventBus;
	/** Makes a new unique name. */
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

	return {
		assess,
		templates: GOAL_TEMPLATES,
		/** Shows what a goal plan would look like; nothing is saved. */
		async previewGoal(input) {
			const matched = goalTemplateFor({
				goalTemplateId: input.templateId,
				goalRoute: input.route
			});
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
		/** Makes a goal plan and saves it. */
		async createGoal(input) {
			const matched = goalTemplateFor({
				goalTemplateId: input.templateId,
				goalRoute: input.route
			});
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
				...(input.route ? { route: input.route } : {}),
				replaces: input.replaces,
				source: input.source
			});
		}
	};
}
