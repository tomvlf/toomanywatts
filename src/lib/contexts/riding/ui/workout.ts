// SPDX-License-Identifier: Apache-2.0
/**
 * @file The keys and the beeps during a workout.
 */

import { unitWords } from '$lib/shared-kernel/locale';
import type { RunView } from '../application/use-cases/RunWorkout';

/** What a workout key or button asks for; `workoutKey` maps keys to it. */
export type WorkoutAction = 'pause' | 'skip' | 'back' | 'extend' | 'harder' | 'easier' | 'erg';

/**
 * Workout keys, after TrainerDay and Golden Cheetah: Space pauses, arrows move between steps
 * and change intensity, + extends, E toggles ERG. Typing in a field or holding a modifier never
 * triggers an action, so the start form and browser shortcuts keep working.
 */
export function workoutKey(event: {
	/** The name of the key. */
	key: string;
	/** Whether Alt is held. */
	altKey: boolean;
	/** Whether Ctrl is held. */
	ctrlKey: boolean;
	/** Whether the Command or Windows key is held. */
	metaKey: boolean;
	/** What had the focus. */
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

/** Step durations as riders say them: "45 s", "4 min", "4 min 30 s", "1 h 5 min". */
export function stepLength(seconds: number): string {
	const { hour, minute, second } = unitWords();
	const total = Math.max(0, Math.round(seconds));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h) return m ? `${h} ${hour} ${m} ${minute}` : `${h} ${hour}`;
	if (m) return s ? `${m} ${minute} ${s} ${second}` : `${m} ${minute}`;
	return `${s} ${second}`;
}
