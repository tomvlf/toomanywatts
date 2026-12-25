// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, SPORTS } from '$lib/shared-kernel/sports';
import type { AttachmentRef, ToolSchema } from '../../domain/model';
import type {
	AttachmentDeps,
	AttachmentReader,
	InspectDeps,
	ToolHandler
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

/** The read-only tools the advisor may call; write tools join in phase 3. */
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
			'List the workout catalog for one sport (for example ride or run): stable workout IDs with names and durations.',
		parameters: {
			type: 'object',
			properties: { sport: { type: 'string' } },
			required: ['sport'],
			additionalProperties: false
		}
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

/** Handlers for the inspect tools; every result is serialized before it goes back to the model. */
export function inspectHandlers(deps: InspectDeps): Readonly<Record<string, ToolHandler>> {
	const answer = async (read: Promise<Result<unknown>>): Promise<Result<string>> => {
		const result = await read;
		return result.ok ? ok(serialize(result.value)) : result;
	};
	return {
		get_plan_calendar: async (args) => {
			const parsed = parseArgs(args, ['from', 'to']);
			if (!parsed.ok) return parsed;
			return answer(deps.planCalendar(parsed.value.from, parsed.value.to));
		},
		list_workouts: async (args) => {
			const parsed = parseArgs(args, ['sport']);
			if (!parsed.ok) return parsed;
			const sport = getSport(sportId(parsed.value.sport), SPORTS);
			if (!sport.ok) return err('Unknown sport.');
			return answer(deps.workoutCatalog(sport.value.id));
		},
		get_activity_summary: async (args) => {
			const parsed = parseArgs(args, ['activityId']);
			if (!parsed.ok) return parsed;
			return answer(deps.activityDetail(parsed.value.activityId));
		},
		get_planning_history: () => answer(deps.planningHistory())
	};
}

/** Shift an ISO day by whole days, UTC arithmetic so host timezone cannot move it. */
function shiftIsoDay(day: string, days: number): string {
	const [year, month, date] = day.split('-').map(Number);
	const shifted = new Date(Date.UTC(year, month - 1, date + days));
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/**
 * Serialize one explicitly attached item as JSON text. A plan attachment reads the
 * calendar around today; anything unreadable is reported, never replaced with a guess.
 */
export function readAttachment(deps: AttachmentDeps): AttachmentReader {
	return async (ref: AttachmentRef): Promise<Result<string>> => {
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
				return answer(deps.planCalendar(shiftIsoDay(today, -35), shiftIsoDay(today, 330)));
			}
		}
	};
}
