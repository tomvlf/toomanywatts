// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts what a workout asked for beside what was ridden.
 */

import { formatClock, formatPace } from '$lib/shared-kernel/units';
import type { RunStep, RunTarget, WorkoutLap } from '../../../riding/application/dto';
import type { LapStats } from '../../application/queries/activity-streams';
import { messages, type Messages } from '../messages';

/** The catalog keys that hold a plain word. */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
/** Read a word when it is shown, so a language switch re-mounts with the new words. */
const w = (key: Word): string => messages()[key];

/** One row of the laps table: what was prescribed, what was ridden, what was measured. */
export type LapRow = Readonly<{
	/** The unique name of the row. */
	key: string;
	/** Ride order, for the default sort. */
	order: number;
	/** The name of the step. */
	step: string;
	/** What the workout asked for, in words. */
	prescribed: string;
	/** How long it was ridden, in seconds. */
	ridden: number;
	/** How much longer the athlete made it, in seconds. */
	extendedBy: number;
	/** How the step ended: completed, skipped or not finished. */
	status: WorkoutLap['status'];
	/** The power that was asked for, in watts; null when unknown. */
	target: number | null;
	/** The average power, in watts; null when unknown. */
	power: number | null;
	/** Measured power as a whole percent of the mean target, when both exist. */
	ofTarget: number | null;
	/** The average heart rate, in beats per minute; null when unknown. */
	hr: number | null;
	/** The average cadence, in turns per minute; null when unknown. */
	cadence: number | null;
	/** Average power of the same step on the earlier ride compared with, if any. */
	before: number | null;
	/** Whether this is a hard step. */
	work: boolean;
}>;

/** The earlier ride of the same workout that the laps table compares with. */
export type PreviousLaps = Readonly<{
	/** The steps as they were ridden. */
	laps: readonly WorkoutLap[];
	/** Null when that ride was saved before per-sample steps were kept. */
	stats: readonly (LapStats | null)[] | null;
}>;

/**
 * Per lap, the earlier ride's average power on the same step: the nth lap of a step
 * matches that step's nth lap there. Laps without a match are null.
 */
export function previousPower(
	laps: readonly WorkoutLap[],
	previous: PreviousLaps | null
): (number | null)[] {
	if (!previous?.stats) return laps.map(() => null);
	const byStep = new Map<number, (number | null)[]>();
	previous.laps.forEach((lap, i) => {
		const list = byStep.get(lap.index) ?? [];
		list.push(round(previous.stats?.[i]?.avgPower));
		byStep.set(lap.index, list);
	});
	const seen = new Map<number, number>();
	return laps.map((lap) => {
		const n = seen.get(lap.index) ?? 0;
		seen.set(lap.index, n + 1);
		return byStep.get(lap.index)?.[n] ?? null;
	});
}

/** The names of the parts of a workout; read when shown. */
const phases: Record<RunStep['phase'], string> = {
	get warmup() {
		return w('warm_up');
	},
	get main() {
		return w('work');
	},
	get cooldown() {
		return w('cool_down');
	}
};

/**
 * "150 W", "150-250 W" for a ramp, "60% FTP" without a known FTP, "5:00 min/km"; else `--`.
 * Percent targets become watts with the FTP the ride used, as the cockpit resolved them.
 */
export function targetLabel(from: RunTarget, to: RunTarget, ftp: number | null = null): string {
	/** The goal in watts, worked out from a percentage of FTP when needed. */
	const watts = (t: RunTarget) =>
		t.watts ?? (t.percent !== null && ftp ? (t.percent * ftp) / 100 : null);
	/** One value, or two with a dash when they differ. */
	const pair = (a: number | null, b: number | null, show: (v: number) => string) =>
		a === null
			? null
			: b === null || Math.round(a) === Math.round(b)
				? show(a)
				: `${show(a)}-${show(b)}`;
	return (
		pair(watts(from), watts(to), (v) => `${Math.round(v)}`)?.concat(' W') ??
		pair(from.percent, to.percent, (v) => `${Math.round(v)}`)?.concat('% FTP') ??
		(from.pace !== null ? formatPace(from.pace) : null) ??
		pair(from.hr, to.hr, (v) => `${Math.round(v)}`)?.concat(' bpm') ??
		'--'
	);
}

/** A whole number; null stays null. */
const round = (value: number | null | undefined) => (value == null ? null : Math.round(value));

/**
 * Join the recorded laps with their prescribed steps and measured stats. Missing steps
 * (a workout deleted since) or stats (a ride saved before steps were kept) show `--`.
 */
export function lapRows(
	laps: readonly WorkoutLap[],
	steps: readonly RunStep[] | null,
	stats: readonly (LapStats | null)[] | null,
	ftp: number | null = null,
	previous: PreviousLaps | null = null
): LapRow[] {
	const before = previousPower(laps, previous);
	return laps.map((lap, order) => {
		const step = steps?.[lap.index];
		const measured = stats?.[order] ?? null;
		const power = round(measured?.avgPower);
		const target = round(measured?.avgTarget);
		return {
			key: `${order}:${lap.index}`,
			order,
			step: `${lap.index + 1}${step ? ` ${phases[step.phase]}` : ''}`,
			prescribed: step
				? `${formatClock(step.seconds)} ${messages().at} ${targetLabel(step.from, step.to, ftp)}`
				: '--',
			ridden: lap.seconds,
			extendedBy: lap.extendedBy,
			status: lap.status,
			target,
			power,
			ofTarget:
				measured?.avgPower != null && measured.avgTarget
					? Math.round((measured.avgPower / measured.avgTarget) * 100)
					: null,
			hr: round(measured?.avgHr),
			cadence: round(measured?.avgCadence),
			before: before[order],
			work: step?.phase === 'main'
		};
	});
}

/**
 * The table's takeaway: completed steps, then how work steps compared with their targets,
 * weighted by time. Without matched power and targets, no comparison is claimed.
 */
export function lapsTakeaway(
	laps: readonly WorkoutLap[],
	stats: readonly (LapStats | null)[] | null,
	steps: readonly RunStep[] | null
): string {
	const m = messages();
	const completed = laps.filter((lap) => lap.status === 'completed').length;
	const skipped = laps.filter((lap) => lap.status === 'skipped').length;
	let text = m.steps_completed(completed, laps.length);
	if (skipped) text += `, ${m.skipped_count(skipped)}`;
	let power = 0,
		target = 0;
	laps.forEach((lap, i) => {
		const measured = stats?.[i];
		if (steps?.[lap.index]?.phase !== 'main' || measured?.avgPower == null || !measured.avgTarget)
			return;
		power += measured.avgPower * measured.seconds;
		target += measured.avgTarget * measured.seconds;
	});
	if (target > 0) text += `. ${m.work_steps_averaged(Math.round((power / target) * 100))}`;
	return `${text}.`;
}
