// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the plan the athlete asked the AI coach for, with the same planner as the plan setup.
 */

import type { CreatePlanCommand } from '../contexts/ai-chat/domain/model';
import type { GeneratePlanInput } from '../contexts/coaching/domain/model';
import { getGoalTemplate } from '../contexts/coaching/domain/services/goal-templates';
import { sportId } from '../shared-kernel/sports';
import { err, type Result } from '../shared-kernel/types';
import type { GoalPlanFormInput } from '../contexts/coaching/application/dto';

/**
 * Map the explicit AI planning mode to the existing legacy or goal-directed
 * creation port. The mode is required on the command and never inferred from
 * the goal name; goal-directed creation resolves the athlete's chosen
 * owner-approved template and fails with `goal-template-unavailable` for an
 * unknown id. Every AI write records its source (model and tool call) in the
 * Coaching audit.
 */
export function createPlanFromAi<A, B>(
	command: CreatePlanCommand,
	toolCallId: string,
	model: string,
	deps: Readonly<{
		/** Makes a season plan without an event. */
		generatePlan: (input: GeneratePlanInput) => Promise<Result<A>>;
		/** Makes a plan towards an event. */
		createGoalPlan: (input: GoalPlanFormInput) => Promise<Result<B>>;
	}>
): Promise<Result<A | B>> {
	const source = { kind: 'ai' as const, model, toolCallId };
	if (command.planningMode === 'goal-directed') {
		const template = getGoalTemplate(command.templateId);
		if (!template.ok) return Promise.resolve(err(template.error));
		return deps.createGoalPlan({
			goalName: command.goal.name,
			templateId: command.templateId,
			// The goal's sport always comes from the chosen template.
			goal: { sport: template.value.sport },
			startDate: command.startDate,
			goalDate: command.goal.date,
			timeZone: command.timeZone,
			days: command.availability.map((day) => ({
				weekday: day.weekday,
				...(day.sport ? { sport: sportId(day.sport) } : {})
			})),
			source
		});
	}
	return deps.generatePlan({
		id: `ai-plan-${toolCallId}`,
		reason: command.reason,
		source,
		goal: {
			id: `ai-goal-${toolCallId}`,
			name: command.goal.name,
			date: command.goal.date,
			priority: command.goal.priority
		},
		startDate: command.startDate,
		availability: command.availability.map((day) => ({
			weekday: day.weekday,
			minutes: day.minutes,
			...(day.sport ? { sport: sportId(day.sport) } : {})
		})),
		...(command.weeklyMinutes !== undefined ? { weeklyMinutes: command.weeklyMinutes } : {}),
		periodization: command.periodization,
		// Replaced by fresh history inside generatePlan; a placeholder never wins.
		evidence: {
			asOf: null,
			sufficiency: 'missing',
			ftpWatts: null,
			recentWeeklyMinutes: null,
			recentWeeklyTss: null,
			longestSessionMinutes: null
		}
	});
}
