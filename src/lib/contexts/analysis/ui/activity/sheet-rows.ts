// SPDX-License-Identifier: Apache-2.0
import { formatClock } from '$lib/shared-kernel/units';
import type { RunStep, WorkoutLap } from '../../../riding/application/dto';
import type {
	LapStats,
	RangeSummary,
	TimeSpan,
	Timeline
} from '../../application/queries/activity-streams';
import type { DistanceSpan, PlacedClimb } from '../../application/queries/route-spans';
import { previousPower, targetLabel, type PreviousLaps } from './laps';
import { shortDay, signed, tenths, whole, type SheetChannel } from './sheet-format';

/** The comparison at the end of a row; `better` is null when there is no difference to judge. */
export type RowDelta = Readonly<{ text: string; better: boolean | null; at: number | null }>;

/** One climb, interval or stretch: a named part of the activity that a tap selects. */
export type SheetRow = Readonly<{
	id: string;
	name: string;
	sub: string | null;
	kind: 'climb' | 'work' | 'easy' | 'road';
	/** Null when the ride did not keep when it happened: the row then cannot select anything. */
	span: TimeSpan | null;
	seconds: number | null;
	/** The main channel's average over the row. */
	value: number | null;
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

const minus = (seconds: number) => `${seconds < 0 ? '−' : '+'}${formatClock(Math.abs(seconds))}`;

/** One date for the whole column when every row compares with the same day. */
function versus(deltas: readonly (RowDelta | null)[], locale?: string): string | null {
	const days = new Set(
		deltas.flatMap((delta) => (delta?.at == null ? [] : [shortDay(delta.at, locale)]))
	);
	if (!deltas.some((delta) => delta)) return null;
	return days.size === 1 ? `vs ${[...days][0]}` : 'vs last';
}

/** The ride's climbs beside the last time each was ridden; faster is better. */
export function climbRows(
	climbs: readonly PlacedClimb[],
	summaries: readonly RangeSummary[],
	channel: SheetChannel,
	locale?: string
): SheetRows {
	const rows = climbs.map((climb, i): SheetRow => {
		const seconds = climb.durationMs === null ? null : climb.durationMs / 1000;
		const gap =
			seconds === null || !climb.previous ? null : seconds - climb.previous.durationMs / 1000;
		return {
			id: climb.id,
			name: climb.name,
			sub: `${tenths(climb.distanceM / 1000)} km at ${tenths(climb.avgGrade)}%`,
			kind: 'climb',
			span: climb.span,
			seconds,
			value: averageOf(channel, summaries[i], climb.distanceM),
			delta:
				gap === null
					? null
					: {
							text: Math.abs(gap) < 1 ? 'Same' : minus(gap),
							better: Math.abs(gap) < 1 ? null : gap < 0,
							at: climb.previous!.dateMs
						}
		};
	});
	return {
		title: 'Climbs',
		versus: versus(
			rows.map(({ delta }) => delta),
			locale
		),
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
	const each = spans.length > 0 && Math.abs(spans[0].toKm - spans[0].fromKm - 1) < 0.1;
	const rows = spans.map((span, i): SheetRow => {
		const length = span.toKm - span.fromKm;
		const short =
			i > 0 && i === spans.length - 1 && length < (spans[0].toKm - spans[0].fromKm) * 0.95;
		const up = climbs[i];
		return {
			id: `km-${span.fromKm}`,
			name: short
				? `Last ${length < 0.995 ? `${Math.round(length * 100) * 10} m` : `${tenths(length)} km`}`
				: each
					? `Km ${Math.round(span.fromKm) + 1}`
					: `Km ${Math.round(span.fromKm)} to ${Math.round(span.toKm)}`,
			sub: up === null || up === undefined ? null : `${whole(up)} m up`,
			kind: 'road',
			span: { from: span.from, to: span.to },
			seconds: summaries[i]?.stats.seconds ?? null,
			value: averageOf(channel, summaries[i], length * 1000),
			delta: null
		};
	});
	return { title: 'Kilometres', versus: null, rows };
}

/** Equal times for an activity without a route, climbs or a workout. */
export function timeRows(
	spans: readonly TimeSpan[],
	summaries: readonly RangeSummary[],
	channel: SheetChannel
): SheetRows {
	return {
		title: 'Splits',
		versus: null,
		rows: spans.flatMap((span, i): SheetRow[] => {
			const summary = summaries[i];
			// A stretch in which nothing was recorded is a pause, not a split of zeros.
			if (!summary?.stats.seconds) return [];
			return [
				{
					id: `at-${span.from}`,
					name: `${formatClock(span.from)} to ${formatClock(span.to)}`,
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

/** A step's effort as one number, to tell work from recovery: watts or a share of FTP. */
const effort = (step: RunStep | undefined): number | null => {
	if (!step) return null;
	const middle = (from: number | null, to: number | null) =>
		from === null ? null : (from + (to ?? from)) / 2;
	return middle(step.from.watts, step.to.watts) ?? middle(step.from.percent, step.to.percent);
};

/**
 * Which laps are work. The warm-up and cool-down never are; between them, a step in the upper
 * half of the main set's range of targets is. A main set at one steady target is all work.
 */
function workLaps(laps: readonly WorkoutLap[], steps: readonly RunStep[] | null): boolean[] {
	const main = laps.map((lap) => {
		const step = steps?.[lap.index];
		return step?.phase === 'main' ? { effort: effort(step) } : null;
	});
	const efforts = main.flatMap((lap) => (lap?.effort == null ? [] : [lap.effort]));
	const low = Math.min(...efforts);
	const high = Math.max(...efforts);
	const steady = !efforts.length || high < low * 1.15;
	return main.map((lap) =>
		lap === null ? false : steady || lap.effort === null || lap.effort >= (low + high) / 2
	);
}

/**
 * Warm-up and cool-down by their section. A plain list of steps has no sections: there the easy
 * laps before the first interval are the warm-up and those after the last one the cool-down.
 */
function phaseNames(
	laps: readonly WorkoutLap[],
	steps: readonly RunStep[] | null,
	work: readonly boolean[]
): (string | null)[] {
	const phases = laps.map((lap) => steps?.[lap.index]?.phase ?? 'main');
	const plain = steps !== null && phases.every((phase) => phase === 'main');
	const first = work.indexOf(true);
	const last = work.lastIndexOf(true);
	return phases.map((phase, i) => {
		if (phase === 'warmup' || (plain && i < first)) return 'Warm-up';
		if (phase === 'cooldown' || (plain && first >= 0 && i > last)) return 'Cool-down';
		return null;
	});
}

/** The workout's steps as ridden, beside the same step last time; more power is better. */
export function intervalRows(
	workout: Readonly<{
		laps: readonly WorkoutLap[];
		steps: readonly RunStep[] | null;
		stats: readonly (LapStats | null)[] | null;
		ftp: number | null;
		previous: (PreviousLaps & Readonly<{ recordedAt: number }>) | null;
	}>,
	runs: Timeline['laps'],
	locale?: string
): SheetRows {
	const { laps, steps, stats, ftp, previous } = workout;
	const spans = lapSpans(laps, runs);
	const before = previousPower(laps, previous);
	const work = workLaps(laps, steps);
	const phases = phaseNames(laps, steps, work);
	let count = 0;
	const rows = laps.map((lap, i): SheetRow => {
		const step = steps?.[lap.index];
		const measured = stats?.[i] ?? null;
		const power = measured?.avgPower ?? null;
		if (work[i]) count++;
		const name =
			phases[i] ?? (step ? (work[i] ? `Interval ${count}` : 'Easy') : `Step ${lap.index + 1}`);
		const target = step ? targetLabel(step.from, step.to, ftp) : '--';
		const state =
			lap.status === 'completed' ? null : lap.status === 'skipped' ? 'Skipped' : 'Unfinished';
		const sub = [work[i] && target !== '--' ? `Target ${target}` : null, state].filter(Boolean);
		const gap = power === null || before[i] === null ? null : Math.round(power) - before[i]!;
		return {
			id: `lap-${i}`,
			name,
			sub: sub.length ? sub.join(', ') : null,
			kind: work[i] ? 'work' : 'easy',
			span: spans[i],
			seconds: lap.seconds,
			value: power,
			delta:
				gap === null
					? null
					: {
							text: gap === 0 ? 'Same' : `${signed(gap)} W`,
							better: gap === 0 ? null : gap > 0,
							at: previous?.recordedAt ?? null
						}
		};
	});
	return {
		title: 'Intervals',
		versus: versus(
			rows.map(({ delta }) => delta),
			locale
		),
		rows
	};
}
