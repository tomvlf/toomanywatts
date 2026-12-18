// SPDX-License-Identifier: Apache-2.0
import { application, bus, devices, outdoor as outdoorApp } from './composition';
import { err, ok, type Result } from './shared-kernel/types';
import { append } from './shared-kernel/arrays';
import { SPORTS, sportId, type SportRegistry, type IndoorControl } from './shared-kernel/sports';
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
	RunWorkout,
	planFromProfile,
	type WorkoutController,
	type WorkoutPlan,
	type WorkoutRecord,
	type WorkoutSnapshot
} from './contexts/riding/application/use-cases/RunWorkout';
import {
	RideCourse,
	type CourseController,
	type CourseSnapshot
} from './contexts/riding/application/use-cases/RideCourse';
import {
	HandleControllerButton,
	type PressFeedback,
	type RunningRide
} from './contexts/riding/application/use-cases/HandleControllerButton';
import {
	RideShifting,
	type ShiftingController,
	type ShiftingSnapshot
} from './contexts/riding/application/use-cases/RideShifting';
import type { CourseProfile, CourseSource } from './contexts/riding/domain/course-ride';
import { courseProfiles } from './contexts/riding/infrastructure/acl/course-profiles';
import { workoutProfile } from './contexts/workouts/module';
import {
	rideSessionReader,
	rideSessionRepository
} from './contexts/persistence/infrastructure/repositories/ride-session.idb';
import {
	readSessionWorkout,
	readWorkoutRides
} from './contexts/riding/application/queries/session-workout';
import { readSessionCourse } from './contexts/riding/application/queries/session-course';
import { bikeWeight } from './contexts/riding/module';
import type { EarlierRide } from './contexts/analysis/application/queries/activity-detail';
import type { LapStats } from './contexts/analysis/application/queries/activity-streams';
import type { RunStep } from './contexts/riding/application/dto';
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
type Active = Extract<ReturnType<typeof StartSession>, { ok: true }>['value'];
type Compute = (input: PerformanceInput) => Promise<Result<Performance>>;
/** Run end-of-session analysis off the UI thread. Tests can inject the same pure computation. */
const analyze: Compute = performanceInWorker;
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
		return described.ok ? described.value.name.trim() || null : null;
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
	if (!samples.length) return err('Wait for a recorded second before saving.');
	if (session.trackId && !points.length)
		return err('No GPS fixes recorded. Check location permission.');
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
		// Store the calibration and actual load method together so later settings do not
		// silently change the meaning of this result. Paused or missed ticks add no time.
		const recording: Recording = {
			id: session.recordingId,
			...(title && { name: title }),
			// A trainer session is an indoor ride or run; outdoor ones name no kind.
			...(session.mode === 'indoor' && { kind: 'indoor' as const }),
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
			summary: summaryWithTrack(summary ?? null, track ? readTrackTotals(track) : null),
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
	return readInterruptedRides(rideCheckpointStore(), liveRides)();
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
	follow(workout: WorkoutController): void;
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
	try {
		const started = await startCockpit();
		if (!started.ok) discard();
		return started;
	} catch (error) {
		discard();
		return err(`Cannot start: ${String(error)}`);
	}

	async function startCockpit(): Promise<Result<Cockpit>> {
		// Install the save/review subscribers even if the cockpit was the first route opened.
		const app = await application();
		const hardware = await devices();
		// Reopen remembered devices the browser still permits; the ride does not wait for them.
		if (!simulate)
			void hardware.reconnectSaved().then((result) => {
				if (!result.ok) return;
				for (const { name, error } of result.value.failed)
					report(`Could not reconnect ${name}: ${error} Use Connect a device.`);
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
			report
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
				bus.on('SensorSample', ({ sample, protocol }) => {
					if (protocol === 'simulator') return;
					if (outdoor && !['rscs', 'cscs', 'cps', 'hrs'].includes(protocol)) return;
					active.receive(sample);
				})
			);
		}
		/** Downsampled incrementally: the map redraws every tick, however long the ride. */
		const livePath = liveDisplayPath();
		/** A held GPS watch reports paused without waiting for the next processed point. */
		let held = false;
		let workout: WorkoutController | undefined;
		let course: CourseController | undefined;
		let shifting: ShiftingController | undefined;
		/** One prescribed target per recorded sample, aligned with active.samples. */
		const targets: (number | null)[] = [];
		/** The workout step in effect for each recorded sample, aligned like the targets. */
		const steps: (number | null)[] = [];
		let tracking: TrackingSession | undefined;
		if (outdoor) {
			const startedTracking = await (
				await outdoorApp()
			).start({
				id: active.session.trackId!,
				sport,
				// Per-fix batches keep the newest processed point within riding's 2 s GPS
				// freshness window, so grade and auto-pause reach every tick.
				batchSize: 1,
				// Apply fresh sensor speed before the worker evaluates auto-pause. Otherwise
				// the cockpit and the track could disagree about whether the athlete is moving.
				transform: (fix) => active.withSensorSpeed(fix),
				onBatch: (points) => append(active.points, points),
				onError: report,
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
		timer.onerror = () => report('Timer unavailable. Stop and retry.');
		// A worker tick is a wake-up, not proof a second was measured. Riding consults the clock.
		timer.onmessage = () => {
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
		return ok({
			stop: discard,
			/** Freeze capture before analysis so the saved track and observations cannot drift. */
			save: async () => {
				// A held session flushes the fix buffer and stops the watch before the
				// atomic save, so the last fixes are not lost and no paused row is stored.
				if (tracking) {
					const flushed = await tracking.hold();
					if (!flushed.ok) return flushed;
					held = true;
				}
				stop();
				workout?.stop();
				course?.stop();
				shifting?.stop();
				// The recovery copy gets the last seconds too, in case this save fails and the tab dies.
				await checkpoints.flush();
				// Pad or trim so the targets line up with the samples analysis keeps.
				const aligned = active.samples.map((_, index) => targets[index] ?? null);
				const alignedSteps = active.samples.map((_, index) => steps[index] ?? null);
				const saved = await saveRecorded(
					active,
					thresholds,
					SPORTS,
					analyze,
					simulate,
					workout?.record(aligned, alignedSteps),
					course && { source: course.snapshot().source, name: course.snapshot().name }
				);
				if (saved.ok) forget();
				return saved;
			},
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
				if (outdoor || course || shifting) return;
				workout = next;
				// Seconds recorded before the workout started had no prescription.
				targets.length = steps.length = active.samples.length;
				targets.fill(null);
				steps.fill(null);
			}
		});
	}
}

/**
 * Resolve a workout into the steps the cockpit runs. Percent targets become watts only with the
 * FTP the rider confirmed on the start form; without it the plan keeps percentages and no ERG.
 */
export async function loadWorkoutPlan(
	workoutId: string,
	ftp: number | null
): Promise<Result<WorkoutPlan>> {
	try {
		await application();
		const profile = await workoutProfile(workoutId, ftp);
		return profile.ok ? ok(planFromProfile(profile.value, ftp)) : profile;
	} catch (error) {
		return err(`Cannot load the workout: ${String(error)}`);
	}
}

/**
 * Run a workout's steps on a started cockpit. Trainer targets go through the cockpit's own
 * control path, so the same device checks and simulator routing apply as for manual targets.
 * The caller forwards each recorder tick and stops the controller before save or discard.
 */
export function runWorkout(
	cockpit: Cockpit,
	plan: WorkoutPlan,
	notify: (snapshot: WorkoutSnapshot) => void
): Result<WorkoutController> {
	const run = RunWorkout(
		plan,
		browserClock,
		(command) => cockpit.control(command.mode, command.value),
		notify
	);
	if (run.ok) cockpit.follow(run.value);
	return run;
}

/** The route or climb a saved ride followed, by ID; null for an import or a ride without one. */
export function readRideCourse(recordingId: string): Promise<Result<CourseSource | null>> {
	return readSessionCourse(rideSessionReader())(recordingId);
}

/** One course the start form offers: a stored GPX route or one of the athlete's climbs. */
export type CourseOption = Readonly<{ source: CourseSource; name: string; lengthM: number | null }>;

/** Routes first, then the athlete's own climbs; catalog climbs have no altitude to ride. */
export async function listCourses(): Promise<Result<CourseOption[]>> {
	try {
		const [outdoorRoutes, app] = await Promise.all([outdoorApp(), application()]);
		const [routes, climbs] = await Promise.all([outdoorRoutes.listRoutes(), app.getClimbs()]);
		if (!climbs.ok) return climbs;
		return ok([
			...routes.map((route) => ({
				source: { kind: 'route' as const, id: route.id },
				name: route.name ?? 'Unnamed route',
				lengthM: null
			})),
			...climbs.value.map((climb) => ({
				source: { kind: 'climb' as const, id: climb.id },
				name: climb.name,
				lengthM: climb.distanceM
			}))
		]);
	} catch (error) {
		return err(`Cannot list courses: ${String(error)}`);
	}
}

/** Load a course's profile through riding's ACL; a refusal says why it cannot be ridden. */
export async function loadCourse(source: CourseSource): Promise<Result<CourseProfile>> {
	try {
		const [outdoorRoutes, app] = await Promise.all([outdoorApp(), application()]);
		return await courseProfiles({
			route: outdoorRoutes.getRouteProfile,
			climb: app.getClimbRideProfile
		}).load(source);
	} catch (error) {
		return err(`Cannot load the course: ${String(error)}`);
	}
}

/** Ride a course on a started indoor cockpit; slope commands go through its control path. */
export function rideCourse(
	cockpit: Cockpit,
	profile: CourseProfile,
	notify: (snapshot: CourseSnapshot) => void,
	/** False with virtual shifting: shifting then holds the trainer in ERG. */
	controlTrainer = true
): Result<CourseController> {
	const run = RideCourse(
		profile,
		browserClock,
		(grade) => cockpit.control('slope', grade),
		notify,
		controlTrainer
	);
	if (!run.ok) return run;
	const followed = cockpit.followCourse(run.value);
	if (!followed.ok) {
		run.value.stop();
		return followed;
	}
	return run;
}

/**
 * Rider plus bike in kg for virtual shifting: the body weight in effect now plus the bike from
 * Settings. Null when no body weight was ever entered; the start form then asks for one.
 */
export async function shiftingMass(): Promise<Result<number | null>> {
	const weight = await (await application()).readCurrentBodyWeight();
	if (!weight.ok) return weight;
	if (weight.value === null) return ok(null);
	const bike = bikeWeight()();
	return bike.ok ? ok(weight.value + bike.value) : bike;
}

/**
 * Save the body weight the start form asked for as today's threshold entry of this sport.
 * Today's entry, if any, keeps its thresholds: saving the same date replaces the entry.
 */
export async function saveBodyWeight(sport: string, weightKg: number): Promise<Result<void>> {
	const app = await application();
	const today = new Date(browserClock.now()).toISOString().slice(0, 10);
	const history = await app.readThresholdHistory(sport);
	if (!history.ok) return history;
	const existing = history.value.find(
		(entry) => new Date(entry.effectiveFrom).toISOString().slice(0, 10) === today
	);
	const saved = await app.recordThresholdEntry({
		sport,
		effectiveFrom: today,
		ftp: existing?.ftp ?? null,
		paceSeconds: existing?.paceSeconds ?? null,
		hr: existing?.hr ?? null,
		weightKg
	});
	return saved.ok ? ok(undefined) : saved;
}

/**
 * Shift virtual gears on a started indoor cockpit. ERG targets and the bailout resistance go
 * through its control path; on a course the grade comes from the course's scaled target.
 */
export function rideShifting(
	cockpit: Cockpit,
	massKg: number | null,
	course: CourseController | undefined,
	notify: (snapshot: ShiftingSnapshot) => void
): Result<ShiftingController> {
	const run = RideShifting({
		massKg,
		clock: browserClock,
		send: (command) => cockpit.control(command.mode, command.value),
		notify,
		...(course && { grade: () => course.snapshot().target })
	});
	if (!run.ok) return run;
	const followed = cockpit.followShifting(run.value);
	if (!followed.ok) {
		run.value.stop();
		return followed;
	}
	return run;
}

/**
 * Apply one controller press to what runs on the cockpit, then answer on the controller: one
 * buzz when it acted, the error pattern with a short notice when nothing took it.
 */
export function pressControllerButton(
	cockpit: Cockpit,
	ride: RunningRide,
	button: number,
	value: number
): Result<null | 'applied'> {
	const result = HandleControllerButton(ride)(button, value);
	if (result.ok && result.value === null) return ok(null);
	void cockpit.buzz(result.ok ? result.value! : 'error');
	return result.ok ? ok('applied') : result;
}

/** The workout a saved ride followed, as its activity page shows it. */
export type RideWorkout = Readonly<{
	record: WorkoutRecord;
	/** Null when the workout is no longer on this device or in the library. */
	name: string | null;
	/** The prescribed steps, resolved with the FTP the ride used; null when unavailable. */
	steps: readonly RunStep[] | null;
	/** Why the name or steps are missing, if they are. */
	problem: string | null;
}>;

/**
 * Find the workout a recording's ride followed and resolve its prescription with the FTP
 * that ride used. Null for an import or a ride without a workout. A workout deleted since
 * still shows its recorded laps; only its name and prescribed steps are missing then.
 */
export async function readRideWorkout(recordingId: string): Promise<Result<RideWorkout | null>> {
	const found = await readSessionWorkout(rideSessionReader())(recordingId);
	if (!found.ok) return found;
	if (!found.value) return ok(null);
	const record = found.value;
	const [described, plan] = await Promise.all([
		application().then((app) => app.get(record.workoutId)),
		loadWorkoutPlan(record.workoutId, record.ftp)
	]);
	const name = described.ok ? described.value.name : null;
	const problem = !plan.ok ? plan.error : !described.ok ? described.error : null;
	return ok({ record, name, steps: plan.ok ? plan.value.steps : null, problem });
}

/** Earlier rides of the workout a ride followed, and the newest one's step averages. */
export type EarlierWorkoutRides = Readonly<{
	/** Newest first, at most a handful. */
	rides: EarlierRide[];
	/** The newest earlier ride's laps; null when there is none. */
	previous: Readonly<{
		id: string;
		recordedAt: number;
		laps: WorkoutRecord['laps'];
		/** Null when that ride was saved before per-sample steps were kept, or on `error`. */
		stats: (LapStats | null)[] | null;
		error: string | null;
	}> | null;
}>;

/**
 * Find the earlier rides of a workout: riding knows which rides ran it, analysis which of
 * them came before this one. The newest one's samples are read once more for its step
 * averages; the worker then reloads this ride on its next request.
 */
export async function readEarlierWorkoutRides(
	recordingId: string,
	workoutId: string
): Promise<Result<EarlierWorkoutRides>> {
	try {
		const found = await readWorkoutRides(rideSessionReader())(workoutId);
		if (!found.ok) return found;
		const app = await application();
		const rides = await app.earlierRides(
			recordingId,
			found.value.map((ride) => ride.recordingId)
		);
		if (!rides.ok) return rides;
		const newest = rides.value[0];
		const record = newest && found.value.find((ride) => ride.recordingId === newest.id)?.workout;
		if (!newest || !record) return ok({ rides: rides.value, previous: null });
		let stats: (LapStats | null)[] | null = null;
		let error: string | null = null;
		if (record.steps) {
			const opened = await app.openActivityStreams(newest.id, {
				targetWatts: record.targetWatts,
				steps: record.steps
			});
			const laps = !opened.ok
				? opened
				: opened.value
					? await opened.value.laps(record.laps.map((lap) => lap.index))
					: err('That ride has no stored samples.');
			if (laps.ok) stats = laps.value;
			else error = laps.error;
		}
		return ok({
			rides: rides.value,
			previous: { id: newest.id, recordedAt: newest.recordedAt, laps: record.laps, stats, error }
		});
	} catch (error) {
		return err(`Cannot read the earlier rides of this workout: ${String(error)}`);
	}
}
