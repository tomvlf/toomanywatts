// SPDX-License-Identifier: Apache-2.0
/**
 * @file Follows a road indoors: where the athlete is, how steep it is there, and what the trainer should
 * imitate.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import { formatKmRange } from '$lib/shared-kernel/format';

/**
 * Every kind of road that can be ridden indoors, with the words for one whose own name is unknown.
 * This is the only list of kinds: saving, the start screen and the activity page all read it.
 */
export const COURSE_KINDS = {
	/** A stored GPX route. */
	route: 'a route',
	/** A climb the athlete rode outside. */
	climb: 'a climb',
	/** A climb of the list of known climbs, which the athlete may never have ridden. */
	'catalog-climb': 'a climb',
	/** The road of a saved activity. */
	activity: 'an earlier ride'
} as const;
/** One of the kinds of road above. */
export type CourseKind = keyof typeof COURSE_KINDS;

/** Whether a word from storage or a form names a kind of road the app knows. */
export const isCourseKind = (kind: string): kind is CourseKind => Object.hasOwn(COURSE_KINDS, kind);

/** A part of a road, in metres from its start. */
export type CoursePart = Readonly<{ fromM: number; toM: number }>;
/** The shortest part that can be ridden, in metres. */
export const LEAST_PART_M = 500;

/** Where a course comes from: what kind of road it is, and the unique name of that road. */
export type CourseSource = Readonly<{
	/** The kind of road. */
	kind: CourseKind;
	/** The unique name of the road. */
	id: ID;
	/** Only this part of it; without it all of it. */
	part?: CoursePart;
}>;

/** Whether two distances form a part: both known, in order, and not before the start. */
export const isCoursePart = ({ fromM, toM }: CoursePart): boolean =>
	Number.isFinite(fromM) && Number.isFinite(toM) && fromM >= 0 && toM > fromM;

/** A course as riding follows it: a 10 m grid of altitude and grade from its start. */
export type CourseProfile = Readonly<{
	/** Where the road comes from. */
	source: CourseSource;
	/** Its name. */
	name: string;
	/** Its length in metres. */
	lengthM: number;
	/** Height and steepness every ten metres. */
	points: readonly ProfilePoint[];
}>;

/**
 * Cut a part out of a road. It is counted from 0 again, keeps its real heights and says in its name which
 * part it is. An end past the road stops at the road's own end.
 */
export function coursePart(whole: CourseProfile, part: CoursePart): Result<CourseProfile> {
	const { fromM } = part;
	const toM = Math.min(part.toM, whole.lengthM);
	// The end of a road is not a whole number of steps, so the last millimetres may be missing.
	if (!isCoursePart(part) || toM - fromM < LEAST_PART_M - 0.5)
		return err('This part of the road is too short to ride.');
	/** The road at exactly this distance, between the two points around it. */
	const at = (d: number): ProfilePoint => {
		const next = whole.points.findIndex((point) => point.d >= d);
		const b = whole.points[next < 0 ? whole.points.length - 1 : next]!;
		const a = whole.points[Math.max(0, next - 1)]!;
		const share = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0;
		return {
			d,
			alt: a.alt + (b.alt - a.alt) * share,
			grade: a.grade + (b.grade - a.grade) * share
		};
	};
	const inside = whole.points.filter(({ d }) => d > fromM && d < toM);
	return ok({
		source: { ...whole.source, part: { fromM, toM } },
		name: `${whole.name}, ${formatKmRange(fromM, toM)}`,
		lengthM: toM - fromM,
		points: [at(fromM), ...inside, at(toM)].map((point) => ({ ...point, d: point.d - fromM }))
	});
}

/** Share of the course grade sent to the trainer, in percent. */
export const DEFAULT_DIFFICULTY = 50;
/** How much one harder or easier tap changes the difficulty, in percentage points. */
export const DIFFICULTY_STEP = 10;
/** The trainer's simulated grade range; the device boundary refuses anything outside it. */
export const MAX_GRADE = 40;

/** Progress along a course: distance ridden, difficulty and whether it is done. */
export type CourseRide = Readonly<{
	/** Metres ridden along the course, from the trainer's measured speed only. */
	distanceM: number;
	/** How much of the slope the trainer imitates, in percent. */
	difficulty: number;
	/** Whether the end was reached. */
	done: boolean;
}>;

/** Start a course at 0 m. Refuses a course without a profile or a difficulty outside 0 to 100. */
export function startCourse(
	profile: CourseProfile,
	difficulty = DEFAULT_DIFFICULTY
): Result<CourseRide> {
	if (profile.points.length < 2 || !(profile.lengthM > 0))
		return err('This course has no profile to ride.');
	const checked = checkDifficulty(difficulty);
	return checked.ok ? ok({ distanceM: 0, difficulty: checked.value, done: false }) : checked;
}

/** Accept only whole percentages from 0 to 100. */
function checkDifficulty(value: number): Result<number> {
	return Number.isInteger(value) && value >= 0 && value <= 100
		? ok(value)
		: err('Difficulty is a whole percentage from 0 to 100.');
}

/**
 * Move along the course by the trainer's measured speed over `seconds`. Without a speed
 * reading the rider stays where they are: a position is never guessed. The end is reached once.
 */
export function advance(
	ride: CourseRide,
	profile: CourseProfile,
	speedKmh: number | null,
	seconds: number
): CourseRide {
	if (ride.done || speedKmh === null || !Number.isFinite(speedKmh) || speedKmh <= 0) return ride;
	if (!(seconds > 0)) return ride;
	const distanceM = Math.min(profile.lengthM, ride.distanceM + (speedKmh / 3.6) * seconds);
	return { ...ride, distanceM, done: distanceM >= profile.lengthM };
}

/** Course grade at a distance, interpolated between grid points. */
export function gradeAt(profile: CourseProfile, distanceM: number): number {
	const points = profile.points;
	if (distanceM <= points[0]!.d) return points[0]!.grade;
	let low = 0;
	let high = points.length - 1;
	if (distanceM >= points[high]!.d) return points[high]!.grade;
	while (high - low > 1) {
		const mid = (low + high) >> 1;
		if (points[mid]!.d <= distanceM) low = mid;
		else high = mid;
	}
	const a = points[low]!;
	const b = points[high]!;
	return a.grade + ((b.grade - a.grade) * (distanceM - a.d)) / (b.d - a.d);
}

/**
 * The grade to send: course grade times difficulty, rounded to 0.1 % and limited to the trainer
 * range, so a GPS spike in a route cannot become a refused command.
 */
export function trainerGrade(ride: CourseRide, profile: CourseProfile): number {
	const scaled = (gradeAt(profile, ride.distanceM) * ride.difficulty) / 100;
	const limited = Math.max(-MAX_GRADE, Math.min(MAX_GRADE, scaled));
	return Math.round(limited * 10) / 10 || 0;
}

/** Change difficulty by a step; the range ends are kept, not wrapped. */
export function changeDifficulty(ride: CourseRide, delta: number): Result<CourseRide> {
	return setDifficulty(ride, Math.max(0, Math.min(100, ride.difficulty + delta)));
}

/** Set the difficulty directly: a whole percent from 0 to 100. */
export function setDifficulty(ride: CourseRide, value: number): Result<CourseRide> {
	const checked = checkDifficulty(value);
	return checked.ok ? ok({ ...ride, difficulty: checked.value }) : checked;
}

/**
 * Slope commands: a change of at least MIN_DELTA_GRADE goes at once, a smaller one once
 * SLOPE_RESEND_MS has passed. An unchanged grade is never sent again.
 */
export const MIN_DELTA_GRADE = 0.3;
/** A small change waits this long, in milliseconds. */
export const SLOPE_RESEND_MS = 5000;
/** After the trainer refuses a slope, wait this long before sending again. */
export const SLOPE_RETRY_MS = 3000;

/** The last grade the trainer accepted, and when (ms). */
export type SentGrade = Readonly<{ grade: number; at: number }>;

/** Decide whether to send `next` now, given the last accepted grade and the last refusal. */
export function shouldSendGrade(
	next: number,
	last: SentGrade | null,
	failedAt: number | null,
	now: number
): boolean {
	if (failedAt !== null && now - failedAt < SLOPE_RETRY_MS) return false;
	if (!last) return true;
	// Grades are sent in 0.1 % steps; round the difference so 2.3 - 2 counts as 0.3.
	const delta = Math.round(Math.abs(next - last.grade) * 10) / 10;
	return delta >= MIN_DELTA_GRADE || (delta > 0 && now - last.at >= SLOPE_RESEND_MS);
}
