// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the real intervals of a workout from the rests around them.
 */

import type { RunStep } from './workout-run';

/** What a step of a workout is: work, recovery, the warm-up or cool-down around them, or unknown. */
export type StepKind = 'work' | 'easy' | 'warmup' | 'cooldown' | 'unknown';

/** One entry of a step list: its kind, and its number among the intervals when it is work. */
export type StepRole = Readonly<{ kind: StepKind; interval: number | null }>;

/** A step's effort as one number, to tell work from recovery: watts or a share of FTP. */
const effort = (step: RunStep | null | undefined): number | null => {
	if (!step) return null;
	/** The middle of a range, or the value itself when there is only one. */
	const middle = (from: number | null, to: number | null) =>
		from === null ? null : (from + (to ?? from)) / 2;
	return middle(step.from.watts, step.to.watts) ?? middle(step.from.percent, step.to.percent);
};

/**
 * Which steps are work and what each is called, so the cockpit and the activity page name a
 * step the same way. The warm-up and cool-down never are work; between them, a step in the
 * upper half of the main set's range of targets is. A main set at one steady target is all
 * work. A plain list of steps has no sections: there the easy steps before the first interval
 * are the warm-up and those after the last one the cool-down.
 *
 * `steps` holds one entry per lap (the activity page passes the step of each lap) or per step
 * of the whole workout (the cockpit passes the workout); an entry is null when it has no step
 * to describe. Null `steps` means the ride kept no steps at all, and the result is null with
 * it, so the caller can fall back to numbering what it cannot describe.
 */
export function stepRoles(
	steps: readonly (RunStep | null | undefined)[] | null
): StepRole[] | null {
	if (steps === null) return null;
	const main = steps.map((step) => (step?.phase === 'main' ? { effort: effort(step) } : null));
	const efforts = main.flatMap((entry) => (entry?.effort == null ? [] : [entry.effort]));
	const low = Math.min(...efforts);
	const high = Math.max(...efforts);
	const steady = !efforts.length || high < low * 1.15;
	const work = main.map((entry) =>
		entry === null ? false : steady || entry.effort === null || entry.effort >= (low + high) / 2
	);
	const phases = steps.map((step) => step?.phase ?? 'main');
	const plain = phases.every((phase) => phase === 'main');
	const first = work.indexOf(true);
	const last = work.lastIndexOf(true);
	let count = 0;
	return steps.map((step, i): StepRole => {
		const phase = phases[i]!;
		if (phase === 'warmup' || (plain && i < first)) return { kind: 'warmup', interval: null };
		if (phase === 'cooldown' || (plain && first >= 0 && i > last))
			return { kind: 'cooldown', interval: null };
		if (!step) return { kind: 'unknown', interval: null };
		if (work[i]) return { kind: 'work', interval: ++count };
		return { kind: 'easy', interval: null };
	});
}
