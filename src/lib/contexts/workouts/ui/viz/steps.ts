// SPDX-License-Identifier: Apache-2.0
// The steps of a workout as its page lists them: a set that repeats is one row.
import type { ProfileSegment, WorkoutProfileDto } from '../../application/queries/workout-profile';

/** One row: the steps it holds, how often they repeat and the seconds it covers. */
export type StepRow = Readonly<{
	/** The first second. */
	start: number;
	/** The second at which it ends. */
	end: number;
	/** How often the steps are done. */
	repeat: number;
	/** The steps of one round, in riding order. */
	parts: readonly ProfileSegment[];
}>;

/** The longest set that is looked for, in steps. */
const LONGEST_SET = 4;

/** A text that is the same for two steps that ask the same. */
const keyOf = ({ start, end, fromValue, toValue, cadence, zone, phase }: ProfileSegment) =>
	[end - start, fromValue, toValue, cadence ?? null, zone, phase].join('|');

/** A staircase has at least this many equal steps, each at most a tenth off the one before. */
const STAIRS = 4;

/** How many steps from `at` climb or fall evenly: a warm-up written as one-minute steps. */
function stairs(segments: readonly ProfileSegment[], at: number): number {
	const first = segments[at]!;
	/** How much the goal changes from one step to the next; 0 when they do not form a staircase. */
	const change = (step: ProfileSegment, next: ProfileSegment | undefined) => {
		if (!next || next.phase !== first.phase || next.cadence !== first.cadence) return 0;
		if (next.end - next.start !== first.end - first.start) return 0;
		if (step.fromValue === null || step.toValue !== step.fromValue) return 0;
		if (next.fromValue === null || next.toValue !== next.fromValue) return 0;
		const by = next.fromValue - step.fromValue;
		return Math.abs(by) <= step.fromValue * 0.1 ? Math.sign(by) : 0;
	};
	const way = change(first, segments[at + 1]);
	let last = at;
	while (way && change(segments[last]!, segments[last + 1]) === way) last++;
	return last - at + 1;
}

/** Fold repeats and even staircases into rows. Two steps are the same only with the same length, target and cadence. */
export function stepRows({ segments }: Pick<WorkoutProfileDto, 'segments'>): readonly StepRow[] {
	const keys = segments.map(keyOf);
	/** How many times the same group of steps is repeated from here. */
	const rounds = (at: number, size: number) => {
		let count = 1;
		while (
			at + (count + 1) * size <= keys.length &&
			keys.slice(at, at + size).every((key, step) => key === keys[at + count * size + step])
		)
			count++;
		return count;
	};
	const rows: StepRow[] = [];
	let at = 0;
	while (at < segments.length) {
		const climb = stairs(segments, at);
		if (climb >= STAIRS) {
			const steps = segments.slice(at, at + climb);
			const [first, last] = [steps[0]!, steps.at(-1)!];
			const zone = steps.reduce<ProfileSegment['zone']>(
				(top, step) => (step.zone && step.zone > (top ?? 0) ? step.zone : top),
				null
			);
			const { start } = first;
			const { end, to, toValue } = last;
			rows.push({ start, end, repeat: 1, parts: [{ ...first, end, to, toValue, zone }] });
			at += climb;
			continue;
		}
		let size = 1;
		let repeat = rounds(at, 1);
		// The set that covers most of the workout; of two that cover the same, the shorter.
		for (let longer = 2; longer <= LONGEST_SET; longer++) {
			const count = rounds(at, longer);
			if (count > 1 && count * longer > (repeat > 1 ? repeat * size : 1)) {
				size = longer;
				repeat = count;
			}
		}
		const next = at + size * repeat;
		rows.push({
			start: segments[at]!.start,
			end: segments[next - 1]!.end,
			repeat,
			parts: segments.slice(at, at + size)
		});
		at = next;
	}
	return rows;
}
