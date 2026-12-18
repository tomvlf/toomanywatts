// SPDX-License-Identifier: Apache-2.0
import { formatPace, reading } from '$lib/shared-kernel/units';
import { zoneOfPercent } from './cockpit';
import type { RunStep, RunView } from '../application/use-cases/RunWorkout';

/** What a workout key or button asks for; `workoutKey` maps keys to it. */
export type WorkoutAction = 'pause' | 'skip' | 'back' | 'extend' | 'harder' | 'easier' | 'erg';

/**
 * Workout keys, after TrainerDay and Golden Cheetah: Space pauses, arrows move between steps
 * and change intensity, + extends, E toggles ERG. Typing in a field or holding a modifier never
 * triggers an action, so the start form and browser shortcuts keep working.
 */
export function workoutKey(event: {
	key: string;
	altKey: boolean;
	ctrlKey: boolean;
	metaKey: boolean;
	target: unknown;
}): WorkoutAction | null {
	if (event.altKey || event.ctrlKey || event.metaKey) return null;
	const tag = (event.target as { tagName?: unknown } | null)?.tagName;
	if (typeof tag === 'string' && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(tag)) {
		// A focused button keeps Space for itself; only the arrow and letter keys pass through.
		if (tag !== 'BUTTON' || event.key === ' ') return null;
	}
	switch (event.key) {
		case ' ':
			return 'pause';
		case 'ArrowRight':
			return 'skip';
		case 'ArrowLeft':
			return 'back';
		case '+':
		case '=':
			return 'extend';
		case 'ArrowUp':
			return 'harder';
		case 'ArrowDown':
			return 'easier';
		case 'e':
		case 'E':
			return 'erg';
		default:
			return null;
	}
}

/**
 * Countdown cue for a step change: a short beep at 3, 2 and 1 seconds left and a long one when
 * the new step starts. Fires once per crossing, never while paused or after the workout ends.
 */
export function countdownCue(before: RunView | null, now: RunView): 'short' | 'long' | null {
	if (!before || now.paused || now.done) return null;
	if (now.index !== before.index) return now.index > before.index ? 'long' : null;
	return now.remaining !== before.remaining && now.remaining >= 1 && now.remaining <= 3
		? 'short'
		: null;
}

/**
 * The target in the workout's own terms; a missing prescription reads `--`, never 0.
 * Percentages are of FTP on the bike and of threshold speed on foot.
 */
export function targetLabel(target: RunView['target'], unit: 'watts' | 'pace' = 'watts'): string {
	if (target.watts !== null) return reading(target.watts, 'W');
	if (target.percent !== null)
		return `${target.percent}% ${unit === 'watts' ? 'FTP' : 'threshold'}`;
	if (target.pace !== null) return formatPace(target.pace);
	if (target.hr !== null) return reading(Math.round(target.hr), 'bpm');
	return '--';
}

/** Step durations as riders say them: "45 s", "4 min", "4 min 30 s", "1 h 5 min". */
export function stepLength(seconds: number): string {
	const total = Math.max(0, Math.round(seconds));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h) return m ? `${h} h ${m} min` : `${h} h`;
	if (m) return s ? `${m} min ${s} s` : `${m} min`;
	return `${s} s`;
}

/** One prescribed step on the profile strip: start and end as 0–1 of the width, heights 0–1. */
export type ProfileBar = Readonly<{ x0: number; x1: number; y0: number; y1: number }>;

/** The value that sets a step's height: intensity grows upward, so pace becomes speed. */
function intensity(target: RunStep['from']): number | null {
	if (target.percent !== null) return target.percent;
	if (target.watts !== null) return target.watts;
	if (target.pace !== null && target.pace > 0) return 1000 / target.pace;
	return target.hr;
}

/**
 * Lay out the prescribed steps for the cockpit's profile strip. Heights are relative to the
 * hardest step; a step without a target is drawn as an empty gap, never as a zero-height bar.
 */
export function profileBars(steps: readonly RunStep[]): (ProfileBar | null)[] {
	const total = steps.reduce((sum, step) => sum + step.seconds, 0);
	const values = steps.flatMap((step) => [intensity(step.from), intensity(step.to)]);
	const top = Math.max(0, ...values.filter((value): value is number => value !== null));
	let start = 0;
	return steps.map((step) => {
		const x0 = total ? start / total : 0;
		start += step.seconds;
		const from = intensity(step.from);
		const to = intensity(step.to);
		if (from === null || to === null || !top) return null;
		return { x0, x1: start / total, y0: from / top, y1: to / top };
	});
}

/** Where the rider is on the prescribed time line, 0–1; extensions hold the marker at the step end. */
export function profilePosition(steps: readonly RunStep[], index: number, inStep: number): number {
	const total = steps.reduce((sum, step) => sum + step.seconds, 0);
	if (!total) return 0;
	const before = steps.slice(0, index).reduce((sum, step) => sum + step.seconds, 0);
	const here = Math.min(Math.max(0, inStep), steps[index]?.seconds ?? 0);
	return Math.min(1, (before + here) / total);
}

/**
 * The zone that colours each step on the profile, from its average % of threshold; a step
 * prescribed only in watts, pace or heart rate has no zone and is drawn in a neutral colour.
 */
export function stepZones(steps: readonly RunStep[], unit: 'watts' | 'pace'): (number | null)[] {
	return steps.map((step) =>
		step.from.percent === null || step.to.percent === null
			? null
			: zoneOfPercent((step.from.percent + step.to.percent) / 2, unit)
	);
}

/** Time-axis ticks for the profile: whole minutes, at most five labels, start and end included. */
export function profileTicks(totalSeconds: number): { at: number; label: string }[] {
	if (!(totalSeconds > 0)) return [];
	const minutes = totalSeconds / 60;
	const every = [1, 2, 5, 10, 15, 20, 30, 60].find((step) => minutes / step <= 4) ?? 60;
	const ticks: { at: number; label: string }[] = [];
	for (let minute = 0; minute * 60 < totalSeconds; minute += every)
		ticks.push({ at: (minute * 60) / totalSeconds, label: `${minute}′` });
	return ticks;
}
