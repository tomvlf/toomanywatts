// SPDX-License-Identifier: Apache-2.0
/**
 * @file One ride as the screen sees it, from the start button until it is saved or thrown away.
 */

import type { BeforeNavigate } from '$app/navigation';
import { ok, type Result } from '$lib/shared-kernel/types';
import type { IndoorControl } from '$lib/shared-kernel/sports';
import type { Cockpit, FinishReview, LiveReading } from '$lib/activity';
import {
	accumulate,
	NO_TOTALS,
	shiftKey,
	stepKey,
	stepTarget,
	type RideTotals,
	type StepDirection
} from './cockpit';
import { messages } from './messages';
import {
	type RunStep,
	type WorkoutController,
	type WorkoutSnapshot
} from '../application/use-cases/RunWorkout';
import type { CourseController, CourseSnapshot } from '../application/use-cases/RideCourse';
import type { ShiftingController, ShiftingSnapshot } from '../application/use-cases/RideShifting';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';

/** The capture calls a ride needs, from `$lib/activity`; tests hand in fakes. */
export type RideCapture = Pick<
	typeof import('$lib/activity'),
	'beginActivity' | 'runWorkout' | 'rideCourse' | 'rideShifting' | 'pressControllerButton'
>;

/** The function that starts a recording. */
type Begin = RideCapture['beginActivity'];

/** What a ride session reaches outside itself. */
export type RideSessionDeps = Readonly<{
	/** The capture module, loaded on the first start so device and GPS work waits for a tap. */
	capture: () => Promise<RideCapture>;
	/** Hold the screen awake; a hold lost later is reported through `report`. */
	screen: () => {
		/** Keep the screen on until it is let go. */
		hold(report: (message: string) => void): Promise<Result<Readonly<{ release(): void }>>>;
	};
	/** Open a saved activity, once its recording is committed. */
	open: (recordingId: string, sport: string) => Promise<void>;
	/** Continue to where the rider was going, after a confirmed discard. */
	go: (url: URL) => Promise<void>;
}>;

/** A start the form prepared and checked: everything that must be read before any device work. */
export type RideRequest = Readonly<{
	/** The sport. */
	sport: string;
	/** On a trainer, or outside. */
	mode: 'indoor' | 'outdoor';
	/** Whether to use the simulator. */
	simulate: boolean;
	/** The thresholds of the athlete. */
	thresholds: Parameters<Begin>[3];
	/** The FTP for the zone pill; null without one or for a pace sport. */
	ftp: number | null;
	/** The planned session this ride is for, when there is one. */
	plannedSession?: Parameters<Begin>[7];
	/** The workout's steps, or why they could not load; undefined without a workout to run. */
	plan?: Result<Parameters<RideCapture['runWorkout']>[1]>;
	/** The course to follow; null rides free. */
	course: Parameters<RideCapture['rideCourse']>[1] | null;
	/** Rider plus bike for virtual shifting; null without shifting. */
	mass: number | null;
	/** Whether to keep the screen on. */
	keepAwake: boolean;
	/** The sport's trainer takes a resistance, for the hand-off when ERG is off. */
	resistance: boolean;
	/** Whether the app may set the machine; a rowing machine only reports. */
	driven: boolean;
}>;

/** The readings before a ride has started. */
const IDLE: LiveReading = { seconds: 0, paused: false, fixes: 0 };

/**
 * One ride on the cockpit, from start to save or discard: the recorder, what runs on it
 * (workout, course, shifting), manual trainer control, GPS hold and the leave guard. The
 * page renders this state and forwards the rider's actions.
 */
export class RideSession {
	active = $state.raw<Cockpit>();
	// Only the latest snapshot is reactive. The recorder keeps the growing sample and GPS buffers.
	live = $state.raw<LiveReading>(IDLE);
	// Energy and distance from measured power and speed only; `--` until measured.
	totals = $state.raw<RideTotals>(NO_TOTALS);
	// The FTP the session started with, for the zone pill; null without one.
	ftp = $state<number | null>(null);
	/** The sport's thresholds the ride started with (FTP, threshold pace); null until then. */
	thresholds = $state<Parameters<Begin>[3] | null>(null);
	mode = $state<'indoor' | 'outdoor'>('indoor');
	// A stopped recorder is retained for save retries, but must no longer accept control changes.
	busy = $state(false);
	/** A trainer command waits for its answer: no second one meanwhile, but Pause and Finish work. */
	#commanding = false;
	stopped = $state(false);
	/** Set while the whole ride is paused: recording, workout clock and GPS watch all stop. */
	paused = $state(false);
	/** The finish screen's review, once the ride froze; null while riding. */
	review = $state.raw<FinishReview | null>(null);
	gpsHeld = $state(false);
	error = $state('');
	status = $state('');
	// Discarding drops unsaved data, so it takes a second, deliberate tap.
	confirmDiscard = $state(false);
	/** Where the rider tried to go mid-ride; confirming the discard continues there. */
	leavingTo = $state.raw<URL | null>(null);
	// Focus view by default during a session; "App" shows the app navigation again.
	showApp = $state(false);
	showDevices = $state(false);
	workout = $state.raw<WorkoutController>();
	snapshot = $state.raw<WorkoutSnapshot>();
	steps = $state.raw<readonly RunStep[]>([]);
	/** Why a linked workout is not running; the ride still records. */
	workoutNotice = $state('');
	/** A course ride's controller, profile and latest state; a course never runs beside a workout. */
	course = $state.raw<CourseController>();
	courseSnapshot = $state.raw<CourseSnapshot>();
	coursePoints = $state.raw<readonly ProfilePoint[]>([]);
	/** Virtual shifting: ERG from gear, cadence and grade; a free ride or a course, never a workout. */
	shifting = $state.raw<ShiftingController>();
	shiftingSnapshot = $state.raw<ShiftingSnapshot>();
	/** The last controller press that nothing on the cockpit could take; cleared by the next one. */
	controllerNotice = $state('');
	/** The rider's own trainer control: which one and its target. */
	command = $state<IndoorControl>();
	target = $state<number | null>(null);
	/** Countdown beeps play here; the page creates it inside the Start tap. */
	audio = $state.raw<AudioContext>();
	/** With ERG on the workout drives the trainer, and a course does; otherwise the rider does. */
	manual = $derived((!this.workout || !this.snapshot?.view.erg) && !this.course && !this.shifting);
	/** A running workout takes over the live card, its steps and the control dock. */
	workoutShown = $derived(!!this.workout && !!this.snapshot && !this.stopped);

	#deps: RideSessionDeps;
	// Reactive: the page derives the ridden sport's descriptor from it once a ride starts.
	#sport = $state('');
	#resistance = false;
	/** The running request to keep the screen on. */
	#wake: { release(): void } | undefined;
	/** Set once the recording is committed, so opening the saved activity is never held. */
	#committed = false;
	#disposed = false;

	constructor(deps: RideSessionDeps) {
		this.#deps = deps;
	}

	/** True once the page is gone; a pending start must not acquire anything after that. */
	get disposed() {
		return this.#disposed;
	}

	/** The sport this ride started with; '' before the first start. */
	get sport() {
		return this.#sport;
	}

	/**
	 * Prepare and begin a ride as one busy step. `prepare` reads and checks what the start form
	 * needs, reporting through `error`, and returns null to stay on the form.
	 */
	async start(prepare: () => Promise<RideRequest | null>) {
		if (this.busy) return;
		this.busy = true;
		try {
			const request = await prepare();
			if (request && !this.#disposed) await this.#begin(request);
		} catch (reason) {
			this.error = messages().cannot_start(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** Start the recording, and then the workout, the road or the gears. */
	async #begin(request: RideRequest) {
		const capture = await this.#deps.capture();
		if (this.#disposed) return;
		this.ftp = request.ftp;
		this.thresholds = request.thresholds;
		this.mode = request.mode;
		this.#sport = request.sport;
		this.#resistance = request.resistance;
		const plan = request.plan;
		this.workoutNotice =
			plan && !plan.ok ? messages().recording_without_workout(plan.error) : '';
		const result = await capture.beginActivity(
			request.sport,
			request.mode,
			request.simulate,
			request.thresholds,
			(next) => {
				this.live = next;
				this.totals = accumulate(this.totals, {
					seconds: next.seconds,
					paused: next.paused,
					power: next.sample?.power,
					speedMps: next.sample?.speedMps
				});
			},
			(message) => (this.error = message),
			// A refused location ends the ride unsaved; the start form shows why and what works.
			(message) => {
				if (this.#disposed) return;
				this.discard();
				this.error = message;
			},
			request.plannedSession
		);
		if (!result.ok) {
			this.error = result.error;
			return;
		}
		const cockpit = result.value;
		if (this.#disposed) {
			cockpit.stop();
			return;
		}
		this.active = cockpit;
		if (request.keepAwake) void this.#holdScreen(cockpit);
		// A connected controller steers what runs; a press with nothing to act on says so.
		cockpit.onControllerButton((button, value) => {
			if (this.stopped || this.active !== cockpit) return;
			const ride = {
				shifting: this.shifting,
				course: this.course,
				workout: this.workout,
				// Pause and resume act on the whole ride, so the port starts the async pause and
				// answers at once; a failed GPS hold is reported through `error` and stays paused.
				pause: (paused: boolean) => {
					if (paused) void this.pause();
					else void this.proceed();
					return ok(undefined);
				}
			};
			const pressed = capture.pressControllerButton(cockpit, ride, button, value);
			if (pressed.ok && pressed.value === null) return;
			this.controllerNotice = pressed.ok ? '' : pressed.error;
		});
		if (request.course) {
			// With shifting the course only moves and reports its grade; shifting holds ERG.
			const run = capture.rideCourse(
				cockpit,
				request.course,
				(next) => (this.courseSnapshot = next),
				request.mass === null
			);
			if (!run.ok) this.error = messages().recording_without_course(run.error);
			else {
				this.coursePoints = request.course.points;
				this.course = run.value;
			}
		}
		if (request.mass !== null) {
			const run = capture.rideShifting(
				cockpit,
				request.mass,
				this.course,
				(next) => (this.shiftingSnapshot = next)
			);
			if (!run.ok) this.error = messages().recording_without_shifting(run.error);
			else this.shifting = run.value;
		}
		if (plan?.ok) {
			const run = capture.runWorkout(
				cockpit,
				plan.value,
				(next) => this.#workoutSnapshot(next),
				request.driven
			);
			if (!run.ok) this.workoutNotice = messages().recording_without_workout(run.error);
			else {
				this.steps = plan.value.steps;
				this.workout = run.value;
				// Without watts the workout cannot drive the trainer; the rider sets resistance.
				if (!run.value.snapshot().view.erg) this.manualResistance();
			}
		}
	}

	/** Hold the screen for this cockpit; a refusal is reported and the ride records on. */
	async #holdScreen(cockpit: Cockpit) {
		const held = await this.#deps.screen().hold((message) => {
			if (!this.#disposed) this.error = message;
		});
		if (!held.ok) {
			if (!this.#disposed && this.active === cockpit) this.error = held.error;
			return;
		}
		if (this.#disposed || this.active !== cockpit || this.stopped) held.value.release();
		else this.#wake = held.value;
	}

	/** Let the screen go dark again. */
	#releaseScreen() {
		this.#wake?.release();
		this.#wake = undefined;
	}

	/** Stop the sound. */
	#closeAudio() {
		void this.audio?.close().catch(() => {});
		this.audio = undefined;
	}

	/**
	 * Freeze the ride for the finish screen: capture and the controllers stop, the screen lock
	 * releases, and the review is computed once. The ride is retained for save or discard; a
	 * failed freeze is reported and the ride goes on.
	 */
	async finish() {
		if (!this.active || this.busy || this.stopped) return;
		this.busy = true;
		this.error = '';
		try {
			const result = await this.active.finish();
			if (!result.ok) this.error = result.error;
			else {
				this.review = result.value;
				this.stopped = true;
				this.#releaseScreen();
			}
		} catch (reason) {
			this.error = messages().cannot_finish(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** Stop once, retain unsaved data on failure, and open the recording only after commit. */
	async save() {
		if (!this.active || this.busy) return;
		this.busy = this.stopped = true;
		this.error = this.status = '';
		this.workout?.stop();
		this.course?.stop();
		this.shifting?.stop();
		// The ride is over; a save retry does not need a lit screen.
		this.#releaseScreen();
		try {
			const saved = await this.active.save();
			if (!saved.ok) this.error = saved.error;
			else if (!this.#disposed) {
				this.#committed = true;
				await this.#deps.open(saved.value, this.#sport);
			}
		} catch (reason) {
			this.error = messages().cannot_open_saved(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** Report command acceptance, not attainment: actual measured output still comes from sensors. */
	async apply() {
		const { active, command, target } = this;
		if (!active || !command || target === null || this.busy || this.#commanding) return;
		this.#commanding = true;
		this.error = this.status = '';
		try {
			const result = await active.control(command, target);
			if (!result.ok) this.error = result.error;
			else {
				const m = messages();
				this.status = m.accepted(m.control_labels[command], target);
			}
		} catch (reason) {
			this.error = messages().control_failed(String(reason));
		} finally {
			this.#commanding = false;
		}
	}

	/** One tap or key press changes the target by one step and sends it; no typing mid-interval. */
	step(direction: StepDirection) {
		if (!this.command || this.busy || this.#commanding) return;
		const next = stepTarget(this.command, this.target, direction);
		if (next === null) return;
		this.target = next;
		void this.apply();
	}

	/** Hand the trainer to the rider at the resistance the workout left it on. The displayed
	 * target stays empty until the trainer accepts a resistance command, never an optimistic
	 * value; #workoutSnapshot fills it from the accepted command. */
	manualResistance() {
		if (!this.#resistance) return;
		this.command = 'resistance';
		this.target = null;
	}

	/** Keep the newest state of the workout. */
	#workoutSnapshot(next: WorkoutSnapshot) {
		this.snapshot = next;
		const sent = next.trainer.sent;
		if (sent?.mode === 'resistance' && this.command === 'resistance' && this.target === null)
			this.target = sent.value;
	}

	/** The cockpit's keys: gears with shifting, difficulty on a course, else the manual target. */
	key(event: KeyboardEvent) {
		// A running workout owns the keyboard; its panel maps the keys.
		if (this.workout && !this.stopped) return;
		// With shifting, ArrowUp and ArrowDown change gear; − and + stay on difficulty (D11).
		if (this.shifting && !this.stopped && !this.busy) {
			const gear = shiftKey(event);
			if (gear) {
				event.preventDefault();
				this.shifting.shift(gear);
				return;
			}
			// Shifting holds the trainer: no manual target step may compete with it.
			if (!this.course) return;
		}
		// On a course, − and + change difficulty.
		if (this.course && !this.stopped) {
			const direction = this.busy ? null : stepKey(event);
			if (!direction) return;
			event.preventDefault();
			const changed = direction > 0 ? this.course.harder() : this.course.easier();
			if (!changed.ok) this.error = changed.error;
			return;
		}
		const { active, command, target } = this;
		if (!active || this.stopped || this.busy || this.mode !== 'indoor') return;
		if (!command || target === null) return;
		const direction = stepKey(event);
		if (!direction) return;
		event.preventDefault();
		this.step(direction);
	}

	/**
	 * Leaving the page releases the cockpit, which drops every unsaved second. Hold any
	 * navigation while a recording exists: in-app links, back and forward ask through the
	 * discard confirmation; closing or reloading the tab gets the browser's leave prompt.
	 */
	guard({ cancel, type, to }: BeforeNavigate) {
		if (!this.active || this.#committed) return;
		cancel();
		if (type === 'leave' || !to) return;
		this.leavingTo = to.url;
		this.confirmDiscard = true;
	}

	/** Discard releases resources without passing the buffers to the save pipeline. */
	discard() {
		const destination = this.leavingTo;
		this.leavingTo = null;
		this.workout?.stop();
		this.workout = this.snapshot = undefined;
		this.course?.stop();
		this.course = this.courseSnapshot = undefined;
		this.shifting?.stop();
		this.shifting = this.shiftingSnapshot = undefined;
		this.controllerNotice = '';
		this.coursePoints = [];
		this.steps = [];
		this.workoutNotice = '';
		this.#closeAudio();
		this.#releaseScreen();
		this.active?.stop();
		this.active = undefined;
		this.stopped = false;
		this.paused = false;
		this.gpsHeld = false;
		this.confirmDiscard = false;
		this.error = this.status = '';
		this.live = IDLE;
		this.totals = NO_TOTALS;
		this.thresholds = null;
		this.review = null;
		this.showApp = this.showDevices = false;
		// The rider confirmed leaving mid-ride: continue to the page they chose. The URL is
		// SvelteKit's own navigation target, already resolved against the base path.
		if (destination) void this.#deps.go(destination);
	}

	/** Keep recording after a discard or leave request. */
	keepRecording() {
		this.leavingTo = null;
		this.confirmDiscard = false;
	}

	/**
	 * Pause the whole ride: the recording, the workout clock and, outside, the GPS watch. The
	 * ride shows as paused at once; a failed GPS hold is reported and the ride stays paused.
	 * Pausing twice, or after the ride stopped, does nothing.
	 */
	async pause() {
		if (!this.active || this.busy || this.paused || this.stopped) return;
		this.paused = true;
		this.busy = true;
		this.error = '';
		try {
			const result = await this.active.pause();
			if (!result.ok) this.error = result.error;
		} catch (reason) {
			this.error = messages().cannot_pause(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** Restart a paused ride. A failed resume is reported and the ride stays paused. */
	async proceed() {
		if (!this.active || this.busy || !this.paused || this.stopped) return;
		this.busy = true;
		this.error = '';
		try {
			const result = await this.active.proceed();
			if (!result.ok) {
				this.error = result.error;
				return;
			}
			this.paused = false;
		} catch (reason) {
			this.error = messages().cannot_resume(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** Pause the GPS watch without storing anything; the ride itself keeps running. */
	async hold() {
		const active = this.active;
		if (!active || this.busy) return;
		this.busy = true;
		this.error = '';
		try {
			const result = await active.hold();
			if (!result.ok) this.error = result.error;
			else this.gpsHeld = true;
		} catch (reason) {
			this.error = messages().cannot_pause_gps(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** Restart a held GPS watch; recording continues in a fresh segment. */
	async resume() {
		const active = this.active;
		if (!active || this.busy) return;
		this.busy = true;
		this.error = '';
		try {
			const result = await active.resume();
			if (!result.ok) this.error = result.error;
			else this.gpsHeld = false;
		} catch (reason) {
			this.error = messages().cannot_resume_gps(String(reason));
		} finally {
			this.busy = false;
		}
	}

	/** The page is gone: stop everything this ride holds. A pending start stops on its own. */
	dispose() {
		this.#disposed = true;
		this.workout?.stop();
		this.course?.stop();
		this.shifting?.stop();
		this.active?.stop();
		this.#closeAudio();
		this.#releaseScreen();
	}
}
