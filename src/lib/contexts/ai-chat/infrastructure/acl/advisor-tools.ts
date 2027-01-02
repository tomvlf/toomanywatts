// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the model may read on this device, and how it is read. The app decides what is sent; the
 * model can only ask.
 */

import { addDaysToCalendarDay } from '$lib/shared-kernel/calendar-core';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { EFFORT_NAMES, type Effort } from '$lib/shared-kernel/effort';
import { formatDate } from '$lib/shared-kernel/format';
import { unitWords } from '$lib/shared-kernel/locale';
import { getSport, sportId, SPORTS } from '$lib/shared-kernel/sports';
import type { AttachmentRef, Sent, ToolSchema } from '../../domain/model';
import type {
	AttachmentDeps,
	AttachmentReader,
	InspectDeps,
	ToolHandler,
	WorkoutWish
} from '../../domain/ports';

/** Serialize a DTO as JSON for the model; request size is bounded only by the provider. */
export function serialize(value: unknown): string {
	return JSON.stringify(value) ?? 'null';
}

/** Parse a tool call's JSON arguments and require the named string fields. */
function parseArgs(args: string, required: readonly string[]): Result<Record<string, string>> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(args);
	} catch {
		return err('Tool arguments are not valid JSON.');
	}
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
		return err('Tool arguments must be an object.');
	const row = parsed as Record<string, unknown>;
	for (const field of required) {
		if (typeof row[field] !== 'string' || !(row[field] as string).trim())
			return err(`Tool argument ${field} is missing.`);
	}
	return ok(row as Record<string, string>);
}

/** The read-only tools the advisor may call. */
export const INSPECT_TOOL_SCHEMAS: readonly ToolSchema[] = [
	{
		name: 'get_plan_calendar',
		description:
			'Read the coaching plan calendar between two ISO dates (YYYY-MM-DD), at most one year apart: planned sessions, done activities and the goal per day.',
		parameters: {
			type: 'object',
			properties: { from: { type: 'string' }, to: { type: 'string' } },
			required: ['from', 'to'],
			additionalProperties: false
		}
	},
	{
		name: 'list_workouts',
		description:
			'List up to 12 workouts of one sport (for example ride or run) closest to the length and effort you ask for: stable workout IDs with titles, minutes and load.',
		parameters: {
			type: 'object',
			properties: {
				sport: { type: 'string' },
				minutes: { type: 'number', minimum: 1 },
				effort: { type: 'string', enum: Object.keys(EFFORT_NAMES) }
			},
			required: ['sport'],
			additionalProperties: false
		}
	},
	{
		name: 'list_goal_templates',
		description:
			'List the goal templates a goal-directed plan can be made from: template IDs with names and sports.',
		parameters: { type: 'object', properties: {}, additionalProperties: false }
	},
	{
		name: 'get_activity_summary',
		description: 'Read one saved activity summary by its ID; no sample streams.',
		parameters: {
			type: 'object',
			properties: { activityId: { type: 'string' } },
			required: ['activityId'],
			additionalProperties: false
		}
	},
	{
		name: 'get_planning_history',
		description:
			'Read the saved planning evidence: the recent training history summary the coach plans from.',
		parameters: { type: 'object', properties: {}, additionalProperties: false }
	}
];

/** A day in words; anything else stays as it is. */
const day = (value: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value, 'day') : value;

/**
 * Handlers for the inspect tools; every result is serialized before it goes back to the model,
 * and names in the athlete's words what was sent.
 */
export function inspectHandlers(deps: InspectDeps): Readonly<Record<string, ToolHandler>> {
	/** Turns what was read into the text sent to the AI, with the note of what was sent. */
	const answer = async (read: Promise<Result<unknown>>, sent: Sent): ReturnType<ToolHandler> => {
		const result = await read;
		return result.ok ? ok({ content: serialize(result.value), sent }) : result;
	};
	return {
		get_plan_calendar: async (args) => {
			const parsed = parseArgs(args, ['from', 'to']);
			if (!parsed.ok) return parsed;
			const { from, to } = parsed.value;
			return answer(deps.planCalendar(from!, to!), {
				name: 'Your calendar',
				detail: `${day(from!)} ${unitWords().to} ${day(to!)}`
			});
		},
		list_workouts: async (args) => {
			const parsed = parseArgs(args, ['sport']);
			if (!parsed.ok) return parsed;
			const sport = getSport(sportId(parsed.value.sport), SPORTS);
			if (!sport.ok) return err('Unknown sport.');
			const { minutes, effort } = parsed.value as { minutes?: unknown; effort?: unknown };
			if (minutes !== undefined && (typeof minutes !== 'number' || !(minutes > 0)))
				return err('Tool argument minutes must be a positive number.');
			if (effort !== undefined && !(typeof effort === 'string' && effort in EFFORT_NAMES))
				return err(`Tool argument effort must be one of ${Object.keys(EFFORT_NAMES).join(', ')}.`);
			const wish: WorkoutWish = {
				...(minutes !== undefined && { minutes }),
				...(effort !== undefined && { effort: effort as Effort })
			};
			return answer(deps.workouts(sport.value.id, wish), {
				name: 'The Library',
				detail: 'A few workouts'
			});
		},
		list_goal_templates: () =>
			answer(deps.goalTemplates(), { name: 'The Library', detail: 'The kinds of goal' }),
		get_activity_summary: async (args) => {
			const parsed = parseArgs(args, ['activityId']);
			if (!parsed.ok) return parsed;
			return answer(deps.activityDetail(parsed.value.activityId!), {
				name: 'One activity',
				detail: 'Its numbers, without the map'
			});
		},
		get_planning_history: () =>
			answer(deps.planningHistory(), { name: 'Your training', detail: 'The last weeks in numbers' })
	};
}

/**
 * Serialize one explicitly attached item as JSON text. A plan attachment reads the
 * calendar around today; anything unreadable is reported, never replaced with a guess.
 */
export function readAttachment(deps: AttachmentDeps): AttachmentReader {
	return async (ref: AttachmentRef): Promise<Result<string>> => {
		/** Turns what was read into the text sent to the AI, or passes the error on. */
		const answer = async (read: Promise<Result<unknown>>): Promise<Result<string>> => {
			const result = await read;
			return result.ok ? ok(serialize(result.value)) : result;
		};
		switch (ref.kind) {
			case 'workout':
				return answer(deps.getWorkout(ref.id));
			case 'activity':
				return answer(deps.activityDetail(ref.id));
			case 'plan': {
				const today = deps.today();
				return answer(
					deps.planCalendar(addDaysToCalendarDay(today, -35), addDaysToCalendarDay(today, 330))
				);
			}
		}
	};
}
