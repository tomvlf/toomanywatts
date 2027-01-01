// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the list on the page of an activity: climbs, intervals, or equal distances or times.
 */

import { formatDate } from '$lib/shared-kernel/format';
import { formatClock } from '$lib/shared-kernel/units';
import { stepRoles } from '../../../riding/application/queries/workout-steps';
import type { RunStep, WorkoutLap } from '../../../riding/application/dto';
import type {
	LapStats,
	RangeSummary,
	TimeSpan,
	Timeline
} from '../../application/queries/activity-streams';
import type { DistanceSpan, PlacedClimb } from '../../application/queries/route-spans';
import type { SwimRepeat } from '$lib/shared-kernel/swim';
import { previousPower, targetLabel, type PreviousLaps } from './laps';
import { signed, tenths, whole, type SheetChannel } from './sheet-format';
import { messages } from '../messages';

/** The comparison at the end of a row; `better` is null when there is no difference to judge. */
export type RowDelta = Readonly<{ text: string; better: boolean | null; at: number | null }>;

/** One climb, interval or stretch: a named part of the activity that a tap selects. */
export type SheetRow = Readonly<{
	/** The unique name of the row. */
	id: string;
	/** The name on screen. */
	name: string;
	/** A few words under the name; null when there are none. */
	sub: string | null;
	/** What the row is: a climb, a hard or easy step, or a piece of road. */
	kind: 'climb' | 'work' | 'easy' | 'road';
	/** Null when the ride did not keep when it happened: the row then cannot select anything. */
	span: TimeSpan | null;
	/** How long it took, in seconds; null when unknown. */
	seconds: number | null;
	/** The main channel's average over the row. */
	value: number | null;
	/** The comparison with last time; null when there is none. */
	delta: RowDelta | null;
}>;

/** The list with its heading and the heading of its comparison column, if it has one. */
export type SheetRows = Readonly<{ title: string; versus: string | null; rows: SheetRow[] }>;

/** What a row's main channel averaged: power, heart rate, or speed over the metres covered. */
export function averageOf(
	channel: SheetChannel,
	summary: RangeSummary | null | undefined,
	metres: number | null
): number | null {
	if (!summary) return null;
	if (channel === 'power') return summary.stats.avgPower;
	if (channel === 'hr') return summary.stats.avgHr;
	if (channel === 'cadence') return summary.stats.avgCadence;
	if (channel !== 'speed') return null;
	// Metres over recorded seconds: a stop inside the span does not slow it down.
	if (metres !== null && summary.stats.seconds > 0) return (metres / summary.stats.seconds) * 3.6;
	return summary.avgSpeed;
}

/** A difference in time with a plus or minus sign. */
const minus = (seconds: number) => `${seconds < 0 ? '−' : '+'}${formatClock(Math.abs(seconds))}`;

/** One date for the whole column when every row compares with the same day. */
function versus(deltas: readonly (RowDelta | null)[]): string | null {
	const m = messages();
	const days = new Set(
		deltas.flatMap((delta) => (delta?.at == null ? [] : [formatDate(delta.at, 'day')]))
	);
	if (!deltas.some((delta) => delta)) return null;
	return days.size === 1 ? m.vs_date([...days][0]) : m.vs_last;
}

/** The ride's climbs beside the last time each was ridden; faster is better. */
export function climbRows(
	climbs: readonly PlacedClimb[],
	summaries: readonly RangeSummary[],
	channel: SheetChannel
): SheetRows {
	const m = messages();
	const rows = climbs.map((climb, i): SheetRow => {
		const seconds = climb.durationMs === null ? null : climb.durationMs / 1000;
		const gap =
			seconds === null || !climb.previous ? null : seconds - climb.previous.durationMs / 1000;
		return {
			id: climb.id,
			name: climb.name,
			sub: m.km_at_grade(tenths(climb.distanceM / 1000), tenths(climb.avgGrade)),
			kind: 'climb',
			span: climb.span,
			seconds,
			value: averageOf(channel, summaries[i], climb.distanceM),
			delta:
				gap === null
					? null
					: {
							text: Math.abs(gap) < 1 ? m.same : minus(gap),
							better: Math.abs(gap) < 1 ? null : gap < 0,
							at: climb.previous!.dateMs
						}
		};
	});
	return {
		title: m.climbs,
		versus: versus(rows.map(({ delta }) => delta)),
		rows
	};
}

/** Equal distances for a route without climbs; a sport read by pace gets every kilometre. */
export function distanceRows(
	spans: readonly DistanceSpan[],
	summaries: readonly RangeSummary[],
	climbs: readonly (number | null)[],
	channel: SheetChannel
): SheetRows {
	const m = messages();
	const each = spans.length > 0 && Math.abs(spans[0].toKm - spans[0].fromKm - 1) < 0.1;
	const rows = spans.map((span, i): SheetRow => {
		const length = span.toKm - span.fromKm;
		const short =
			i > 0 && i === spans.length - 1 && length < (spans[0].toKm - spans[0].fromKm) * 0.95;
		const up = climbs[i];
		return {
			id: `km-${span.fromKm}`,
			name: short
				? m.last_x(length < 0.995 ? `${Math.round(length * 100) * 10} m` : `${tenths(length)} km`)
				: each
					? m.km_n(Math.round(span.fromKm) + 1)
					: m.km_n_to_m(Math.round(span.fromKm), Math.round(span.toKm)),
			sub: up === null || up === undefined ? null : m.m_up(whole(up)),
			kind: 'road',
			span: { from: span.from, to: span.to },
			seconds: summaries[i]?.stats.seconds ?? null,
			value: averageOf(channel, summaries[i], length * 1000),
			delta: null
		};
	});
	return { title: m.kilometres, versus: null, rows };
}

/** The stretches of a swim between the rests: how far, how long and how fast. */
export function repeatRows(
	repeats: readonly SwimRepeat[],
	summaries: readonly RangeSummary[],
	channel: SheetChannel
): SheetRows {
	const m = messages();
	return {
		title: m.intervals,
		versus: null,
		rows: repeats.map(({ from, to, seconds, metres, rest }, i): SheetRow => {
			return {
				id: `swim-${i}`,
				name: metres === null ? m.interval_n(i + 1) : `${whole(metres)} m`,
				sub: rest === null ? null : m.rest_of(formatClock(rest)),
				kind: 'work',
				span: { from, to },
				seconds,
				value:
					channel !== 'speed'
						? averageOf(channel, summaries[i], metres)
						: metres === null
							? null
							: (metres / seconds) * 3.6,
				delta: null
			};
		})
	};
}

/** Equal times for an activity without a route, climbs or a workout. */
export function timeRows(
	spans: readonly TimeSpan[],
	summaries: readonly RangeSummary[],
	channel: SheetChannel
): SheetRows {
	const m = messages();
	return {
		title: m.splits,
		versus: null,
		rows: spans.flatMap((span, i): SheetRow[] => {
			const summary = summaries[i];
			// A stretch in which nothing was recorded is a pause, not a split of zeros.
			if (!summary?.stats.seconds) return [];
			return [
				{
					id: `at-${span.from}`,
					name: m.between(formatClock(span.from), formatClock(span.to)),
					sub: null,
					kind: 'road',
					span,
					seconds: summary.stats.seconds,
					value: averageOf(channel, summary, null),
					delta: null
				}
			];
		})
	};
}

/** The lengths of time to choose from, in seconds. */
const SPLIT_SECONDS = [60, 300, 600, 900, 1800, 3600];

/** Equal windows of the session clock, at most `rows` of them where the lengths allow it. */
export function timeSpans(duration: number, rows: number): TimeSpan[] {
	if (!(duration > 0)) return [];
	const length =
		SPLIT_SECONDS.find((seconds) => Math.ceil(duration / seconds) <= rows) ??
		SPLIT_SECONDS[SPLIT_SECONDS.length - 1];
	return Array.from({ length: Math.ceil(duration / length) }, (_, i) => ({
		from: i * length,
		to: Math.min(duration, (i + 1) * length)
	}));
}

/** When each lap ran: the nth lap of a step is that step's nth run of samples. */
export function lapSpans(laps: readonly WorkoutLap[], runs: Timeline['laps']): (TimeSpan | null)[] {
	const queues = new Map<number, TimeSpan[]>();
	for (const { step, from, to } of runs)
		queues.set(step, [...(queues.get(step) ?? []), { from, to }]);
	return laps.map((lap) => queues.get(lap.index)?.shift() ?? null);
}

/** The workout's steps as ridden, beside the same step last time; more power is better. */
export function intervalRows(
	workout: Readonly<{
		/** The steps as they were ridden. */
		laps: readonly WorkoutLap[];
		/** The steps of the workout; null when it no longer exists. */
		steps: readonly RunStep[] | null;
		/** The averages of each step; null when they were not kept. */
		stats: readonly (LapStats | null)[] | null;
		/** The FTP of the ride, in watts; null when unknown. */
		ftp: number | null;
		/** The last ride of the same workout; null when there is none. */
		previous: (PreviousLaps & Readonly<{ recordedAt: number }>) | null;
	}>,
	runs: Timeline['laps']
): SheetRows {
	const { laps, steps, stats, ftp, previous } = workout;
	const m = messages();
	const spans = lapSpans(laps, runs);
	const before = previousPower(laps, previous);
	// The shared rule: the step of each lap, named as the cockpit names it.
	const roles = stepRoles(steps === null ? null : laps.map((lap) => steps[lap.index]));
	const rows = laps.map((lap, i): SheetRow => {
		const step = steps?.[lap.index];
		const measured = stats?.[i] ?? null;
		const power = measured?.avgPower ?? null;
		const role = roles?.[i];
		const work = role?.kind === 'work';
		const name =
			!role || role.kind === 'unknown'
				? m.step_n(lap.index + 1)
				: role.kind === 'warmup'
					? m.warm_up
					: role.kind === 'cooldown'
						? m.cool_down
						: role.kind === 'work'
							? m.interval_n(role.interval!)
							: m.step_easy;
		const target = step ? targetLabel(step.from, step.to, ftp) : '--';
		const state =
			lap.status === 'completed' ? null : lap.status === 'skipped' ? m.skipped : m.unfinished;
		const sub = [work && target !== '--' ? m.target_x(target) : null, state].filter(Boolean);
		const gap = power === null || before[i] === null ? null : Math.round(power) - before[i]!;
		return {
			id: `lap-${i}`,
			name,
			sub: sub.length ? sub.join(', ') : null,
			kind: work ? 'work' : 'easy',
			span: spans[i],
			seconds: lap.seconds,
			value: power,
			delta:
				gap === null
					? null
					: {
							text: gap === 0 ? m.same : `${signed(gap)} W`,
							better: gap === 0 ? null : gap > 0,
							at: previous?.recordedAt ?? null
						}
		};
	});
	return {
		title: m.intervals,
		versus: versus(rows.map(({ delta }) => delta)),
		rows
	};
}
