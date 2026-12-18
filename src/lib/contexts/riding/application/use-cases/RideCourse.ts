// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	advance,
	changeDifficulty,
	DIFFICULTY_STEP,
	gradeAt,
	shouldSendGrade,
	startCourse,
	trainerGrade,
	type CourseProfile,
	type CourseRide,
	type CourseSource,
	type SentGrade
} from '../../domain/course-ride';

/** Ask the trainer for a simulated grade in percent; a refusal comes back as an error. */
export type SendGrade = (grade: number) => Promise<Result<void>>;

/** What the cockpit shows of a course ride: where the rider is, the grade and the difficulty. */
export type CourseSnapshot = Readonly<{
	source: CourseSource;
	name: string;
	lengthM: number;
	distanceM: number;
	/** The course grade under the rider, before difficulty. */
	grade: number;
	difficulty: number;
	/** The grade the trainer should feel: the course grade scaled by difficulty, clamped. */
	target: number;
	done: boolean;
	/** The grade the trainer last accepted, and the last refusal, if any. */
	trainer: Readonly<{ sent: number | null; error: string | null }>;
}>;

/**
 * A running course ride: the cockpit ticks it with measured speed, the rider makes it harder or
 * easier, and it sends the resulting slope to the trainer.
 */
export type CourseController = {
	/** Call once per recorder tick with the trainer's measured speed in km/h, or null. */
	tick(speedKmh: number | null): void;
	harder(): Result<void>;
	easier(): Result<void>;
	snapshot(): CourseSnapshot;
	stop(): void;
};

/**
 * Ride a course indoors beside the recorder. Each tick moves the rider by the trainer's
 * measured speed and sends the grade under them, scaled by difficulty, when it changed
 * enough. One command is in flight at a time; a refused one is reported and retried later.
 * With virtual shifting the course sends nothing: shifting reads `target` for its ERG power.
 */
export function RideCourse(
	profile: CourseProfile,
	clock: ClockPort,
	send: SendGrade,
	notify: (snapshot: CourseSnapshot) => void,
	/** False when virtual shifting holds the trainer in ERG: the course then only moves and reports its grade. */
	controlTrainer = true
): Result<CourseController> {
	const started = startCourse(profile);
	if (!started.ok) return started;
	let ride: CourseRide = started.value;
	let last: SentGrade | null = null;
	let failedAt: number | null = null;
	let error: string | null = null;
	let inFlight = false;
	let lastTick = clock.now();
	let stopped = false;

	const snapshot = (): CourseSnapshot => ({
		source: profile.source,
		name: profile.name,
		lengthM: profile.lengthM,
		distanceM: ride.distanceM,
		grade: Math.round(gradeAt(profile, ride.distanceM) * 10) / 10,
		difficulty: ride.difficulty,
		target: trainerGrade(ride, profile),
		done: ride.done,
		trainer: { sent: last?.grade ?? null, error }
	});
	const publish = () => {
		if (!stopped) notify(snapshot());
	};

	async function dispatch(grade: number) {
		inFlight = true;
		const at = clock.now();
		let result: Result<void>;
		try {
			result = await send(grade);
		} catch (cause) {
			result = err(String(cause));
		}
		inFlight = false;
		if (result.ok) {
			last = { grade, at };
			failedAt = null;
			error = null;
		} else {
			failedAt = clock.now();
			error = result.error;
		}
		publish();
	}

	/** A finished course keeps its last grade; the rider decides what comes next. */
	function control(rider = false) {
		if (!controlTrainer || inFlight || stopped || ride.done) return;
		const next = trainerGrade(ride, profile);
		if ((rider && next !== last?.grade) || shouldSendGrade(next, last, failedAt, clock.now()))
			void dispatch(next);
	}

	function apply(result: Result<CourseRide>): Result<void> {
		if (!result.ok) return result;
		ride = result.value;
		failedAt = null;
		control(true);
		publish();
		return ok(undefined);
	}

	const controller: CourseController = {
		tick(speedKmh) {
			if (stopped) return;
			const now = clock.now();
			const seconds = Math.max(0, (now - lastTick) / 1000);
			lastTick = now;
			ride = advance(ride, profile, speedKmh, seconds);
			control();
			publish();
		},
		harder: () => apply(changeDifficulty(ride, DIFFICULTY_STEP)),
		easier: () => apply(changeDifficulty(ride, -DIFFICULTY_STEP)),
		snapshot,
		stop() {
			stopped = true;
		}
	};
	publish();
	control();
	return ok(controller);
}
