// SPDX-License-Identifier: Apache-2.0
/**
 * What runs on a started cockpit: workout steps, a course, virtual shifting and controller
 * presses, plus the reads the start form needs for them (workout plan, courses, weight).
 */
import { application, outdoor as outdoorApp } from './composition';
import { getLocale, type Locale } from './shared-kernel/locale';
import { err, ok, type Result } from './shared-kernel/types';
import {
	RunWorkout,
	planFromProfile,
	type WorkoutController,
	type WorkoutPlan,
	type WorkoutSnapshot
} from './contexts/riding/application/use-cases/RunWorkout';
import {
	RideCourse,
	type CourseController,
	type CourseSnapshot
} from './contexts/riding/application/use-cases/RideCourse';
import {
	HandleControllerButton,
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
import { bikeWeight } from './contexts/riding/module';
import { browserClock } from './contexts/devices/infrastructure/gateways/clock';
import type { Cockpit } from './ride-capture';
import { hasHeights } from './contexts/outdoor/application/dto';

/** The plan and course shapes the start screen draws and hands over to a start. */
export type { WorkoutPlan } from './contexts/riding/application/use-cases/RunWorkout';
export type { CourseProfile, CourseSource } from './contexts/riding/domain/course-ride';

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
 * A machine that takes no targets is not `driven`. The caller forwards each recorder tick and stops the controller before save or discard.
 */
export function runWorkout(
	cockpit: Cockpit,
	plan: WorkoutPlan,
	notify: (snapshot: WorkoutSnapshot) => void,
	driven = true
): Result<WorkoutController> {
	const run = RunWorkout(
		plan,
		browserClock,
		(command) => cockpit.control(command.mode, command.value),
		notify,
		driven
	);
	if (run.ok) {
		const followed = cockpit.follow(run.value);
		if (!followed.ok) {
			// The cockpit refused the controller: stop it rather than record a frozen workout.
			run.value.stop();
			return followed;
		}
	}
	return run;
}

/** One course the start form offers: a stored GPX route or one of the athlete's climbs. */
export type CourseOption = Readonly<{ source: CourseSource; name: string; lengthM: number | null }>;

/** What a route without a name is called. */
const UNNAMED_ROUTE: Record<Locale, string> = {
	en: 'Unnamed route',
	fr: 'Itinéraire sans nom',
	nl: 'Naamloze route'
};

/**
 * Routes with heights first, then the athlete's own climbs. The climbs of the catalog are not in this list: there
 * are thousands, and each has its own Start on the Climbs page.
 */
export async function listCourses(): Promise<Result<CourseOption[]>> {
	try {
		const [outdoorRoutes, app] = await Promise.all([outdoorApp(), application()]);
		const [routes, climbs] = await Promise.all([outdoorRoutes.listRoutes(), app.getClimbs()]);
		if (!climbs.ok) return climbs;
		return ok([
			...routes.filter(hasHeights).map((route) => ({
				source: { kind: 'route' as const, id: route.id },
				name: route.name ?? UNNAMED_ROUTE[getLocale()],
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
			climb: app.getClimbRideProfile,
			'catalog-climb': app.getCatalogClimbRideProfile,
			activity: app.getActivityRideProfile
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
