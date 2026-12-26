// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the model may suggest for the plan. Everything it fills in is checked here first, because a
 * model can make mistakes.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { validateTimeZone } from '$lib/shared-kernel/calendar-core';
import type {
	CreatePlanCommand,
	GoalDirectedCreatePlanCommand,
	LegacyCreatePlanCommand,
	Proposal,
	RevisePlanChange,
	RevisePlanCommand,
	ToolSchema
} from '../../domain/model';
import type { AiCommandDeps, ToolHandler } from '../../domain/ports';
import { serialize } from './advisor-tools';

/**
 * The plan tools the advisor may call once composition binds the Coaching commands. They only
 * suggest: a handler checks the command with a preview and hands it to the athlete. The write
 * follows their own button and is audited on the Coaching side with the model and tool call.
 */
export const WRITE_TOOL_SCHEMAS: readonly ToolSchema[] = [
	{
		name: 'create_plan',
		write: true,
		description:
			'Suggest a new training plan for a goal event; the athlete sees it and decides. Use only when the athlete explicitly asks for a new plan. Availability weekdays: 0 = Sunday. planningMode is required and comes from the athlete\'s explicit choice, never guessed from the goal name: "legacy" plans from availability minutes plus a periodization template; "goal-directed" plans from an owner-approved goal template (templateId) and weekdays only — no minutes, periodization or weeklyMinutes.',
		parameters: {
			type: 'object',
			properties: {
				planningMode: {
					type: 'string',
					enum: ['legacy', 'goal-directed'],
					description:
						"Required. The athlete's explicit planning mode; never infer it from the goal name."
				},
				goal: {
					type: 'object',
					properties: {
						name: { type: 'string' },
						date: { type: 'string', description: 'ISO date YYYY-MM-DD' },
						priority: { type: 'string', enum: ['A', 'B', 'C'] }
					},
					required: ['name', 'date', 'priority'],
					additionalProperties: false
				},
				templateId: {
					type: 'string',
					description:
						'Required when planningMode is "goal-directed": an owner-approved goal template id. Omit for "legacy".'
				},
				startDate: { type: 'string', description: 'ISO date YYYY-MM-DD' },
				timeZone: {
					type: 'string',
					description:
						'Required when planningMode is "goal-directed": the IANA zone the goal days belong to, e.g. "Europe/Paris". Omit for "legacy".'
				},
				availability: {
					type: 'array',
					items: {
						type: 'object',
						properties: {
							weekday: { type: 'integer', minimum: 0, maximum: 6 },
							minutes: {
								type: 'number',
								minimum: 1,
								description: 'Required for "legacy"; forbidden for "goal-directed".'
							},
							sport: { type: 'string' }
						},
						required: ['weekday'],
						additionalProperties: false
					}
				},
				periodization: {
					type: 'string',
					enum: ['linear', 'block', 'reverse-linear', 'polarized', 'pyramidal'],
					description: 'Required for "legacy"; forbidden for "goal-directed".'
				},
				weeklyMinutes: {
					type: 'number',
					minimum: 1,
					description: 'Optional for "legacy"; forbidden for "goal-directed".'
				},
				reason: { type: 'string', description: 'Why the athlete wants this plan' }
			},
			required: ['planningMode', 'goal', 'startDate', 'availability', 'reason'],
			additionalProperties: false
		}
	},
	{
		name: 'revise_plan',
		write: true,
		description:
			'Suggest a change to planned sessions; the athlete sees it and decides. Read the plan calendar first for planId, revision, session IDs and workout IDs. Only planned sessions from today on can change. Per session give workoutId (another workout), to (another day), both, or skip. If a workout is already planned on the new day, the two trade days by themselves. Put everything in one call.',
		parameters: {
			type: 'object',
			properties: {
				planId: { type: 'string' },
				expectedRevision: { type: 'integer', description: 'The plan revision you read' },
				changes: {
					type: 'array',
					items: {
						type: 'object',
						properties: {
							sessionId: { type: 'string' },
							workoutId: { type: 'string', description: 'A workout ID from list_workouts' },
							to: { type: 'string', description: 'The new day, ISO date YYYY-MM-DD' },
							skip: { type: 'boolean', description: 'true leaves this session out' }
						},
						required: ['sessionId'],
						additionalProperties: false
					}
				},
				reason: { type: 'string', description: 'Why, in one short sentence' }
			},
			required: ['planId', 'expectedRevision', 'changes', 'reason'],
			additionalProperties: false
		}
	}
];

/** The known ways to build up the weeks. */
const PERIODIZATIONS = new Set(['linear', 'block', 'reverse-linear', 'polarized', 'pyramidal']);
/** What a day looks like: 2026-12-31. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Parse a tool call's JSON arguments as an object, or report why not. */
function parseObject(args: string): Result<Record<string, unknown>> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(args);
	} catch {
		return err('Tool arguments are not valid JSON.');
	}
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
		return err('Tool arguments must be an object.');
	return ok(parsed as Record<string, unknown>);
}

/** A required text, or the reason it cannot be used. */
function text(row: Record<string, unknown>, field: string): Result<string> {
	const value = row[field];
	return typeof value === 'string' && value.trim()
		? ok(value)
		: err(`Tool argument ${field} is missing.`);
}

/** Read a create_plan command from the model's arguments. */
function createPlanCommand(row: Record<string, unknown>): Result<CreatePlanCommand> {
	const mode = text(row, 'planningMode');
	if (!mode.ok) return mode;
	if (mode.value !== 'legacy' && mode.value !== 'goal-directed')
		return err('Tool argument planningMode must be "legacy" or "goal-directed".');
	const goal = row.goal;
	if (!goal || typeof goal !== 'object' || Array.isArray(goal))
		return err('Tool argument goal is missing.');
	const goalRow = goal as Record<string, unknown>;
	const name = text(goalRow, 'name');
	if (!name.ok) return name;
	const date = text(goalRow, 'date');
	if (!date.ok) return date;
	if (!DAY.test(date.value)) return err('Tool argument goal.date must be an ISO day.');
	const priority = text(goalRow, 'priority');
	if (!priority.ok) return priority;
	if (priority.value !== 'A' && priority.value !== 'B' && priority.value !== 'C')
		return err('Tool argument goal.priority must be A, B or C.');
	const startDate = text(row, 'startDate');
	if (!startDate.ok) return startDate;
	if (!DAY.test(startDate.value)) return err('Tool argument startDate must be an ISO day.');
	const reason = text(row, 'reason');
	if (!reason.ok) return reason;
	if (!Array.isArray(row.availability) || !row.availability.length)
		return err('Tool argument availability needs at least one day.');
	const goalDirected = mode.value === 'goal-directed';
	if (goalDirected) {
		if (row.periodization !== undefined)
			return err('Tool argument periodization is only for planningMode "legacy".');
		if (row.weeklyMinutes !== undefined)
			return err('Tool argument weeklyMinutes is only for planningMode "legacy".');
	}
	const availability: { weekday: number; minutes?: number; sport?: string }[] = [];
	for (const day of row.availability) {
		if (!day || typeof day !== 'object' || Array.isArray(day))
			return err('Tool argument availability rows must be objects.');
		const weekday = (day as Record<string, unknown>).weekday;
		const minutes = (day as Record<string, unknown>).minutes;
		if (typeof weekday !== 'number' || !Number.isInteger(weekday) || weekday < 0 || weekday > 6)
			return err('Tool argument availability weekday must be 0-6.');
		const sport = (day as Record<string, unknown>).sport;
		if (sport !== undefined && typeof sport !== 'string')
			return err('Tool argument availability sport must be a string.');
		if (goalDirected) {
			if (minutes !== undefined)
				return err('Tool argument availability minutes is only for planningMode "legacy".');
			availability.push({ weekday, ...(typeof sport === 'string' ? { sport } : {}) });
			continue;
		}
		if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0)
			return err('Tool argument availability minutes must be positive.');
		availability.push({ weekday, minutes, ...(typeof sport === 'string' ? { sport } : {}) });
	}
	if (goalDirected) {
		const templateId = text(row, 'templateId');
		if (!templateId.ok)
			return err('Tool argument templateId is required when planningMode is "goal-directed".');
		const timeZone = text(row, 'timeZone');
		if (!timeZone.ok)
			return err('Tool argument timeZone is required when planningMode is "goal-directed".');
		const zone = validateTimeZone(timeZone.value);
		if (!zone.ok) return err(`Tool argument timeZone is not a known IANA zone: ${zone.error}`);
		const command: GoalDirectedCreatePlanCommand = {
			planningMode: 'goal-directed',
			goal: { name: name.value, date: date.value, priority: priority.value as 'A' | 'B' | 'C' },
			templateId: templateId.value,
			startDate: startDate.value,
			timeZone: zone.timeZone,
			availability,
			reason: reason.value
		};
		return ok(command);
	}
	const periodization = text(row, 'periodization');
	if (!periodization.ok) return periodization;
	if (!PERIODIZATIONS.has(periodization.value))
		return err('Tool argument periodization is not a known template.');
	const weeklyMinutes = row.weeklyMinutes;
	if (weeklyMinutes !== undefined && (typeof weeklyMinutes !== 'number' || weeklyMinutes <= 0))
		return err('Tool argument weeklyMinutes must be positive.');
	const command: LegacyCreatePlanCommand = {
		planningMode: 'legacy',
		goal: { name: name.value, date: date.value, priority: priority.value as 'A' | 'B' | 'C' },
		startDate: startDate.value,
		availability: availability as LegacyCreatePlanCommand['availability'],
		periodization: periodization.value as LegacyCreatePlanCommand['periodization'],
		...(typeof weeklyMinutes === 'number' ? { weeklyMinutes } : {}),
		reason: reason.value
	};
	return ok(command);
}

/** Read a revise_plan command from the model's arguments. */
function revisePlanCommand(row: Record<string, unknown>): Result<RevisePlanCommand> {
	const planId = text(row, 'planId');
	if (!planId.ok) return planId;
	const expectedRevision = row.expectedRevision;
	if (
		typeof expectedRevision !== 'number' ||
		!Number.isInteger(expectedRevision) ||
		expectedRevision < 0
	)
		return err('Tool argument expectedRevision must be a non-negative integer.');
	const reason = text(row, 'reason');
	if (!reason.ok) return reason;
	if (!Array.isArray(row.changes) || !row.changes.length)
		return err('Tool argument changes needs at least one change.');
	const changes: RevisePlanChange[] = [];
	for (const change of row.changes) {
		if (!change || typeof change !== 'object' || Array.isArray(change))
			return err('Tool argument changes rows must be objects.');
		const fields = change as Record<string, unknown>;
		const sessionId = text(fields, 'sessionId');
		if (!sessionId.ok) return sessionId;
		// Models fill in optional fields with null, an empty string or false; those mean "not this".
		const { workoutId, to, skip } = fields;
		if (workoutId != null && typeof workoutId !== 'string')
			return err('Tool argument workoutId must be a string.');
		if (to != null && to !== '' && !(typeof to === 'string' && DAY.test(to)))
			return err('Tool argument to must be an ISO day.');
		if (skip != null && typeof skip !== 'boolean')
			return err('Tool argument skip must be true or false.');
		if (!workoutId && !to && !skip)
			return err('Every change needs a workoutId, a day (to) or skip.');
		changes.push({
			sessionId: sessionId.value,
			...(workoutId && { workoutId }),
			...(to ? { to: to as string } : {}),
			...(skip && { skip })
		});
	}
	return ok({
		planId: planId.value,
		expectedRevision,
		changes,
		reason: reason.value
	});
}

/** What the model hears back, so it never tells the athlete that something was changed. */
const SUGGESTED =
	'Suggested, not saved. The athlete now sees this change with a button to accept or refuse it.';

/**
 * Handlers for the plan tools. The preview runs the coach's own rules, so an impossible change
 * comes back to the model as an error instead of reaching the athlete. The tool call id travels
 * on in the suggestion, which makes accepting it twice harmless.
 */
export function writeHandlers(
	/** Needs the two try-outs and the name of the model. */
	deps: Pick<AiCommandDeps, 'previewCreate' | 'previewRevise'> & Readonly<{ model: () => string }>
): Readonly<Record<string, ToolHandler>> {
	/**
	 * Works out a change without saving it, and hands it over as a proposal the athlete must approve.
	 */
	const suggest = async (
		preview: Promise<Result<unknown>>,
		proposal: Proposal
	): ReturnType<ToolHandler> => {
		const result = await preview;
		return result.ok
			? ok({ content: serialize({ status: SUGGESTED, preview: result.value }), proposal })
			: result;
	};
	return {
		create_plan: async (args, call) => {
			const row = parseObject(args);
			if (!row.ok) return row;
			const command = createPlanCommand(row.value);
			if (!command.ok) return command;
			return suggest(deps.previewCreate(command.value), {
				kind: 'create',
				id: call.id,
				model: deps.model(),
				command: command.value
			});
		},
		revise_plan: async (args, call) => {
			const row = parseObject(args);
			if (!row.ok) return row;
			const command = revisePlanCommand(row.value);
			if (!command.ok) return command;
			return suggest(deps.previewRevise(command.value), {
				kind: 'revise',
				id: call.id,
				model: deps.model(),
				command: command.value
			});
		}
	};
}
