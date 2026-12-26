// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides when to send what to the trainer, and makes it light when the athlete stops pedalling.
 */

import type { RunView } from './workout-run';

/**
 * Cadence bailout (Zwift "bailout", SYSTM "ERG death spiral"): when the rider stops pedalling
 * under ERG, holding the watts would lock the trainer. After LOW_SECONDS below LOW_RPM the
 * trainer drops to a light resistance; ERG returns after RESUME_SECONDS at or above RESUME_RPM.
 * Without a cadence reading the bailout cannot decide and stays off; it never guesses cadence.
 */
export const LOW_RPM = 40;
/** At this many turns a minute the workout's power comes back. */
export const RESUME_RPM = 60;
/** How long the pedalling must be slow, in seconds. */
export const LOW_SECONDS = 3;
/** How long it must be fast again, in seconds. */
export const RESUME_SECONDS = 2;
/** The light resistance a bailout sends, as a percent of the trainer's range. */
export const BAILOUT_RESISTANCE = 10;
/** The starting resistance when the rider turns ERG off; they adjust it from there. */
export const MANUAL_RESISTANCE = 20;

/** The cadence bailout, updated once per cadence reading by `trackCadence`. */
export type Bailout = Readonly<{
	/** Whether the trainer is light now. */
	active: boolean;
	/** Seconds in a row on the side that would change the state. */
	streak: number;
	/** False while no cadence sensor has reported: the cockpit says the bailout is off. */
	sensed: boolean;
}>;

/** The bailout before any cadence reading: off, and not yet sensed. */
export const NO_BAILOUT: Bailout = { active: false, streak: 0, sensed: false };

/** Update the bailout from one cadence reading covering `seconds` of riding. */
export function trackCadence(state: Bailout, cadence: number | null, seconds: number): Bailout {
	if (cadence === null || !Number.isFinite(cadence)) return { ...state, streak: 0 };
	const crossing = state.active ? cadence >= RESUME_RPM : cadence < LOW_RPM;
	if (!crossing) return { active: state.active, streak: 0, sensed: true };
	const streak = state.streak + seconds;
	const limit = state.active ? RESUME_SECONDS : LOW_SECONDS;
	return streak >= limit
		? { active: !state.active, streak: 0, sensed: true }
		: { active: state.active, streak, sensed: true };
}

/** What riding asks the trainer to hold: watts in ERG, or a resistance percent. */
export type TrainerCommand = Readonly<{ mode: 'erg' | 'resistance'; value: number }>;

/**
 * The command the trainer should hold now, or null when the workout does not control it:
 * ERG off leaves the rider in charge, a paused or finished workout keeps the last target,
 * and a step without watts cannot be sent at all.
 */
export function desiredCommand(view: RunView, bailout: Bailout): TrainerCommand | null {
	if (!view.erg || view.paused || view.done) return null;
	if (bailout.active) return { mode: 'resistance', value: BAILOUT_RESISTANCE };
	return view.target.watts === null ? null : { mode: 'erg', value: view.target.watts };
}

/** The last command the trainer accepted, and when (ms). */
export type Sent = Readonly<{ command: TrainerCommand; at: number }>;

/**
 * Ramps move a little every second: an ERG change of at least MIN_DELTA_W goes at once, a
 * smaller one once RESEND_MS has passed. An unchanged command is never sent again.
 */
export const MIN_DELTA_W = 5;
/** A small change waits this long, in milliseconds. */
export const RESEND_MS = 5000;
/** A refused command is retried no faster than the command channel's own reply timeout. */
export const RETRY_MS = 3000;

/** Decide whether to send `next`, given what the trainer last accepted and the last failure. */
export function shouldSend(
	next: TrainerCommand | null,
	last: Sent | null,
	failedAt: number | null,
	now: number
): boolean {
	if (!next) return false;
	if (failedAt !== null && now - failedAt < RETRY_MS) return false;
	if (!last || last.command.mode !== next.mode) return true;
	const delta = Math.abs(next.value - last.command.value);
	if (delta === 0) return false;
	return next.mode !== 'erg' || delta >= MIN_DELTA_W || now - last.at >= RESEND_MS;
}
