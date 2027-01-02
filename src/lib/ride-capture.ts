// SPDX-License-Identifier: Apache-2.0
/**
 * The ride capture session the cockpit drives: start, record, checkpoint, save, and the rides a
 * closed tab left unsaved. It binds riding's use cases to devices, GPS and storage.
 */
import { libraryName } from '$lib/shared-kernel/library-name';
import { application, bus, devices, outdoor as outdoorApp } from './composition';
import { err, ok, type Result } from './shared-kernel/types';
import { append } from './shared-kernel/arrays';
import {
	getSport,
	SPORTS,
	sportId,
	type SportRegistry,
	type IndoorControl
} from './shared-kernel/sports';
import type { LatLng } from './shared-kernel/value-objects';
import { PERFORMANCE_VERSION, summaryWithTrack } from './contexts/analysis/application/dto';
import { readTrackTotals } from './contexts/outdoor/application/queries/track-totals';
import type {
	Observation,
	Performance,
	PerformanceInput,
	Recording,
	Thresholds
} from './contexts/analysis/application/dto';
import type { TrackPoint } from './contexts/outdoor/application/dto';
import type { TrackingSession } from './contexts/outdoor/application/dto';
import { encodeTrack } from './contexts/outdoor/infrastructure/acl/polyline';
import { liveDisplayPath } from './contexts/outdoor/application/queries/display-path';
import type { RideSession } from './contexts/riding/application/dto';
import { StartSession } from './contexts/riding/application/use-cases/StartSession';
import { SaveSession } from './contexts/riding/application/use-cases/SaveSession';
import {
	type WorkoutController,
	type WorkoutRecord,
	type RunStep
} from './contexts/riding/application/use-cases/RunWorkout';
import { reviewWorkout, type WorkoutReview } from './contexts/riding/domain/ride-review';
import { everySecond, normalizedPower } from './shared-kernel/load-math';
import { type CourseController } from './contexts/riding/application/use-cases/RideCourse';
import { type PressFeedback } from './contexts/riding/application/use-cases/HandleControllerButton';
import { type ShiftingController } from './contexts/riding/application/use-cases/RideShifting';
import type { CourseSource } from './contexts/riding/domain/course-ride';
import { rideSessionRepository } from './contexts/persistence/infrastructure/repositories/ride-session.idb';
import { bikeWeight } from './contexts/riding/module';
import { CheckpointRide } from './contexts/riding/application/use-cases/CheckpointRide';
import {
	readInterruptedRides,
	type InterruptedRide
} from './contexts/riding/application/queries/interrupted-rides';
import { browserLiveRides } from './contexts/riding/infrastructure/gateways/live-rides';
import { rideCheckpointStore } from './contexts/persistence/infrastructure/repositories/ride-checkpoints.idb';
import { SimulatedTrainerGateway } from './contexts/devices/domain/ports';
import { browserClock } from './contexts/devices/infrastructure/gateways/clock';
import { performanceInWorker } from './contexts/analysis/infrastructure/performance-in-worker';

// Keep mutable capture state internal. The UI only gets snapshots and the Cockpit commands.
/** A started recording: its session, and the readings and positions gathered so far. */
type Active = Extract<ReturnType<typeof StartSession>, { ok: true }>['value'];
/** The calculation of a ride's figures at the end. Replaceable, so tests need no worker. */
type Compute = (input: PerformanceInput) => Promise<Result<Performance>>;
/** Run end-of-session analysis off the UI thread. Tests can inject the same pure computation. */
const analyze: Compute = performanceInWorker;
/** Machines that also report power, cadence or heart rate a sensor may measure at the same time. */
const TRAINERS = ['ftms', 'ant-fec'];
/** Each recording tab claims its ride, so no other tab offers it for recovery. */
const liveRides = browserLiveRides();
/** Report a recovery-copy cleanup failure where it stays visible after leaving the cockpit. */
const reportForgotten = (result: Result<void>) => {
	if (!result.ok) bus.emit('BackgroundTaskFailed', { message: result.error });
};

/** The followed workout's name as the ride's title; a workout that cannot be read gives none. */
async function workoutTitle(workoutId: string): Promise<string | null> {
	try {
		const described = await (await application()).get(workoutId);
		return described.ok ? libraryName(workoutId, described.value.name.trim()) || null : null;
	} catch {
		return null;
	}
}

/**
 * A number field the rider emptied binds null: that threshold was left blank, not set to
 * nothing. Recovery copies made before the cockpit dropped blank fields still hold null.
 */
const withoutBlanks = (thresholds: Thresholds): Thresholds =>
	Object.fromEntries(Object.entries(thresholds).filter(([, value]) => value != null));

/** The totals of a sport on level water, where a climb can only be noise. */
const withoutClimb = (totals: ReturnType<typeof summaryWithTrack>) =>
	totals && { ...totals, elevationGainM: null };

/**
 * Turn stopped capture buffers into an activity the detail page can open by recording ID.
 * Compute first: if analysis fails, no session is committed and the caller can retry.
 */
export async function saveRecorded(
	active: Pick<Active, 'session' | 'started' | 'samples' | 'points'>,
	entered: Thresholds,
	registry: SportRegistry = SPORTS,
	compute: Compute = analyze,
	simulated = false,
	workout?: WorkoutRecord,
	course?: Readonly<{ source: CourseSource; name: string }>
) {
	const { started, samples, points } = active;
	const thresholds = withoutBlanks(entered);
	const session = {
		...active.session,
		...(workout && { workout }),
		...(course && { course: course.source })
	};
	// A ride that never received a GPS fix still holds its sensor data: save it without a
	// track, dropping the trackId so the session, the recording and the event stay consistent.
	if (!points.length) delete session.trackId;
	if (!samples.length) return err('Wait for a recorded second before saving.');
	try {
		const result = await compute({ sport: session.sport, registry, samples, thresholds });
		if (!result.ok) return result;
		const { summary, ...performance } = result.value;
		// A course names the ride after itself, as a workout does.
		const title = workout
			? await workoutTitle(workout.workoutId)
			: course
				? course.name.trim() || null
				: null;
		const { tss, loadMethod, zoneMinutes } = performance;
		const found = getSport(session.sport, registry);
		const level = found.ok && found.value.level;
		const track = session.trackId
			? {
					id: session.trackId,
					sport: session.sport,
					startedAt: started,
					status: 'saved' as const,
					// Teleport re-acquisitions marked by the tracker end a segment here too.
					segments: splitSegments(points)
				}
			: undefined;
		const totals = summaryWithTrack(summary ?? null, track ? readTrackTotals(track) : null);
		// Store the calibration and actual load method together so later settings do not
		// silently change the meaning of this result. Paused or missed ticks add no time.
		const recording: Recording = {
			id: session.recordingId,
			...(title && { name: title }),
			// A trainer session is an indoor ride or run; outdoor ones name no kind, except in a boat.
			...(session.mode === 'indoor'
				? { kind: 'indoor' as const }
				: session.sport === 'row' && { kind: 'on-water' as const }),
			sport: session.sport,
			recordedAt: started,
			simulated,
			...(session.trackId && { trackId: session.trackId }),
			...(session.plannedSessionId && { plannedSessionId: session.plannedSessionId }),
			durationMinutes: samples.length / 60,
			samples,
			thresholds,
			tss,
			loadMethod,
			// Without FTP and measured power the zones are unknown, not zero minutes.
			zoneMinutesTotal: zoneMinutes?.total ?? null,
			z1z2Minutes: zoneMinutes?.z1z2 ?? null,
			z4plusMinutes: zoneMinutes?.z4plus ?? null,
			z5plusMinutes: zoneMinutes?.z5plus ?? null,
			performance,
			summary: level ? withoutClimb(totals) : totals,
			// Analyzed here with the session's own thresholds; the queue adopts it as done.
			analysis: {
				version: PERFORMANCE_VERSION,
				analyzedAt: browserClock.now(),
				thresholdSource: Object.values(thresholds).some((value) => value !== undefined)
					? 'session'
					: 'none',
				thresholdEntryIds: []
			}
		};
		// Stage all three records in one repository transaction. Coaching reads the
		// recording as soon as SaveSession publishes, so separate writes could race.
		const saved = await SaveSession(
			rideSessionRepository({ recording, track: track && encodeTrack(track) }),
			bus,
			registry
		)(session);
		return saved.ok ? ok(recording.id) : saved;
	} catch (error) {
		return err(`Cannot finish activity: ${String(error)}`);
	}
}

export type { InterruptedRide };

/** Unsaved rides whose tab closed or was killed, newest first; live rides in other tabs excluded. */
export function interruptedRides(): Promise<Result<InterruptedRide[]>> {
	return readInterruptedRides(rideCheckpointStore(), liveRides, (message) =>
		bus.emit('BackgroundTaskFailed', { message })
	)();
}

/**
 * Save a recovered ride as recorded up to its last recovery copy, then drop the copy. The
 * workout laps and targets are not part of the copy, so a recovered ride saves without them.
 */
export async function saveInterruptedRide(ride: InterruptedRide): Promise<Result<string>> {
	if (!ride.samples.length) return err('This ride has no recorded seconds to save.');
	try {
		// Install the save and review subscribers even if the cockpit was the first route opened.
		await application();
		const session = { ...ride.session, sport: sportId(ride.session.sport) };
		const saved = await saveRecorded(
			{ ...ride, session },
			ride.thresholds,
			SPORTS,
			analyze,
			ride.simulated
		);
		if (saved.ok) reportForgotten(await rideCheckpointStore().forget(ride.session.id));
		return saved;
	} catch (error) {
		return err(`Cannot save the unsaved ride: ${String(error)}`);
	}
}

/** Drop an unsaved ride for good, after the rider confirmed it. */
export function discardInterruptedRide(sessionId: string): Promise<Result<void>> {
	return rideCheckpointStore().forget(sessionId);
}

/** A tick can update the pause indicator or fix count without adding a measured second. */
export type LiveReading = { sample?: Observation; seconds: number; paused: boolean; fixes: number };
/** Split processed points into segments at every marked teleport re-acquisition. */
function splitSegments(points: readonly TrackPoint[]) {
	const segments: { points: TrackPoint[] }[] = [];
	let current: TrackPoint[] = [];
	for (const point of points) {
		if (point.split && current.length) {
			segments.push({ points: current });
			current = [];
		}
		current.push(point);
	}
	segments.push({ points: current });
	return segments;
}
/** What the finish screen shows before the ride is saved, computed once from frozen buffers. */
export type FinishReview = Readonly<{
	/** The ride's name: the workout's or course's title; empty for a free ride. */
	name: string;
	/** The workout's interval review; null without a workout. */
	workout: WorkoutReview | null;
	/** The prescription behind the review's rows and the disc at rest; null without a workout. */
	steps: readonly RunStep[] | null;
	/** The step durations with their extensions, for the disc at rest; null without a workout. */
	durations: readonly number[] | null;
	/** The ride's totals, from the same compute the save stores. */
	figures: Readonly<{
		/** Recorded time, without pauses. */
		seconds: number;
		/** Watts, counting hard moments more heavily than the plain average does; null when unknown. */
		normalizedPower: number | null;
		/** Watts. */
		averagePower: number | null;
		/** Training load: 100 points is one hour as hard as you can keep up for an hour. */
		load: number | null;
		/** Metres. */
		distanceM: number | null;
		/** Metres climbed. */
		climbedM: number | null;
	}>;
}>;

/**
 * One running ride as the cockpit page drives it: sensors, GPS, timers and the recovery copy,
 * stopped or saved through these calls.
 */
export type Cockpit = {
	/**
	 * Release device listeners, GPS and timers without committing any measurements, and drop
	 * the ride's recovery copy. After a successful save there is nothing left to drop.
	 */
	stop(): void;
	/** Stop capture and return the recording ID. On failure the caller can retry the same buffers. */
	save(): Promise<Result<string>>;
	/**
	 * Freeze the ride and compute its review once, without saving. The finish screen shows the
	 * review; a later save() stores the same computed result, so analysis never runs twice.
	 * On failure nothing was frozen and the caller can retry.
	 */
	finish(): Promise<Result<FinishReview>>;
	/**
	 * Stop the whole ride: the recording, the workout clock and, outside, the GPS watch. The
	 * seconds in between stay a gap. A failed GPS hold is reported and the ride stays paused.
	 */
	pause(): Promise<Result<void>>;
	/** Restart a paused ride. A failed GPS resume is reported and the ride stays paused. */
	proceed(): Promise<Result<void>>;
	/** Ask for a device target; success does not imply that the athlete reached it. */
	control(mode: IndoorControl, value: number): Promise<Result<void>>;
	/** Stop the GPS watch without storing anything; the atomic save stays possible. */
	hold(): Promise<Result<void>>;
	/** Restart a held GPS watch into a fresh segment. */
	resume(): Promise<Result<void>>;
	/** The recorded GPS path so far, downsampled for the live map. */
	path(): LatLng[];
	/** The newest recorded position, for the live map marker. */
	where(): LatLng | null;
	/**
	 * Run a workout on this cockpit's ticks. Each recorded second keeps the workout's target, and
	 * the saved session carries the workout record. Seconds before this call have no target.
	 */
	follow(workout: WorkoutController): Result<void>;
	/**
	 * Ride a course on this cockpit's ticks, indoors and without a workout. Each tick hands the
	 * course the trainer's measured speed; nothing about the course is recorded as a reading.
	 */
	followCourse(course: CourseController): Result<void>;
	/**
	 * Shift virtual gears on this cockpit's ticks, indoors and without a workout. Each tick hands
	 * shifting the measured cadence; its ERG targets are commands, never recorded as readings.
	 */
	followShifting(shifting: ShiftingController): Result<void>;
	/**
	 * Hand each press of a connected controller to `listener` until the ride ends or the returned
	 * disposer runs. Riding decides what a press does (HandleControllerButton).
	 */
	onControllerButton(listener: (button: number, value: number) => void): () => void;
	/** Vibrate the connected controller; best effort, a refusal changes nothing on the ride. */
	buzz(pattern: PressFeedback): Promise<Result<void>>;
};
/**
 * Own one cockpit run from explicit start to save or discard. Riding decides what to
 * record; this adapter connects its clock, devices and optional GPS to browser resources.
 * Startup failures return immediately; later stream failures go to the page via report.
 * A GPS refusal before the first fix ends the run: every resource is released, nothing is
 * kept, and end hands the browser's message back so the page can return to its start form.
 */
export async function beginActivity(
	sport: string,
	mode: RideSession['mode'],
	simulate: boolean,
	thresholds: Thresholds,
	update: (value: LiveReading) => void,
	report: (message: string) => void,
	end: (message: string) => void,
	plannedSession?: Required<Pick<RideSession, 'planId' | 'plannedSessionId'>>
): Promise<Result<Cockpit>> {
	if (plannedSession && simulate)
		return err('A simulated session cannot complete a planned session.');
	const cleanup: (() => void)[] = [];
	/** Drain subscriptions once, including resources acquired before a partial startup failure. */
	const stop = () => {
		for (const dispose of cleanup.splice(0)) dispose();
	};
	/** Drop the ride's recovery copy and claim; set once recording starts. */
	let forget = () => {};
	/** Release everything and keep nothing: no session, no recovery copy. */
	const discard = () => {
		stop();
		forget();
	};
	// Every failed start releases what it acquired, the background-analysis hold included.
	/** The last failure said to the page; a recovered GPS error lifts only its own note. */
	let lastSaid = '';
	/** Shows a message and remembers it. */
	const say = (message: string) => {
		lastSaid = message;
		report(message);
	};
	try {
		const started = await startCockpit();
		if (!started.ok) discard();
		return started;
	} catch (error) {
		discard();
		return err(`Cannot start: ${String(error)}`);
	}

	/** Gets everything ready for a ride: storage, devices and screen. */
	async function startCockpit(): Promise<Result<Cockpit>> {
		// Install the save/review subscribers even if the cockpit was the first route opened.
		const app = await application();
		const hardware = await devices();
		// Reopen remembered devices the browser still permits; the ride does not wait for them.
		if (!simulate)
			void hardware.reconnectSaved().then((result) => {
				if (!result.ok) return;
				for (const { name, error } of result.value.failed)
					say(`Could not reconnect ${name}: ${error} Use Connect a device.`);
			});
		// Simulated speed needs a real mass: the athlete's weight plus the bike, else speed stays null.
		const weight = simulate ? await app.readCurrentBodyWeight() : null;
		// The bike from Settings (9 kg until set); an unreadable setting leaves speed null.
		const bike = bikeWeight()();
		const simulator = simulate
			? SimulatedTrainerGateway({
					clock: browserClock,
					sport,
					massKg: weight?.ok && weight.value !== null && bike.ok ? weight.value + bike.value : null
				})
			: undefined;
		const outdoor = mode === 'outdoor';
		// From here on time only moves forward, also when the phone corrects its clock mid-ride.
		cleanup.push(browserClock.hold?.() ?? (() => {}));
		const session = StartSession(
			{
				id: crypto.randomUUID(),
				recordingId: crypto.randomUUID(),
				sport,
				mode,
				...plannedSession,
				...(outdoor && { trackId: crypto.randomUUID() })
			},
			browserClock
		);
		if (!session.ok) return session;
		const active = session.value;
		// Background analysis holds while a ride runs; every exit path releases it.
		bus.emit('RideStarted', { id: active.session.id });
		cleanup.push(() => bus.emit('RideEnded', { id: active.session.id }));
		// Keep a recovery copy about once a minute, so a tab the system kills keeps the ride.
		// The claim outlives stop() until the ride is saved or discarded: a save in progress
		// is never offered for recovery in another tab.
		const checkpoints = CheckpointRide(
			rideCheckpointStore(),
			browserClock,
			{ session: active.session, started: active.started, simulated: simulate, thresholds },
			active,
			say
		);
		const unclaim = liveRides.claim(active.session.id);
		let forgotten = false;
		forget = () => {
			if (forgotten) return;
			forgotten = true;
			unclaim();
			void checkpoints.forget().then(reportForgotten);
		};
		// A hidden page may be killed without warning: write what is new while it still runs.
		const page = globalThis.document;
		/** Stores the ride when the app goes to the background, because the phone may close it. */
		const onHidden = () => {
			if (page?.visibilityState === 'hidden') void checkpoints.flush();
		};
		page?.addEventListener('visibilitychange', onHidden);
		cleanup.push(() => page?.removeEventListener('visibilitychange', onHidden));
		if (simulator) {
			const connected = await simulator.connect('simulator');
			if (!connected.ok) return connected;
			cleanup.push(simulator.onSample(active.receive), () => void simulator.disconnect());
		} else {
			cleanup.push(
				// Never blend a simulator left open in Settings with real sensor data.
				// Outdoor sessions accept independent sensors, not trainer telemetry.
				bus.on('SensorSample', ({ id, sample, protocol }) => {
					if (protocol === 'simulator') return;
					if (outdoor && !['rscs', 'cscs', 'cps', 'hrs'].includes(protocol)) return;
					active.receive(sample, { id, trainer: TRAINERS.includes(protocol) });
				})
			);
		}
		/** Downsampled incrementally: the map redraws every tick, however long the ride. */
		const livePath = liveDisplayPath();
		/** A held GPS watch reports paused without waiting for the next processed point. */
		let held = false;
		/** Set while the whole ride is paused: no second is recorded, no target collected. */
		let paused = false;
		let workout: WorkoutController | undefined;
		let course: CourseController | undefined;
		let shifting: ShiftingController | undefined;
		/** One prescribed target per recorded sample, aligned with active.samples. */
		const targets: (number | null)[] = [];
		/** The workout step in effect for each recorded sample, aligned like the targets. */
		const steps: (number | null)[] = [];
		let tracking: TrackingSession | undefined;
		if (outdoor) {
			/** A transient GPS error, lifted by the next good fix unless a newer failure replaced it. */
			let gpsError: string | null = null;
			const startedTracking = await (
				await outdoorApp()
			).start({
				id: active.session.trackId!,
				sport,
				// Per-fix batches keep the newest processed point within riding's 2 s GPS
				// freshness window, so grade and auto-pause reach every tick.
				batchSize: 1,
				// Coarse phone positions make the distance, speed and climbing of a ride wrong.
				highAccuracy: true,
				// Apply fresh sensor speed before the worker evaluates auto-pause. Otherwise
				// the cockpit and the track could disagree about whether the athlete is moving.
				transform: (fix) => active.withSensorSpeed(fix),
				onBatch: (points) => {
					if (gpsError !== null && lastSaid === gpsError) say('');
					gpsError = null;
					append(active.points, points);
				},
				onError: (message) => {
					gpsError = message;
					say(message);
				},
				// Waiting cannot fix a refusal; transient errors keep going to report.
				onRefused: (message) => {
					discard();
					end(message);
				}
			});
			if (!startedTracking.ok) return startedTracking;
			tracking = startedTracking.value;
			cleanup.push(() => tracking?.discard());
		}
		const timer = new Worker(
			new URL('./contexts/riding/infrastructure/workers/timer.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		cleanup.push(() => timer.terminate());
		timer.onerror = () => say('Timer unavailable. Stop and retry.');
		// A worker tick is a wake-up, not proof a second was measured. Riding consults the clock.
		timer.onmessage = () => {
			if (paused) {
				// No second is recorded while paused, so no target or step is collected and the
				// arrays stay lined up with the samples. Every clock that measures since its own
				// last tick is kept fresh, so resuming does not jump.
				workout?.tick(null);
				course?.tick(null);
				shifting?.tick(null);
				update({ seconds: active.samples.length, paused: true, fixes: active.points.length });
				checkpoints.tick();
				return;
			}
			// Read the target that applied to the second being recorded, then advance the workout.
			const target = workout?.targetWatts() ?? null;
			const step = workout?.stepIndex() ?? null;
			const sample = active.tick();
			if (sample && workout) {
				targets.push(target);
				steps.push(step);
			}
			workout?.tick(sample?.cadence ?? null);
			// Indoors the speed is the trainer's own reading; without one the course holds.
			course?.tick(sample?.speedMps != null ? sample.speedMps * 3.6 : null);
			// After the course moved, so the target uses the grade under the rider now.
			shifting?.tick(sample?.cadence ?? null);
			update({
				sample,
				seconds: active.samples.length,
				paused: held || (!sample && !!active.points.at(-1)?.paused),
				fixes: active.points.length
			});
			checkpoints.tick();
		};
		// Translate descriptor control names into the gateway API only at the device boundary.
		const commands = {
			erg: 'setErgTarget',
			resistance: 'setResistance',
			slope: 'setSlope',
			speed: 'setSpeedTarget',
			incline: 'setIncline'
		} as const;
		/** Frozen buffers and the one compute both the finish screen and a save read. */
		let frozen: {
			performance: Performance;
			review: FinishReview;
			workout: WorkoutRecord | undefined;
			course: Readonly<{ source: CourseSource; name: string }> | undefined;
		} | null = null;
		/** Goes on after a pause, GPS first. */
		const proceed = async (): Promise<Result<void>> => {
			if (!paused) return ok(undefined);
			if (tracking && held) {
				const resumed = await tracking.resume();
				if (!resumed.ok) return resumed;
				held = false;
			}
			// Reset every clock that measures since its own last tick while still paused,
			// so the next tick counts only the time since the resume.
			workout?.tick(null);
			course?.tick(null);
			shifting?.tick(null);
			workout?.pause(false);
			paused = false;
			return ok(undefined);
		};
		/**
		 * Freeze capture and compute once. The finish screen reads the review; save() stores
		 * the same computed result, so the saved track and observations cannot drift and
		 * analysis never runs twice. Retried after a failure, when nothing was frozen.
		 */
		const freeze = async (): Promise<Result<FinishReview>> => {
			if (frozen) return ok(frozen.review);
			// A held session flushes the fix buffer and stops the watch before the
			// atomic save, so the last fixes are not lost and no paused row is stored.
			if (tracking && !held) {
				const flushed = await tracking.hold();
				if (!flushed.ok) return flushed;
				held = true;
			}
			// Hold the recording rather than end it: when the analysis fails, the rider can go on.
			const wasPaused = paused;
			paused = true;
			workout?.pause(true);
			// The recovery copy gets the last seconds too, in case this save fails and the tab dies.
			await checkpoints.flush();
			const computed = await analyze({
				sport: active.session.sport,
				registry: SPORTS,
				samples: active.samples,
				thresholds: withoutBlanks(thresholds)
			});
			if (!computed.ok) {
				if (wasPaused) return computed;
				const resumed = await proceed();
				return resumed.ok ? computed : err(`${computed.error} ${resumed.error}`);
			}
			stop();
			workout?.stop();
			course?.stop();
			shifting?.stop();
			// Pad or trim so the targets line up with the samples analysis keeps.
			const aligned = active.samples.map((_, index) => targets[index] ?? null);
			const alignedSteps = active.samples.map((_, index) => steps[index] ?? null);
			const record = workout?.record(aligned, alignedSteps);
			const courseInfo = course && {
				source: course.snapshot().source,
				name: course.snapshot().name
			};
			const prescription = workout?.steps() ?? null;
			const durations = workout?.snapshot().view.durations ?? null;
			const review: FinishReview = {
				name: record
					? ((await workoutTitle(record.workoutId)) ?? '')
					: courseInfo
						? courseInfo.name
						: '',
				workout:
					prescription && durations
						? reviewWorkout(
								active.samples.map((sample, index) => ({
									power: sample.power,
									target: aligned[index] ?? null,
									step: alignedSteps[index] ?? null
								})),
								prescription,
								durations
							)
						: null,
				steps: prescription,
				durations,
				figures: {
					seconds: active.samples.length,
					normalizedPower: normalizedPower(
						// The one-second grid the activity page uses, so both show the same number.
						everySecond(active.samples).map(({ at, power }) => ({ at, value: power }))
					),
					averagePower: computed.value.summary?.avgPower ?? null,
					load: computed.value.tss,
					distanceM: computed.value.summary?.distanceM ?? null,
					climbedM: computed.value.summary?.elevationGainM ?? null
				}
			};
			frozen = { performance: computed.value, review, workout: record, course: courseInfo };
			return ok(review);
		};
		return ok({
			stop: discard,
			finish: freeze,
			/** Freeze capture before analysis so the saved track and observations cannot drift. */
			save: async () => {
				const ready = await freeze();
				if (!ready.ok) return ready;
				const done = frozen;
				if (!done) return err('Cannot finish activity: nothing was computed.');
				const saved = await saveRecorded(
					active,
					thresholds,
					SPORTS,
					() => Promise.resolve(ok(done.performance)),
					simulate,
					done.workout,
					done.course
				);
				if (saved.ok) forget();
				return saved;
			},
			pause: async () => {
				if (paused) return ok(undefined);
				paused = true;
				// The workout clock stops with the ride; the trainer keeps its last target.
				workout?.pause(true);
				if (tracking) {
					const heldResult = await tracking.hold();
					if (heldResult.ok) held = true;
					else {
						// The ride stays paused; the failed hold is reported, not undone.
						await checkpoints.flush();
						return heldResult;
					}
				}
				// A rider may well close the tab here: the recovery copy gets the last seconds.
				await checkpoints.flush();
				return ok(undefined);
			},
			proceed,
			/** Check session eligibility before dispatching to a simulator or a capable live device. */
			control: (mode, value) =>
				active.control(mode, value, async (key, amount) => {
					if (simulator) return simulator[commands[key]](amount);
					const device = hardware.status
						.list()
						.find(
							(row) =>
								row.protocol !== 'simulator' && row.state === 'connected' && row.capabilities?.[key]
						);
					if (!device) return err('Connect a compatible device in Settings first.');
					return hardware.setMode(key, amount, device.protocol);
				}),
			hold: async () => {
				if (!tracking) return err('No GPS session to pause.');
				const result = await tracking.hold();
				if (result.ok) held = true;
				return result;
			},
			resume: async () => {
				if (!tracking) return err('No GPS session to resume.');
				const result = await tracking.resume();
				if (result.ok) held = false;
				return result;
			},
			path: () => livePath(active.points),
			where: () => {
				const last = active.points.at(-1);
				return last ? { lat: last.lat, lng: last.lng } : null;
			},
			followCourse: (next) => {
				if (outdoor) return err('A course is ridden indoors only.');
				if (workout) return err('A course cannot run beside a workout.');
				course = next;
				return ok(undefined);
			},
			onControllerButton: (listener) => {
				const off = bus.on('ControllerButton', ({ button, value }) => listener(button, value));
				cleanup.push(off);
				return off;
			},
			buzz: (pattern) => hardware.haptic(pattern),
			followShifting: (next) => {
				if (outdoor) return err('Virtual shifting works indoors only.');
				if (workout) return err('Virtual shifting cannot run beside a workout.');
				shifting = next;
				return ok(undefined);
			},
			follow: (next) => {
				if (outdoor) return err('A workout is ridden indoors only.');
				if (course) return err('A workout cannot run beside a course.');
				if (shifting) return err('A workout cannot run beside virtual shifting.');
				workout = next;
				// Seconds recorded before the workout started had no prescription.
				targets.length = steps.length = active.samples.length;
				targets.fill(null);
				steps.fill(null);
				return ok(undefined);
			}
		});
	}
}
