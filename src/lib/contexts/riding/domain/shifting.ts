// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out how heavy a virtual gear must feel.
 */

import { wheelSpeed } from './gearing';
import { powerAt } from './road-physics';
import { BAILOUT_RESISTANCE, type Bailout, type TrainerCommand } from './trainer-control';

/*
 * Virtual shifting (decision D4): the trainer holds, in ERG, the power the rider would need
 * on the road at the speed their cadence turns in the chosen gear, on the grade under them.
 * Shift up and the target rises; climb and it rises too. The cadence bailout still applies.
 */

/** Above this a target is a sensor glitch, not a ride; the trainer is never asked for it. */
export const MAX_SHIFT_WATTS = 2000;

/**
 * The ERG target in whole watts for a cadence, a gear, a grade in percent and the rider plus
 * bike mass. A missing cadence or mass gives null, so the trainer keeps its last target.
 */
export function shiftTarget(
	cadenceRpm: number | null,
	gear: number,
	gradePercent: number,
	massKg: number | null
): number | null {
	const watts = powerAt(wheelSpeed(cadenceRpm, gear), gradePercent, massKg);
	return watts === null ? null : Math.min(MAX_SHIFT_WATTS, watts);
}

/**
 * The command shifting wants now: the light bailout resistance while the rider has stopped
 * pedalling, else the ERG target, or null when there is no target to send.
 */
export function shiftCommand(target: number | null, bailout: Bailout): TrainerCommand | null {
	if (bailout.active) return { mode: 'resistance', value: BAILOUT_RESISTANCE };
	return target === null ? null : { mode: 'erg', value: target };
}
