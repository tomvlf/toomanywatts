// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets the athlete ride a real road indoors: the trainer gets heavier uphill and lighter downhill.
 */

import { ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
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
	type CourseSource
} from '../../domain/course-ride';
import { trainerChannel } from '../trainer-channel';

/** Ask the trainer for a simulated grade in percent; a refusal comes back as an error. */
export type SendGrade = (grade: number) => Promise<Result<void>>;

/** What the cockpit shows of a course ride: where the rider is, the grade and the difficulty. */
export type CourseSnapshot = Readonly<{
	/** Where the road comes from. */
	source: CourseSource;
	/** Its name. */
	name: string;
	/** Its length in metres. */
	lengthM: number;
	/** Metres ridden so far. */
	distanceM: number;
	/** The course grade under the rider, before difficulty. */
	grade: number;
	/** How much of the slope the trainer imitates, in percent. */
	difficulty: number;
	/** The grade the trainer should feel: the course grade scaled by difficulty, clamped. */
	target: number;
	/** Whether the end was reached. */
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
	/** Imitate more of the slope. */
	harder(): Result<void>;
	/** Imitate less of the slope. */
	easier(): Result<void>;
	/** How things are now. */
	snapshot(): CourseSnapshot;
	/** Stop sending commands. */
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
	let lastTick = clock.now();
	let stopped = false;

	/** The state of the course for the screen. */
	const snapshot = (): CourseSnapshot => ({
		source: profile.source,
		name: profile.name,
		lengthM: profile.lengthM,
		distanceM: ride.distanceM,
		grade: Math.round(gradeAt(profile, ride.distanceM) * 10) / 10,
		difficulty: ride.difficulty,
		target: trainerGrade(ride, profile),
		done: ride.done,
		trainer: { sent: trainer.accepted()?.command ?? null, error: trainer.error() }
	});
	/** Tells the screen the newest state. */
	const publish = () => {
		if (!stopped) notify(snapshot());
	};
	const trainer = trainerChannel(clock, send, publish);

	/** A finished course keeps its last grade; the rider decides what comes next. */
	function control(rider = false) {
		if (!controlTrainer || trainer.busy() || stopped || ride.done) return;
		const next = trainerGrade(ride, profile);
		const sent = trainer.accepted();
		const last = sent && { grade: sent.command, at: sent.at };
		if (
			(rider && next !== last?.grade) ||
			shouldSendGrade(next, last, trainer.failedAt(), clock.now())
		)
			trainer.send(next);
	}

	/** Takes over a change by the rider and tells the trainer. */
	function apply(result: Result<CourseRide>): Result<void> {
		if (!result.ok) return result;
		ride = result.value;
		trainer.forgetRefusal();
		control(true);
		publish();
		return ok(undefined);
	}

	const controller: CourseController = {
		/** Called every second: moves on along the course at the rider's speed. */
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
		/** Ends the course; nothing is sent after this. */
		stop() {
			stopped = true;
		}
	};
	publish();
	control();
	return ok(controller);
}
