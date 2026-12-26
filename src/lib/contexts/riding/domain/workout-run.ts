// SPDX-License-Identifier: Apache-2.0
/**
 * @file A workout while it is being ridden: which step it is, how much time is left and what is asked. It
 * has no clock of its own; the ride tells it how many seconds have passed.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';

/**
 * A prescribed target at one end of a step. At most the fields the workout prescribes are set;
 * anything else is null and shows `--`. Percent is of threshold power (ride) or speed (run).
 */
export type RunTarget = Readonly<{
	/** Watts. */
	watts: number | null;
	/** % of threshold. */
	percent: number | null;
	/** Seconds per kilometre. */
	pace: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
}>;

/** One step of the workout being ridden. Ramps start and end at different targets; constant steps do not. */
export type RunStep = Readonly<{
	/** Its length in seconds. */
	seconds: number;
	/** Which part of the workout it is in. */
	phase: 'warmup' | 'main' | 'cooldown';
	/** What it asks at the start. */
	from: RunTarget;
	/** What it asks at the end. */
	to: RunTarget;
	/** Turns of the pedals, or steps, per minute; null when free. */
	cadence: number | null;
}>;

/** A workout ready to ride: its steps, and the FTP that turns percentage targets into watts. */
export type WorkoutPlan = Readonly<{
	/** The unique name of the workout. */
	workoutId: ID;
	/** The power the athlete can hold for about an hour; null when unknown. */
	ftp: number | null;
	/** The steps, in order. */
	steps: readonly RunStep[];
}>;

/** What happened to one step, in workout seconds. Kept for the ride summary and later laps. */
export type StepLog = Readonly<{
	/** Which step. */
	index: number;
	/** When it began. */
	startedAt: number;
	/** How long it was ridden. */
	seconds: number;
	/** How many seconds were added. */
	extendedBy: number;
	/** Whether the rest of it was skipped. */
	skipped: boolean;
}>;

/**
 * Execution state of a structured workout. The workout clock is separate from the recording:
 * pausing the workout holds the steps while the recorder keeps measuring what really happens.
 */
export type WorkoutRun = Readonly<{
	/** The workout. */
	plan: WorkoutPlan;
	/** The step it is at. */
	index: number;
	/** Seconds spent in the current step, fractional. */
	inStep: number;
	/** Seconds of workout time already completed before the current step. */
	before: number;
	/** Extra seconds added to each step by the rider. */
	extensions: readonly number[];
	/** Intensity as a whole percent of the prescription, 75–125 (Zwift-style FTP bias). */
	bias: number;
	/** Whether the trainer holds the power by itself. */
	erg: boolean;
	/** Whether the workout is paused. */
	paused: boolean;
	/** Whether the last step is over. */
	done: boolean;
	/** What happened to the steps so far. */
	log: readonly StepLog[];
	/** Every intensity in effect, from workout second 0, in workout seconds. */
	intensity: readonly IntensityChange[];
}>;

/** One intensity change, at workout seconds, kept for the saved ride. */
export type IntensityChange = Readonly<{ at: number; bias: number }>;

/** One step as ridden, for the saved ride: completed, skipped, or cut off by finishing early. */
export type WorkoutLap = Readonly<
	/** How the step ended. */
	Omit<StepLog, 'skipped'> & { status: 'completed' | 'skipped' | 'unfinished' }
>;

/**
 * What a ride keeps of the workout it followed. `targetWatts` lines up one to one with the
 * recording's samples; a second without a watt prescription is null, never zero.
 */
export type WorkoutRecord = Readonly<{
	/** The unique name of the workout. */
	workoutId: ID;
	/** The FTP that was used; null when unknown. */
	ftp: number | null;
	/** The steps as they were ridden. */
	laps: readonly WorkoutLap[];
	/** The changes of how hard it was. */
	intensity: readonly IntensityChange[];
	/** The power that was asked at each recorded second. */
	targetWatts: readonly (number | null)[];
	/**
	 * The step index in effect for each recorded sample, aligned like `targetWatts`; null
	 * before the workout started or after it ended. A paused workout keeps its step. Absent
	 * on rides saved before December 2026: their laps cannot be matched to samples.
	 */
	steps?: readonly (number | null)[];
}>;

/** Resolved target at the current second, after ramp interpolation and the intensity bias. */
export type ResolvedTarget = Readonly<{
	/** Watts. */
	watts: number | null;
	/** % of threshold. */
	percent: number | null;
	/** Seconds per kilometre. */
	pace: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
}>;

/** What the cockpit and the trainer command read of the run now; see `view`. */
export type RunView = Readonly<{
	/** The step it is at. */
	index: number;
	/** How many steps there are. */
	count: number;
	/** Which part of the workout it is in. */
	phase: RunStep['phase'];
	/** Whole seconds left in the current step, rounded up so 0 shows only at the boundary. */
	remaining: number;
	/** Seconds spent in the current step, fractional; drives the profile marker. */
	inStep: number;
	/** The length of the step in seconds, with what was added. */
	stepSeconds: number;
	/** Seconds of the workout that are done. */
	elapsed: number;
	/** The whole length in seconds. */
	total: number;
	/** Every step's seconds with its extensions, so the cockpit can place the ride on its disc. */
	durations: readonly number[];
	/** What is asked now. */
	target: ResolvedTarget;
	/** Turns of the pedals, or steps, per minute; null when free. */
	cadence: number | null;
	/** What comes next; null in the last step. */
	next: Readonly<{ seconds: number; target: ResolvedTarget; cadence: number | null }> | null;
	/** How hard it is, in percent of what the workout asks. */
	bias: number;
	/** Whether the trainer holds the power by itself. */
	erg: boolean;
	/** Whether the workout is paused. */
	paused: boolean;
	/** Whether the last step is over. */
	done: boolean;
}>;

/** The intensity range the rider can choose, in percent of the prescription. */
export const MIN_BIAS = 75;
/** The highest the athlete can choose. */
export const MAX_BIAS = 125;
/** Skipping in the last seconds of a step is refused: it is almost over and a tap is likely late. */
export const SKIP_LOCK_SECONDS = 3;
/** A back press early in a step goes to the previous step; later it restarts the current one. */
export const BACK_WINDOW_SECONDS = 3;
/** How much one extend press adds to the current step. */
export const EXTEND_SECONDS = 60;

/** Whether a value is a real number above zero. */
const positive = (value: number | null) => value !== null && Number.isFinite(value) && value > 0;

/** Validate the plan before any device is touched; never start an empty or malformed workout. */
export function startRun(plan: WorkoutPlan): Result<WorkoutRun> {
	if (!plan.steps.length) return err('This workout has no steps to run.');
	if (plan.steps.some((step) => !(Number.isFinite(step.seconds) && step.seconds > 0)))
		return err('Every workout step needs a positive duration.');
	if (plan.ftp !== null && !positive(plan.ftp))
		return err('FTP must be a positive number of watts.');
	return ok({
		plan,
		index: 0,
		inStep: 0,
		before: 0,
		extensions: plan.steps.map(() => 0),
		bias: 100,
		erg: canErg(plan),
		paused: false,
		done: false,
		log: [],
		intensity: [{ at: 0, bias: 100 }]
	});
}

/** ERG needs watts for every step: absolute targets or percentages with a known FTP. */
export function canErg(plan: WorkoutPlan): boolean {
	return plan.steps.every(
		(step) => watts(step.from, plan.ftp) !== null && watts(step.to, plan.ftp) !== null
	);
}

/** A target in watts; null when that cannot be worked out. */
function watts(target: RunTarget, ftp: number | null): number | null {
	if (positive(target.watts)) return target.watts;
	if (positive(target.percent) && positive(ftp))
		return ((target.percent as number) * (ftp as number)) / 100;
	return null;
}

/** The length of a step with what was added, in seconds. */
const duration = (run: WorkoutRun, index: number) =>
	(run.plan.steps[index]?.seconds ?? 0) + (run.extensions[index] ?? 0);

/** The value at a share of the way from one to the other. */
const lerp = (a: number | null, b: number | null, t: number) =>
	a === null || b === null ? null : a + (b - a) * t;

/**
 * Ramps follow the prescribed seconds and reach the end target at the step's last second, matching the
 * workout profile; an extension holds the ramp's end value.
 */
function resolve(run: WorkoutRun, index: number, inStep: number): ResolvedTarget {
	const step = run.plan.steps[index]!;
	const t = Math.min(1, Math.max(0, inStep / Math.max(1, step.seconds - 1)));
	const scale = run.bias / 100;
	const w = lerp(watts(step.from, run.plan.ftp), watts(step.to, run.plan.ftp), t);
	const p = lerp(step.from.percent, step.to.percent, t);
	return {
		watts: w === null ? null : Math.round(w * scale),
		percent: p === null ? null : Math.round(p * scale),
		pace: lerp(step.from.pace, step.to.pace, t),
		hr: lerp(step.from.hr, step.to.hr, t)
	};
}

/** Complete the current step and move on; the last step ends the workout. */
function finishStep(run: WorkoutRun, skipped: boolean): WorkoutRun {
	const seconds = skipped ? run.inStep : duration(run, run.index);
	const log: StepLog = {
		index: run.index,
		startedAt: run.before,
		seconds,
		extendedBy: run.extensions[run.index] ?? 0,
		skipped
	};
	const last = run.index >= run.plan.steps.length - 1;
	return {
		...run,
		index: last ? run.index : run.index + 1,
		inStep: last ? seconds : 0,
		before: last ? run.before : run.before + seconds,
		done: last,
		log: [...run.log, log]
	};
}

/** Move the workout clock forward by real elapsed seconds, crossing as many steps as needed. */
export function advance(run: WorkoutRun, seconds: number): WorkoutRun {
	if (run.paused || run.done || !(seconds > 0)) return run;
	let next: WorkoutRun = { ...run, inStep: run.inStep + seconds };
	while (!next.done && next.inStep >= duration(next, next.index)) {
		const overflow = next.inStep - duration(next, next.index);
		next = finishStep({ ...next, inStep: duration(next, next.index) }, false);
		if (!next.done) next = { ...next, inStep: overflow };
	}
	return next;
}

/**
 * Go to the next step. Refused when the workout is done or the step ends within
 * SKIP_LOCK_SECONDS.
 */
export function skip(run: WorkoutRun): Result<WorkoutRun> {
	if (run.done) return err('The workout is already complete.');
	if (duration(run, run.index) - run.inStep <= SKIP_LOCK_SECONDS)
		return err('This step is about to end.');
	return ok(finishStep(run, true));
}

/** Restart the current step, or go to the previous one when pressed right after a change. */
export function back(run: WorkoutRun): Result<WorkoutRun> {
	if (run.done) return err('The workout is already complete.');
	if (run.inStep < BACK_WINDOW_SECONDS && run.index > 0) {
		const previous = run.log.at(-1);
		const startedAt = previous?.startedAt ?? 0;
		return ok({
			...run,
			index: run.index - 1,
			inStep: 0,
			before: startedAt,
			log: run.log.slice(0, -1)
		});
	}
	return ok({ ...run, inStep: 0 });
}

/** Add time to the current step, EXTEND_SECONDS by default. */
export function extend(run: WorkoutRun, seconds = EXTEND_SECONDS): Result<WorkoutRun> {
	if (run.done) return err('The workout is already complete.');
	const extensions = [...run.extensions];
	extensions[run.index] = (extensions[run.index] ?? 0) + seconds;
	return ok({ ...run, extensions });
}

/** Change the intensity by whole percent steps; the range is fixed, never silently exceeded. */
export function changeBias(run: WorkoutRun, delta: number): Result<WorkoutRun> {
	const bias = run.bias + delta;
	if (!Number.isInteger(bias) || bias < MIN_BIAS || bias > MAX_BIAS)
		return err(`Intensity stays between ${MIN_BIAS}% and ${MAX_BIAS}%.`);
	const at = run.before + run.inStep;
	// Taps within the same workout second keep only the last value. Back can move the workout
	// clock earlier, so the history stays in the order the rider changed it, not sorted.
	const kept = run.intensity.at(-1)?.at === at ? run.intensity.slice(0, -1) : run.intensity;
	return ok({ ...run, bias, intensity: [...kept, { at, bias }] });
}

/** Turn ERG on or off. On needs every step in watts, which percentage targets get from the FTP. */
export function setErg(run: WorkoutRun, on: boolean): Result<WorkoutRun> {
	if (on && !canErg(run.plan)) return err('ERG needs your FTP for this workout.');
	return ok({ ...run, erg: on });
}

/** Pause or resume; a finished workout stays as it is. */
export const setPaused = (run: WorkoutRun, paused: boolean): WorkoutRun =>
	run.done ? run : { ...run, paused };

/** Read-only snapshot for the cockpit and the trainer command. */
export function view(run: WorkoutRun): RunView {
	const steps = run.plan.steps;
	const stepSeconds = duration(run, run.index);
	// Skipped time is gone: the total is what was ridden plus what is still prescribed.
	const total = run.done
		? run.before + run.inStep
		: steps.reduce(
				(sum, _, index) => (index > run.index ? sum + duration(run, index) : sum),
				run.before + stepSeconds
			);
	const upcoming = run.done ? undefined : steps[run.index + 1];
	return {
		index: run.index,
		count: steps.length,
		phase: steps[run.index]!.phase,
		remaining: run.done ? 0 : Math.ceil(stepSeconds - run.inStep - 1e-9),
		inStep: run.inStep,
		stepSeconds,
		elapsed: run.before + run.inStep,
		total,
		durations: steps.map((_, index) => duration(run, index)),
		target: resolve(run, run.index, run.inStep),
		cadence: steps[run.index]!.cadence,
		next: upcoming
			? {
					seconds: duration(run, run.index + 1),
					target: resolve(run, run.index + 1, 0),
					cadence: upcoming.cadence
				}
			: null,
		bias: run.bias,
		erg: run.erg,
		paused: run.paused,
		done: run.done
	};
}

/**
 * The workout part of a saved ride: logged steps plus the step in progress, if any time was
 * spent in it, marked unfinished. The caller supplies the per-sample targets and step
 * indexes it collected, both aligned with the recording's samples.
 */
export function recordOf(
	run: WorkoutRun,
	targetWatts: readonly (number | null)[],
	steps?: readonly (number | null)[]
): WorkoutRecord {
	const laps: WorkoutLap[] = run.log.map(({ skipped, ...lap }) => ({
		...lap,
		status: skipped ? 'skipped' : 'completed'
	}));
	if (!run.done && run.inStep > 0)
		laps.push({
			index: run.index,
			startedAt: run.before,
			seconds: run.inStep,
			extendedBy: run.extensions[run.index] ?? 0,
			status: 'unfinished'
		});
	return {
		workoutId: run.plan.workoutId,
		ftp: run.plan.ftp,
		laps,
		intensity: run.intensity,
		targetWatts,
		...(steps && { steps })
	};
}
