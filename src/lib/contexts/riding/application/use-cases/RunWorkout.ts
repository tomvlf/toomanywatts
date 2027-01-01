// SPDX-License-Identifier: Apache-2.0
/**
 * @file Leads the athlete through a workout and sets the trainer for every step. "ERG" is the mode in
 * which the trainer holds a fixed power by itself.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { WorkoutProfileDto } from '../../../workouts/application/queries/workout-profile';
import {
	advance,
	back,
	changeBias,
	extend,
	recordOf,
	setErg,
	setPaused,
	skip,
	startRun,
	view,
	type RunStep,
	type RunTarget,
	type RunView,
	type StepLog,
	type WorkoutPlan,
	type WorkoutRecord,
	type WorkoutRun
} from '../../domain/workout-run';
import {
	MANUAL_RESISTANCE,
	NO_BAILOUT,
	desiredCommand,
	shouldSend,
	trackCadence,
	type Bailout,
	type TrainerCommand
} from '../../domain/trainer-control';
import { trainerChannel } from '../trainer-channel';

export type { RunStep, RunView, StepLog, TrainerCommand, WorkoutPlan, WorkoutRecord };
export { MANUAL_RESISTANCE };

/** Send one trainer target; success means the device accepted it, not that the rider holds it. */
export type SendCommand = (command: TrainerCommand) => Promise<Result<void>>;

/** The trainer's side of the snapshot: what it last accepted and whether the last try failed. */
export type TrainerState = Readonly<{
	/** The last command the trainer accepted; null before the first. */
	sent: TrainerCommand | null;
	/** Why the last command was refused; null when none was. */
	error: string | null;
}>;

/** What the workout panel shows after each tick: the step, the bailout, the trainer and the log. */
export type WorkoutSnapshot = Readonly<{
	/** The current step and the time that is left. */
	view: RunView;
	/** Whether the trainer was made light because the athlete stopped pedalling. */
	bailout: Bailout;
	/** What the trainer last accepted or refused. */
	trainer: TrainerState;
	/** What happened to the steps so far. */
	log: readonly StepLog[];
}>;

/** The target of a step in the form this part uses. */
const target = (from: WorkoutProfileDto['segments'][number]['from']): RunTarget => ({
	watts: from.watts,
	percent: from.percent,
	pace: from.pace,
	hr: from.hr
});

/** Turn the workouts profile query into a plan. Only the prescribed segments are used. */
export function planFromProfile(profile: WorkoutProfileDto, ftp: number | null): WorkoutPlan {
	const steps: RunStep[] = profile.segments.map((segment) => ({
		seconds: segment.end - segment.start,
		phase: segment.phase,
		from: target(segment.from),
		to: target(segment.to),
		cadence: segment.cadence ?? null
	}));
	return { workoutId: profile.id, ftp, steps };
}

/**
 * Run a structured workout alongside the recorder. Each timer tick advances the workout by the
 * real time since the last tick, updates the cadence bailout and sends the trainer a new target
 * when it changed enough. One command is in flight at a time, except the hand-off to the rider,
 * which queues behind it. A refused one is reported and retried later, never shown as accepted.
 * A machine that is not `driven`, such as a rowing machine, gets no command at all: the workout only
 * tells what to do, and its slow strokes are never mistaken for a rider who stops pedalling.
 */
export function RunWorkout(
	plan: WorkoutPlan,
	clock: ClockPort,
	send: SendCommand,
	notify: (snapshot: WorkoutSnapshot) => void,
	driven = true
): Result<WorkoutController> {
	const started = startRun(plan);
	if (!started.ok) return started;
	let run: WorkoutRun = started.value;
	let bailout: Bailout = NO_BAILOUT;
	let lastTick = clock.now();
	let stopped = false;
	/** Leaving ERG is pending until the trainer accepts a resistance command. */
	let handoff = false;

	/** The state of the workout for the screen. */
	const snapshot = (): WorkoutSnapshot => ({
		view: view(run),
		bailout,
		trainer: { sent: trainer.accepted()?.command ?? null, error: trainer.error() },
		log: run.log
	});
	/** Tells the screen the newest state. */
	const publish = () => {
		if (!stopped) notify(snapshot());
	};
	const trainer = trainerChannel(clock, send, publish);

	/**
	 * Send what the workout wants now, if it differs enough from the last accepted target.
	 * A rider action sends any change at once: the ramp throttle is for the clock, not for taps.
	 */
	function control(rider = false) {
		if (!driven || trainer.busy() || stopped) return;
		const current = view(run);
		const last = trainer.accepted();
		// A refused hand-off must not be forgotten: while ERG is off and no resistance command
		// has been accepted, the trainer may still hold ERG watts, so retry on later ticks.
		if (handoff && !current.erg) {
			if (last?.command.mode === 'resistance') handoff = false;
			else {
				const next: TrainerCommand = { mode: 'resistance', value: MANUAL_RESISTANCE };
				if (rider || shouldSend(next, last, trainer.failedAt(), clock.now())) trainer.send(next);
				return;
			}
		}
		const next = desiredCommand(current, bailout);
		const changed =
			next !== null &&
			(last === null || last.command.mode !== next.mode || last.command.value !== next.value);
		if ((rider && changed) || shouldSend(next, last, trainer.failedAt(), clock.now()))
			trainer.send(next!);
		// A tap during an in-flight command is picked up by the next tick.
	}

	/** Takes over a change by the rider and tells the trainer. */
	function apply(result: Result<WorkoutRun>): Result<void> {
		if (!result.ok) return result;
		run = result.value;
		// A rider action changes the target at once; it must not wait out a resend interval.
		trainer.forgetRefusal();
		control(true);
		publish();
		return ok(undefined);
	}

	const controller: WorkoutController = {
		/** Called every second: moves the workout on. */
		tick(cadence) {
			if (stopped) return;
			const now = clock.now();
			const seconds = Math.max(0, (now - lastTick) / 1000);
			lastTick = now;
			run = advance(run, seconds);
			if (driven && run.erg && !run.paused && !run.done)
				bailout = trackCadence(bailout, cadence, seconds);
			control();
			publish();
		},
		skip: () => apply(skip(run)),
		back: () => apply(back(run)),
		extend: () => apply(extend(run)),
		bias: (delta) => apply(changeBias(run, delta)),
		pause: (paused) => apply(ok(setPaused(run, paused))),
		/** Switches ERG on or off; with ERG the trainer holds the power itself. */
		erg(on) {
			if (!driven) return err('This machine cannot be set by the app.');
			const result = setErg(run, on);
			if (!result.ok) return result;
			run = result.value;
			bailout = NO_BAILOUT;
			trainer.forgetRefusal();
			// Leaving ERG hands the trainer to the rider at a light, stated resistance. It is sent at
			// once, also behind a command in flight: the trainer answers commands in order, so a
			// target the rider sets next lands after it. The intent stays pending until a resistance
			// command is accepted, so a refusal is retried instead of leaving ERG watts held.
			if (!on) {
				handoff = true;
				trainer.send({ mode: 'resistance', value: MANUAL_RESISTANCE });
			} else {
				handoff = false;
				control(true);
			}
			publish();
			return ok(undefined);
		},
		snapshot,
		steps: () => plan.steps,
		targetWatts: () => (run.done ? null : view(run).target.watts),
		stepIndex: () => (run.done ? null : run.index),
		record: (targetWatts, steps) => recordOf(run, targetWatts, steps),
		/** Ends the workout; nothing is sent after this. */
		stop() {
			stopped = true;
		}
	};
	publish();
	control();
	return ok(controller);
}

/**
 * A running workout: the cockpit ticks it with cadence, and the rider's keys and controller
 * buttons skip, go back, extend, change intensity, pause and switch ERG.
 */
export type WorkoutController = {
	/** Call once per recorder tick with the newest cadence, or null when none was measured. */
	tick(cadence: number | null): void;
	/** Go to the next step. */
	skip(): Result<void>;
	/** Start the step again, or go to the one before. */
	back(): Result<void>;
	/** Make this step a minute longer. */
	extend(): Result<void>;
	/** Make the whole workout harder or easier, in percent points. */
	bias(delta: number): Result<void>;
	/** Pause the workout, or continue it. */
	pause(paused: boolean): Result<void>;
	/** Let the trainer hold the power, or not. */
	erg(on: boolean): Result<void>;
	/** How things are now. */
	snapshot(): WorkoutSnapshot;
	/** The prescription this controller runs, for the finish screen's review and disc. */
	steps(): readonly RunStep[];
	/** The prescribed watts right now, with intensity applied; null after the end or without watts. */
	targetWatts(): number | null;
	/** The step being ridden right now, also while paused; null after the end. */
	stepIndex(): number | null;
	/**
	 * What the saved ride keeps of this workout, with the per-sample targets and step indexes
	 * the cockpit collected.
	 */
	record(
		targetWatts: readonly (number | null)[],
		steps?: readonly (number | null)[]
	): WorkoutRecord;
	/** Stop sending commands and notifications; the trainer keeps its last target. */
	stop(): void;
};
