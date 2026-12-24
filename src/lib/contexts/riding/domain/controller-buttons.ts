// SPDX-License-Identifier: Apache-2.0

/**
 * The OpenBikeControl standard button IDs riding acts on (openbikecontrol.org/protocol). A
 * controller event carries one of these; every other ID is ignored without a notice.
 */
export const CONTROLLER_BUTTON = {
	shiftUp: 0x01,
	shiftDown: 0x02,
	gearSet: 0x03,
	harder: 0x30,
	easier: 0x31,
	skip: 0x32,
	pause: 0x33,
	resume: 0x34,
	back: 0x36
} as const;

/** What is running on the cockpit now; a button acts only on something that is there. */
export type ControllerTargets = Readonly<{
	/** The current gear and table size while virtual shifting runs, else null. */
	shifting: Readonly<{ gear: number; gearCount: number }> | null;
	course: boolean;
	workout: boolean;
}>;

/** What one controller button does on the cockpit, as `controllerAction` maps it. */
export type ControllerAction =
	| Readonly<{ kind: 'shift'; by: 1 | -1 }>
	| Readonly<{ kind: 'gear'; index: number }>
	| Readonly<{ kind: 'difficulty'; by: 1 | -1 }>
	| Readonly<{ kind: 'intensity'; by: 1 | -1 }>
	| Readonly<{ kind: 'skip' }>
	| Readonly<{ kind: 'back' }>
	| Readonly<{ kind: 'pause'; paused: boolean }>
	/** The button means something, but nothing on the cockpit takes it; say so briefly. */
	| Readonly<{ kind: 'unavailable'; notice: string }>;

const SHIFTING_OFF = 'No gears to shift: virtual shifting is off for this ride.';
const NO_WORKOUT = 'That button works during a workout.';
const NO_TARGET = 'Harder and easier work on a course or during a workout.';

/**
 * Map one controller press to a cockpit action (decision D6): shift buttons and Gear Set move
 * virtual gears; difficulty changes a course's difficulty or a workout's intensity; skip and
 * back steer a workout; pause and resume stop and restart the whole ride, workout or not.
 * Gear Set is 1-based and clamped to the table, as the protocol asks. Null for a button
 * riding does not use.
 */
export function controllerAction(
	button: number,
	value: number,
	ride: ControllerTargets
): ControllerAction | null {
	const B = CONTROLLER_BUTTON;
	switch (button) {
		case B.shiftUp:
		case B.shiftDown:
			return ride.shifting
				? { kind: 'shift', by: button === B.shiftUp ? 1 : -1 }
				: { kind: 'unavailable', notice: SHIFTING_OFF };
		case B.gearSet: {
			if (!ride.shifting) return { kind: 'unavailable', notice: SHIFTING_OFF };
			const last = ride.shifting.gearCount - 1;
			const index = Math.min(last, Math.max(0, Math.round(value) - 1));
			return { kind: 'gear', index };
		}
		case B.harder:
		case B.easier: {
			const by = button === B.harder ? 1 : -1;
			if (ride.course) return { kind: 'difficulty', by };
			if (ride.workout) return { kind: 'intensity', by };
			return { kind: 'unavailable', notice: NO_TARGET };
		}
		case B.skip:
			return ride.workout ? { kind: 'skip' } : { kind: 'unavailable', notice: NO_WORKOUT };
		case B.back:
			return ride.workout ? { kind: 'back' } : { kind: 'unavailable', notice: NO_WORKOUT };
		case B.pause:
		case B.resume:
			// Pause and resume act on every ride, through the session, not only on a workout.
			return { kind: 'pause', paused: button === B.pause };
		default:
			return null;
	}
}
