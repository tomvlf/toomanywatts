// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gears made by software, for a trainer without a real gear change.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	DEFAULT_GEAR,
	GEAR_COUNT,
	gearLabel,
	ratioOf,
	setGear as checkGear,
	shift
} from '../../domain/gearing';
import { shiftCommand, shiftTarget } from '../../domain/shifting';
import {
	NO_BAILOUT,
	shouldSend,
	trackCadence,
	type Bailout,
	type TrainerCommand
} from '../../domain/trainer-control';
import { trainerChannel } from '../trainer-channel';

/** Ask the trainer for an ERG target or a resistance; a refusal comes back as an error. */
export type SendCommand = (command: TrainerCommand) => Promise<Result<void>>;

/** The gear state the cockpit shows after each tick or shift. */
export type ShiftingSnapshot = Readonly<{
	/** Gear index, 0 is the easiest. */
	gear: number;
	/** The gear as the rider reads it: `12/24`. */
	label: string;
	/** How many gears the table has; the highest gear is `gearCount - 1`. */
	gearCount: number;
	/** How many times the wheel turns for one turn of the pedals. */
	ratio: number;
	/** The target for the last cadence reading; null without cadence (the UI shows `--`). */
	targetWatts: number | null;
	/** The grade the target used, in percent. */
	grade: number;
	/** True when the last shift was stopped by the end of the table. */
	limited: boolean;
	/** Whether the trainer was made light because the athlete stopped pedalling. */
	bailout: Bailout;
	/** The command the trainer last accepted, and the last refusal, if any. */
	trainer: Readonly<{ sent: TrainerCommand | null; error: string | null }>;
}>;

/**
 * Virtual shifting while a ride runs: the cockpit ticks it with cadence, keys and controller
 * buttons shift, and it turns gear, cadence and grade into trainer commands.
 */
export type ShiftingController = {
	/** Call once per recorder tick with the measured cadence in rpm, or null. */
	tick(cadenceRpm: number | null): void;
	/** Shift by gears: +1 harder, −1 easier. Stops at the ends of the table. */
	shift(by: number): void;
	/** Choose a gear by index, as a controller's Gear Set does. */
	setGear(index: number): Result<void>;
	/** How things are now. */
	snapshot(): ShiftingSnapshot;
	/** Stop sending commands. */
	stop(): void;
};

/**
 * What `RideShifting` needs: the total mass, a clock, the trainer command sender and a listener.
 */
export type RideShiftingInput = Readonly<{
	/** Rider plus bike in kg; shifting cannot start without it. */
	massKg: number | null;
	/** The current time. */
	clock: ClockPort;
	/** Sends a command to the trainer. */
	send: SendCommand;
	/** Hears about every change. */
	notify: (snapshot: ShiftingSnapshot) => void;
	/** The grade under the rider in percent, already scaled by course difficulty; 0 on a free ride. */
	grade?: () => number;
}>;

/**
 * Virtual shifting beside the recorder (decision D4). Each tick turns the measured cadence,
 * the gear and the grade into an ERG target and sends it when it changed enough; a shift is
 * sent at once. The cadence bailout drops to a light resistance when the rider stops. One
 * command is in flight at a time; a refused one is reported and retried later.
 */
export function RideShifting(input: RideShiftingInput): Result<ShiftingController> {
	const { massKg, clock, send, notify } = input;
	const gradeNow = input.grade ?? (() => 0);
	if (massKg === null || !Number.isFinite(massKg) || massKg <= 0)
		return err('Virtual shifting needs your body weight. Enter it to start.');
	let gear = DEFAULT_GEAR;
	let limited = false;
	let cadence: number | null = null;
	let target: number | null = null;
	let grade = gradeNow();
	let bailout: Bailout = NO_BAILOUT;
	let lastTick = clock.now();
	let stopped = false;

	/** The state of the gears for the screen. */
	const snapshot = (): ShiftingSnapshot => ({
		gear,
		label: gearLabel(gear),
		gearCount: GEAR_COUNT,
		ratio: ratioOf(gear),
		targetWatts: cadence === null ? null : target,
		grade,
		limited,
		bailout,
		trainer: { sent: trainer.accepted()?.command ?? null, error: trainer.error() }
	});
	/** Tells the screen the newest state. */
	const publish = () => {
		if (!stopped) notify(snapshot());
	};
	const trainer = trainerChannel(clock, send, publish);

	/** Recompute the target from the newest cadence; without cadence the last one holds. */
	function retarget() {
		grade = gradeNow();
		const next = shiftTarget(cadence, gear, grade, massKg);
		if (next !== null) target = next;
	}

	/** Sends the right resistance when it differs from the last one. */
	function control(rider = false) {
		if (trainer.busy() || stopped) return;
		const next = shiftCommand(target, bailout);
		if (!next) return;
		const last = trainer.accepted();
		const changed = !last || last.command.mode !== next.mode || last.command.value !== next.value;
		if ((rider && changed) || shouldSend(next, last, trainer.failedAt(), clock.now()))
			trainer.send(next);
	}

	/** Handles a change of gear: new target, straight to the trainer and the screen. */
	function moved() {
		retarget();
		trainer.forgetRefusal();
		control(true);
		publish();
	}

	const controller: ShiftingController = {
		/** Called every second with the newest cadence. */
		tick(cadenceRpm) {
			if (stopped) return;
			const now = clock.now();
			const seconds = Math.max(0, (now - lastTick) / 1000);
			lastTick = now;
			cadence = cadenceRpm !== null && Number.isFinite(cadenceRpm) ? cadenceRpm : null;
			bailout = trackCadence(bailout, cadence, seconds);
			retarget();
			control();
			publish();
		},
		/** Shifts up or down by a number of gears. */
		shift(by) {
			if (stopped) return;
			const result = shift(gear, by);
			gear = result.gear;
			limited = result.limited;
			moved();
		},
		/** Goes straight to one gear. */
		setGear(index) {
			if (stopped) return ok(undefined);
			const chosen = checkGear(index);
			if (!chosen.ok) return chosen;
			gear = chosen.value;
			limited = false;
			moved();
			return ok(undefined);
		},
		snapshot,
		/** Ends the shifting; nothing is sent after this. */
		stop() {
			stopped = true;
		}
	};
	publish();
	return ok(controller);
}
