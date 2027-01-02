// SPDX-License-Identifier: Apache-2.0
/**
 * The start shelf: the records on offer, in the owner's order, each with the name and one line
 * it shows and what its play button starts. The loading is injected, so the assembly is unit
 * tested without a browser; a failed read costs only its own record and says why in one line.
 */
import { libraryName } from '$lib/shared-kernel/library-name';
import { formatNumber, hours } from '$lib/shared-kernel/format';
import { climbedAlong } from '$lib/contexts/outdoor/application/dto';
import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
import { GPS_UNAVAILABLE } from '$lib/contexts/app-shell/ui/permission-help';
import type { CourseProfile, CourseSource, WorkoutPlan } from '$lib/activity';
import type { SportDescriptor } from '$lib/shared-kernel/sports';
import { sportId, sportName } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';
import { isCourseKind } from '$lib/contexts/riding/application/dto';
import { messages } from '$lib/contexts/riding/ui/messages';
import { courseDisc, workoutDisc, type RideDisc } from '$lib/contexts/riding/ui/record/ride-pieces';

/** The planned-session link the page was opened with. */
export type PlannedLink = Readonly<{ planId: string; plannedSessionId: string }>;

/** One course the shelf and the options sheet offer. */
export type CourseOption = Readonly<{
	/** Where the road comes from: a stored route or a climb. */
	source: CourseSource;
	/** The name. */
	name: string;
	/** Its length, in metres; null when unknown. */
	lengthM: number | null;
}>;

/** One record on the shelf: what it is called, what it shows, what its play button starts. */
export type ShelfRecord = Readonly<{
	/** The unique name of the record. */
	id: string;
	/** What kind of ride it is. */
	kind: 'workout' | 'course' | 'free' | 'outside';
	/** The name on the record; the play button's accessible name is `Start ${name}`. */
	name: string;
	/** The one line under the name. */
	line: string;
	/** The sport this record starts. */
	sport: string;
	/** On the trainer or outside. */
	mode: 'indoor' | 'outdoor';
	/** The workout to run, with the planned-session link when it came from one. */
	workoutId?: string;
	/** The plan and the workout in it. */
	plannedSession?: PlannedLink;
	/** The prescription this record was built from, for the change check at start. */
	prescription?: CoachDecision['session'];
	/** The course to follow. */
	course?: CourseSource;
	/** The disc drawn at rest; null draws the plain vinyl. */
	disc: RideDisc | null;
	/** A course disc's tones are the road's steepness, not the power zones. */
	road?: boolean;
	/** Why this record cannot start; its play button is disabled while it stands. */
	reason?: string;
}>;

/** `route:<id>` or `climb:<id>` from the options select; '' and anything else ride free. */
export function courseFrom(choice: string): CourseSource | null {
	const at = choice.indexOf(':');
	const kind = choice.slice(0, at);
	const id = choice.slice(at + 1);
	if (at <= 0 || !id) return null;
	return isCourseKind(kind) ? { kind, id } : null;
}

/** The total seconds of a plan's steps. */
export function planSeconds(plan: WorkoutPlan): number {
	return plan.steps.reduce((sum, step) => sum + step.seconds, 0);
}

/** The disc of a workout record at rest. */
function planDisc(plan: WorkoutPlan, ftp: number | null): RideDisc {
	return workoutDisc(
		plan.steps,
		plan.steps.map((step) => step.seconds),
		ftp,
		null
	);
}

/** The first record: the opened workout, or the planned session the page came with. */
export function openedRecord(input: {
	/** The unique name of the workout. */
	workoutId: string;
	/** The name. */
	name: string;
	/** The sport. */
	sport: string;
	/** The steps of the workout. */
	plan: WorkoutPlan;
	/** The FTP in watts; null when unknown. */
	ftp: number | null;
	/** The plan and the workout in it, when it came from there. */
	link?: PlannedLink;
	/** What the coach advised. */
	prescription?: CoachDecision['session'];
}): ShelfRecord {
	return {
		id: `opened-${input.workoutId}`,
		kind: 'workout',
		name: libraryName(input.workoutId, input.name) || input.workoutId,
		line: input.prescription
			? hours(input.prescription.minutes)
			: hours(planSeconds(input.plan) / 60),
		sport: input.sport,
		mode: 'indoor',
		workoutId: input.workoutId,
		plannedSession: input.link,
		prescription: input.prescription,
		disc: planDisc(input.plan, input.ftp)
	};
}

/** Today's planned session, when the coach recommends one with a workout. */
export function todayRecord(input: {
	/** The coach's decision for today. */
	decision: CoachDecision;
	/** The name of the workout. */
	name: string;
	/** The steps of the workout. */
	plan: WorkoutPlan;
	/** The FTP in watts; null when unknown. */
	ftp: number | null;
}): ShelfRecord | null {
	const session = input.decision.session;
	if (!session?.workoutId) return null;
	return {
		id: `today-${session.id}`,
		kind: 'workout',
		name: libraryName(session.workoutId, input.name) || session.workoutId,
		line: messages().today_line(hours(session.minutes)),
		sport: sportId(session.sport),
		mode: 'indoor',
		workoutId: session.workoutId,
		plannedSession: {
			planId: input.decision.planId,
			plannedSessionId: session.id
		},
		prescription: session,
		disc: planDisc(input.plan, input.ftp)
	};
}

/**
 * A planned session whose workout cannot be read: still offered, as an empty record. The ride
 * records without steps, says so, and completes the session.
 */
export function unreadRecord(
	planned: NonNullable<CoachDecision['session']>,
	link: PlannedLink,
	descriptor: SportDescriptor,
	line: string
): ShelfRecord {
	return {
		id: `planned-${planned.id}`,
		kind: 'workout',
		name: messages().planned_sport(sportName(descriptor.id, descriptor.label).toLowerCase()),
		line,
		sport: sportId(planned.sport),
		mode: 'indoor',
		workoutId: planned.workoutId ?? undefined,
		plannedSession: link,
		prescription: planned,
		disc: null
	};
}

/**
 * The length and climbing of a course as the shelf says it: "8.4 km at 6.7%". Climbing counts as on
 * the Routes page, so the small bumps of a flat road add up to nothing.
 */
export function courseLine(profile: CourseProfile): string {
	const { lengthM, points } = profile;
	const grade = lengthM > 0 ? ((climbedAlong(points).at(-1) ?? 0) / lengthM) * 100 : 0;
	return messages().course_line(
		formatNumber(lengthM / 1000, 1, true),
		formatNumber(grade, 1, true)
	);
}

/** The unique name of a road's record; a part of a road is another road than the whole. */
const courseId = ({ kind, id, part }: CourseSource) =>
	`course-${kind}-${id}${part ? `-${part.fromM}-${part.toM}` : ''}`;

/** The record of one road, from its name and its heights. */
export function courseRecord(input: {
	/** The road. */
	option: CourseOption;
	/** The heights along the road. */
	profile: CourseProfile;
	/** The sport. */
	sport: string;
}): ShelfRecord {
	return {
		id: courseId(input.option.source),
		kind: 'course',
		name: input.option.name,
		line: courseLine(input.profile),
		sport: input.sport,
		mode: 'indoor',
		course: input.option.source,
		disc: courseDisc(input.profile.points, input.profile.lengthM, null),
		road: true
	};
}

/** The free record: always on offer, an empty record, no plan. */
export function freeRecord(sport: string, descriptor: SportDescriptor): ShelfRecord {
	const m = messages();
	return {
		id: `free-${sport}`,
		kind: 'free',
		name: m.free_sport(sportName(descriptor.id, descriptor.label)),
		line: m.indoor,
		sport,
		mode: 'indoor',
		disc: null
	};
}

/** The outside record: when the sport has GPS; without location support it stays, disabled. */
export function outsideRecord(
	sport: string,
	descriptor: SportDescriptor,
	gpsAvailable: boolean
): ShelfRecord | null {
	if (!descriptor.outdoorSensors.includes('gps')) return null;
	const m = messages();
	return {
		id: `outside-${sport}`,
		kind: 'outside',
		name: m.outside,
		line: m.gps_on,
		sport,
		mode: 'outdoor',
		disc: null,
		reason: gpsAvailable ? undefined : GPS_UNAVAILABLE
	};
}

/**
 * The shelf in the owner's order: the opened workout, today's planned session (unless it is
 * the first record already), the course, the free ride or run, and outside. A rider who came for
 * the free one, or for one road, gets that first.
 */
export function shelfRecords(input: {
	/** The workout the rider came for. */
	opened: ShelfRecord | null;
	/** Today's planned workout. */
	today: ShelfRecord | null;
	/** The road on the trainer. */
	course: ShelfRecord | null;
	/** The free ride or run. */
	free: ShelfRecord;
	/** The ride or run outside. */
	outside: ShelfRecord | null;
	/** The rider came for the free ride or run, so it stands first. */
	freeFirst?: boolean;
	/** The road the rider pressed Start on; null when they came for something else. */
	asked?: ShelfRecord | null;
}): ShelfRecord[] {
	const records: ShelfRecord[] = [];
	if (input.asked) records.push(input.asked);
	if (input.freeFirst) records.push(input.free);
	if (input.opened) records.push(input.opened);
	// Today's session is skipped when the opened record already is that workout.
	if (input.today && input.today.workoutId !== input.opened?.workoutId) records.push(input.today);
	// The same road is never offered twice.
	if (input.course && input.course.id !== input.asked?.id) records.push(input.course);
	if (!input.freeFirst) records.push(input.free);
	if (input.outside) records.push(input.outside);
	return records;
}

/** What the shelf loads, injected so the assembly is tested without a browser. */
export type ShelfDeps = Readonly<{
	/** Reads a workout. */
	getWorkout: (id: string) => Promise<Result<{ name: string; sport: string }>>;
	/** Reads the steps of a workout. */
	loadPlan: (id: string, ftp: number | null) => Promise<Result<WorkoutPlan>>;
	/** Reads the roads to choose from. */
	listCourses: () => Promise<Result<readonly CourseOption[]>>;
	/** Reads the heights along a road. */
	loadCourse: (source: CourseSource) => Promise<Result<CourseProfile>>;
	/** Reads the coach's decision for today. */
	coachOverview: () => Promise<Result<{ decision: CoachDecision } | null>>;
}>;

/** What the shelf is assembled from, all chosen on the start screen. */
export type ShelfInput = Readonly<{
	/** The workout the rider came for. */
	workoutLink?: string;
	/** The planned workout the rider came for. */
	link?: PlannedLink;
	/** The chosen sport. */
	sport: string;
	/** What the app knows about that sport. */
	descriptor: SportDescriptor;
	/** The threshold field, parsed per record sport for the discs' heights. */
	threshold: string;
	/** The road the rider pressed Start on, on another page. */
	course?: CourseSource;
	/** The road chosen in the options. */
	courseChoice: string;
	/** Whether this device can tell where it is. */
	gpsAvailable: boolean;
	/** Whether the rider came for the free ride. */
	freeFirst?: boolean;
}>;

/** The loaded shelf, and the plan state the page shows above it. */
export type ShelfState = Readonly<{
	/** The records to show. */
	records: ShelfRecord[];
	/** The roads to choose from. */
	courses: readonly CourseOption[];
	/** The coach's decision for today; null when unknown. */
	decision: CoachDecision | null;
	/** The planned session the link names, once checked against today's recommendation. */
	prescription: CoachDecision['session'];
	/** Why the planned workout could not be read, in words. */
	planError: string;
	/** One line per read that failed; each costs only its own record. */
	notices: readonly string[];
	/**
	 * The sport of what the rider came for: the opened workout, else today's planned session.
	 * The Ride/Run radios start on it, because the thresholds beside them belong to one sport.
	 */
	leadSport: string | null;
}>;

/** The threshold field parsed as FTP watts for a watts sport, else null. */
function ftpFor(threshold: string, descriptor: SportDescriptor): number | null {
	if (descriptor.unit === 'pace') return null;
	const value = Number(threshold);
	return threshold && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Load and assemble the shelf. A failed read omits only its own record and adds one notice
 * line; the link is checked against today's recommendation, as the start form did.
 */
export async function loadShelf(input: ShelfInput, deps: ShelfDeps): Promise<ShelfState> {
	const m = messages();
	const notices: string[] = [];
	const overview = await deps.coachOverview().catch(() => null);
	if (!overview?.ok && overview !== null) notices.push(overview.error);
	else if (overview === null) notices.push(m.cannot_read_planned);
	const decision = overview?.ok ? (overview.value?.decision ?? null) : null;

	// The link names a planned session; it must still be today's recommendation.
	let prescription: CoachDecision['session'] = null;
	let planError = '';
	if (input.link) {
		if (!decision) planError = m.cannot_read_planned;
		else if (
			decision.planId !== input.link.planId ||
			decision.session?.id !== input.link.plannedSessionId
		)
			planError = m.session_not_recommended;
		else prescription = decision.session;
	}

	// The first record: the planned session the page came with, else the opened workout.
	const firstId = input.link ? prescription?.workoutId : input.workoutLink;
	const session = decision?.session;
	const ftp = ftpFor(input.threshold, input.descriptor);

	// Independent read chains, launched together after the overview resolves: the opened
	// workout, today's planned session, the road the rider came for, and the course. Each collects its own
	// notices; a failure in one chain costs only its own record.
	let opened: ShelfRecord | null = null;
	let today: ShelfRecord | null = null;
	let course: ShelfRecord | null = null;
	let asked: ShelfRecord | null = null;
	let courses: readonly CourseOption[] = [];
	let leadSport: string | null = null;

	/** The card for the workout that was opened. */
	const openedChain = async (): Promise<void> => {
		if (!firstId) return;
		const meta = await deps.getWorkout(firstId).catch(() => null);
		if (!meta?.ok) {
			notices.push(meta ? meta.error : m.cannot_read_workout);
			return;
		}
		leadSport = sportId(meta.value.sport);
		// Under the other sport's radio its thresholds would be read as watts, or as pace.
		if (leadSport !== input.sport) return;
		const plan = await deps.loadPlan(firstId, ftp).catch(() => null);
		if (!plan?.ok) {
			notices.push(plan ? plan.error : m.cannot_load_workout);
			return;
		}
		opened = openedRecord({
			workoutId: firstId,
			name: meta.value.name,
			sport: leadSport,
			plan: plan.value,
			ftp,
			link: input.link,
			prescription
		});
	};

	/** The card for today's planned workout. */
	const todayChain = async (): Promise<void> => {
		if (
			!decision ||
			!session?.workoutId ||
			session.workoutId === firstId ||
			sportId(session.sport) !== input.sport
		)
			return;
		leadSport ??= sportId(session.sport);
		const meta = await deps.getWorkout(session.workoutId).catch(() => null);
		if (!meta?.ok) {
			notices.push(meta ? meta.error : m.cannot_read_workout);
		} else {
			const plan = await deps.loadPlan(session.workoutId, ftp).catch(() => null);
			if (!plan?.ok) notices.push(plan ? plan.error : m.cannot_load_workout);
			else
				today = todayRecord({
					decision,
					name: meta.value.name,
					plan: plan.value,
					ftp
				});
		}
		if (!today)
			today = unreadRecord(
				session,
				{ planId: decision.planId, plannedSessionId: session.id },
				input.descriptor,
				m.today_line(hours(session.minutes))
			);
	};

	/**
	 * The card for the road the rider pressed Start on. It is read by itself, not looked up in the
	 * list of roads, so a road that no list offers can still be ridden.
	 */
	const askedChain = async (): Promise<void> => {
		if (!input.course || !input.descriptor.indoorControl.includes('slope')) return;
		const profile = await deps.loadCourse(input.course).catch(() => null);
		if (!profile?.ok) {
			notices.push(profile ? profile.error : m.cannot_load_course);
			return;
		}
		const { name, lengthM } = profile.value;
		asked = courseRecord({
			option: { source: input.course, name, lengthM },
			profile: profile.value,
			sport: input.sport
		});
	};

	/** The cards for the courses, only for trainers that can simulate a slope. */
	const courseChain = async (): Promise<void> => {
		if (!input.descriptor.indoorControl.includes('slope')) return;
		const listed = await deps.listCourses().catch(() => null);
		if (!listed?.ok) {
			notices.push(listed ? listed.error : m.cannot_list_courses);
			return;
		}
		courses = listed.value;
		const chosen = courseFrom(input.courseChoice) ?? courses[0]?.source;
		const option = chosen
			? courses.find((c) => c.source.kind === chosen.kind && c.source.id === chosen.id)
			: undefined;
		if (!chosen || !option) return;
		const profile = await deps.loadCourse(chosen).catch(() => null);
		if (!profile?.ok) {
			notices.push(profile ? profile.error : m.cannot_load_course);
			return;
		}
		course = courseRecord({ option, profile: profile.value, sport: input.sport });
	};

	await Promise.allSettled([openedChain(), todayChain(), askedChain(), courseChain()]);

	// Fallbacks that depend on all chains having settled.
	if (!opened && input.link && prescription?.workoutId) {
		leadSport ??= sportId(prescription.sport);
		if (sportId(prescription.sport) === input.sport)
			opened = unreadRecord(
				prescription,
				input.link,
				input.descriptor,
				hours(prescription.minutes)
			);
	}
	if (session) leadSport ??= sportId(session.sport);

	return {
		records: shelfRecords({
			freeFirst: input.freeFirst,
			asked,
			opened,
			today,
			course,
			free: freeRecord(input.sport, input.descriptor),
			outside: outsideRecord(input.sport, input.descriptor, input.gpsAvailable)
		}),
		courses,
		decision,
		prescription,
		planError,
		// Two records can fail for one reason, such as a library that cannot be read.
		notices: [...new Set(notices)],
		leadSport
	};
}
