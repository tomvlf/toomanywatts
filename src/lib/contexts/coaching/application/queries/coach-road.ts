// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type {
	CoachDecision,
	DoneActivity,
	GoalEvent,
	PlannedSession,
	Plan,
	PlanWeek
} from '../../domain/model';
import { daysUntil } from './coach-summary';
import { hours } from './duration';
import { shiftDay } from './plan-calendar';

/**
 * Pure read model for the Coach "Pull the road" page. Plan, decision and calendar in;
 * weeks, days, today's card and facts out. No storage, no coach rule, no planner change.
 * `today` is the plan's own decision date, never `new Date()`.
 */

export type RoadDayKind = 'hard' | 'long' | 'easy';

export type RoadDaySession = Readonly<{
	id: ID;
	workoutId: ID;
	/** The session's sport, for labels and the rider glyph. */
	sport: SportId;
	kind: RoadDayKind;
	/** Planned minutes. */
	minutes: number;
	/** Ridden minutes when done, else null. */
	done: number | null;
	/** Load: activity TSS if done, else estimated TSS. */
	load: number | null;
	intensity: 'easy' | 'hard';
	status: PlannedSession['status'];
	/** The workout title, when known. */
	title: string | null;
	/** The saved activity that completed it, when known. */
	recordingId: ID | null;
}>;

export type RoadDay = Readonly<{
	date: string;
	/** Index within the plan week, 0-6. */
	d: number;
	today: boolean;
	goal: boolean;
	session: RoadDaySession | null;
	/** Whether any real activity was recorded that day, planned or not. */
	ridden: boolean;
	/** Ridden time of the day across all sports, when known. */
	riddenMinutes: number | null;
	/** What the week strip draws for the day; null is a day with nothing on it. */
	mark: RoadDayMark | null;
}>;

/**
 * A day in the week strip. `open` is a past session without a recording: that proves nothing, so
 * it is not `missed`, which only the athlete or the coach's own rule says.
 */
export type RoadDayMark = 'done' | 'planned' | 'open' | 'missed' | 'held' | 'goal';

/** The mark of one day; `offered` is whether the coach offers a session today. */
export function dayMark(
	day: Pick<RoadDay, 'date' | 'goal' | 'session' | 'ridden'>,
	{ today, offered }: Readonly<{ today: string; offered: boolean }>
): RoadDayMark | null {
	const { session, ridden } = day;
	if (!session) return ridden ? 'done' : day.goal ? 'goal' : null;
	if (session.status === 'completed') return 'done';
	if (session.status === 'missed') return 'missed';
	// Something else was recorded that day. Today it may still be paired with the session.
	if (ridden && day.date < today) return 'done';
	if (session.status === 'withheld' || (day.date === today && !offered)) return 'held';
	return day.date < today ? 'open' : 'planned';
}

export type RoadWeek = Readonly<{
	/** 1-based week number. */
	n: number;
	phase: PlanWeek['phase'];
	startDate: string;
	endDate: string;
	/** Scheduled minutes (planned time). */
	minutes: number;
	/** Ridden minutes across all activities in this week, every sport. */
	done: number | null;
	current: boolean;
	days: readonly RoadDay[];
}>;

export type RoadCardState =
	| 'not-started'
	| 'goal-day'
	| 'over'
	| 'ride'
	| 'done'
	| 'held'
	| 'rest';

export type RoadCard = Readonly<{
	state: RoadCardState;
	title: string;
	/** The big number: planned or ridden time, or empty. */
	big: string;
	/** The line under the title. */
	sub: string;
	/** What the main button does, if any. */
	button: 'start' | 'ride' | 'open' | 'new-goal' | null;
	/** The planned session `start` records. */
	sessionId: ID | null;
	/** The workout `open` shows. */
	workoutId: ID | null;
	/** The saved activity `ride` shows. */
	recordingId: ID | null;
}>;

export type RoadFacts = Readonly<{
	/** Highest scheduledMinutes. */
	biggestWeek: number;
	/** plan.goalAssessment?.required.weeklyMinutes, else null. */
	goalAsks: number | null;
	/** Longest planned session. */
	longestSession: number;
	/** "ride" when all sessions are rides, "run" when all are runs, else "session". */
	longestLabel: 'ride' | 'run' | 'session';
}>;

export type RoadOverview = Readonly<{
	goal: GoalEvent;
	/** The plan's id and revision: the opening ride runs once per revision. */
	planId: ID;
	revision: number;
	/** The plan's first sport: the rider glyph and the sport words follow it. */
	sport: SportId;
	/** Whole days to the goal (negative when past). */
	daysToGoal: number;
	weeks: readonly RoadWeek[];
	/** Index of the current week, or null before start / after end. */
	current: number | null;
	/** Where today is on the road: current + 1 + (dayIndex - 3) / 7, at least 1. */
	now: number;
	/** False before the plan starts. */
	started: boolean;
	/** Place of the goal on the road (weeks.length + 1). */
	goalPlace: number;
	card: RoadCard;
	facts: RoadFacts;
}>;

/** The next day after `today` with a planned session, and how to name it. */
export type NextSession = Readonly<{
	date: string;
	/** "tomorrow", a weekday name, or "Saturday 12 February". */
	when: string;
	kind: RoadDayKind;
	minutes: number;
	sport: SportId;
}>;

const parseDay = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The LONG rule: the week's longest session and at least 1.25x the next one. */
export function isLongSession(
	session: PlannedSession,
	week: PlanWeek
): boolean {
	if (session.intensity === 'hard') return false;
	const others = week.sessions
		.filter((s) => s.id !== session.id)
		.map((s) => s.minutes)
		.sort((a, b) => b - a);
	const next = others[0] ?? 0;
	return session.minutes >= Math.max(1, next * 1.25);
}

/** Determine the day kind: hard when intensity is hard; long when the LONG rule holds; else easy. */
export function dayKind(session: PlannedSession, week: PlanWeek): RoadDayKind {
	if (session.intensity === 'hard') return 'hard';
	if (isLongSession(session, week)) return 'long';
	return 'easy';
}

/** Kind label with the sport's label in lower case: "Hard ride", "Long run". */
export function kindLabel(kind: RoadDayKind, sport: SportId, sportLabel: (s: SportId) => string): string {
	const labels = { hard: 'Hard', long: 'Long', easy: 'Easy' };
	return `${labels[kind]} ${sportLabel(sport).toLowerCase()}`;
}

/** Build the road overview from a plan, decision, activities and the day's sessions. */
export function buildRoadOverview(input: {
	plan: Plan;
	decision: CoachDecision;
	activities: readonly DoneActivity[];
	/** Ridden minutes per date, across all sports, simulated excluded. */
	riddenByDate: ReadonlyMap<string, number | null>;
	/** Workout titles by workout ID. */
	titles: ReadonlyMap<ID, string | null>;
	sportLabel: (s: SportId) => string;
}): RoadOverview {
	const { plan, decision, activities, riddenByDate, titles, sportLabel: label } = input;
	const today = decision.date;
	const weeks = plan.weeks;

	// Build days per plan week. Plan weeks start on any weekday.
	const roadWeeks: RoadWeek[] = weeks.map((week, weekIndex) => {
		const n = weekIndex + 1;
		const sessionsByDate = new Map<string, PlannedSession[]>();
		for (const session of week.sessions) {
			sessionsByDate.set(session.date, [...(sessionsByDate.get(session.date) ?? []), session]);
		}
		const days: RoadDay[] = [];
		for (let d = 0; d < 7; d++) {
			const date = shiftDay(week.startDate, d);
			if (date > week.endDate) break;
			const sessions = sessionsByDate.get(date) ?? [];
			// Two sessions on one day: total time and the harder kind.
			let session: RoadDaySession | null = null;
			if (sessions.length > 0) {
				const totalMinutes = sessions.reduce((sum, s) => sum + s.minutes, 0);
				const rank = (item: PlannedSession) =>
					['easy', 'long', 'hard'].indexOf(dayKind(item, week));
				const hardest = sessions.reduce((a, b) => (rank(b) > rank(a) ? b : a));
				const kind = dayKind(hardest, week);
				const done = sessions.find((s) => s.status === 'completed');
				const activity = done && activities.find((a) => a.id === done.completedBy?.recordingId);
				const ridden = done
					? (activity?.durationMinutes ?? riddenByDate.get(date) ?? null)
					: null;
				// A done session without a measured load shows none, never the estimate.
				const load = done ? (activity?.tss ?? null) : hardest.estimatedTss;
				session = {
					id: hardest.id,
					workoutId: hardest.workoutId,
					sport: sportId(hardest.sport ?? 'ride'),
					kind,
					minutes: totalMinutes,
					done: ridden,
					load,
					intensity: hardest.intensity,
					status: hardest.status,
					title: titles.get(hardest.workoutId) ?? null,
					recordingId: done?.completedBy?.recordingId ?? null
				};
			}
			const own = {
				date,
				goal: plan.goal.date === date,
				session,
				ridden: riddenByDate.has(date)
			};
			days.push({
				...own,
				d,
				today: date === today,
				riddenMinutes: riddenByDate.get(date) ?? null,
				mark: dayMark(own, { today, offered: decision.session !== null })
			});
		}
		// Every activity of the week counts, planned or not; unmeasured ones alone stay unknown.
		const ridden = days
			.map((day) => day.riddenMinutes ?? day.session?.done ?? null)
			.filter((minutes) => minutes !== null);
		const unmeasured = days.some(
			(day) => riddenByDate.has(day.date) || day.session?.status === 'completed'
		);
		const done = ridden.length ? ridden.reduce((a, b) => a + b, 0) : unmeasured ? null : 0;
		return {
			n,
			phase: week.phase,
			startDate: week.startDate,
			endDate: week.endDate,
			minutes: week.scheduledMinutes,
			done,
			current: week.startDate <= today && today <= week.endDate,
			days
		};
	});

	// Find the current week and compute `now`.
	const currentIndex = roadWeeks.findIndex((w) => w.current);
	const current = currentIndex >= 0 ? currentIndex : null;
	let now: number;
	let started: boolean;
	if (current !== null) {
		const week = roadWeeks[current];
		const dayIndex = week.days.findIndex((d) => d.today);
		const daysInWeek = week.days.length;
		// The road starts at 1, so the first days of week 1 stand there too.
		now = Math.max(1, current + 1 + (dayIndex - (daysInWeek - 1) / 2) / 7);
		started = true;
	} else if (today < roadWeeks[0]?.startDate) {
		now = 1;
		started = false;
	} else {
		// From the goal's date on.
		now = roadWeeks.length + 1;
		started = true;
	}
	const goalPlace = roadWeeks.length + 1;

	// Today's card.
	const card = buildCard({
		plan,
		decision,
		weeks: roadWeeks,
		today,
		titles,
		sportLabel: label
	});

	// Facts.
	const allSessions = weeks.flatMap((w) => w.sessions);
	const biggestWeek = Math.max(1, ...weeks.map((w) => w.scheduledMinutes));
	const goalAsks = plan.goalAssessment?.required.weeklyMinutes ?? null;
	const longestSession = Math.max(0, ...allSessions.map((s) => s.minutes));
	const sports = new Set(allSessions.map((s) => s.sport ?? 'ride'));
	const longestLabel: 'ride' | 'run' | 'session' =
		sports.size === 1 && sports.has('ride')
			? 'ride'
			: sports.size === 1 && sports.has('run')
				? 'run'
				: 'session';

	return {
		goal: plan.goal,
		planId: plan.id,
		revision: plan.revision,
		sport: sportId(
			allSessions[0]?.sport ?? plan.availability.find((day) => day.minutes > 0)?.sport ?? 'ride'
		),
		daysToGoal: daysUntil(plan.goal.date, today),
		weeks: roadWeeks,
		current,
		now,
		started,
		goalPlace,
		card,
		facts: { biggestWeek, goalAsks, longestSession, longestLabel }
	};
}

/** Nothing to open or start: the card's targets while a state has none. */
const NO_TARGET = { button: null, sessionId: null, workoutId: null, recordingId: null } as const;

function buildCard(input: {
	plan: Plan;
	decision: CoachDecision;
	weeks: readonly RoadWeek[];
	today: string;
	titles: ReadonlyMap<ID, string | null>;
	sportLabel: (s: SportId) => string;
}): RoadCard {
	const { plan, decision, weeks, today, titles, sportLabel } = input;
	const goalDate = plan.goal.date;
	const firstDay = weeks[0]?.startDate;
	const next = findNextSession(weeks, today);
	const named = (kind: RoadDayKind, sport: SportId, minutes: number) =>
		`${kindLabel(kind, sport, sportLabel).toLowerCase()}, ${hours(minutes)}`;
	const nextLine = next && `${next.when}, ${named(next.kind, next.sport, next.minutes)}`;
	const thenLine = `Next: ${nextLine ?? `${plan.goal.name}, ${formatDate(goalDate)}`}`;

	if (firstDay && today < firstDay) {
		const days = daysUntil(firstDay, today);
		return {
			state: 'not-started',
			title: days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`,
			big: '',
			sub: nextLine ? `First: ${nextLine}` : '',
			...NO_TARGET
		};
	}
	if (today === goalDate && !decision.session)
		return { state: 'goal-day', title: 'Goal day', big: '', sub: plan.goal.name, ...NO_TARGET };
	if (today > goalDate)
		return {
			state: 'over',
			title: 'Season done',
			big: '',
			sub: `Goal was ${formatDate(goalDate)}`,
			...NO_TARGET,
			button: 'new-goal'
		};

	// The coach's own choice, which on a day with two sessions need not be the harder one.
	const offered = decision.session;
	if (offered) {
		const week = plan.weeks.find((item) => item.sessions.some(({ id }) => id === offered.id));
		const kind = week ? dayKind(offered, week) : offered.intensity;
		return {
			state: 'ride',
			title: kindLabel(kind, sportId(offered.sport), sportLabel),
			big: hours(offered.minutes),
			sub: titles.get(offered.workoutId) ?? '--',
			...NO_TARGET,
			button: 'start',
			sessionId: offered.id
		};
	}

	const session = weeks.flatMap((week) => week.days).find((day) => day.today)?.session;
	if (!session) return { state: 'rest', title: 'Rest day', big: '', sub: thenLine, ...NO_TARGET };
	if (session.recordingId || session.status === 'completed')
		return {
			state: 'done',
			title: `${sportLabel(session.sport)} done`,
			big: hours(session.done),
			sub: thenLine,
			...NO_TARGET,
			// Older plans completed a session without saving which activity did it.
			button: session.recordingId ? 'ride' : null,
			recordingId: session.recordingId
		};
	return {
		state: 'held',
		title: 'Not today',
		big: '',
		sub: `Planned: ${named(session.kind, session.sport, session.minutes)}`,
		...NO_TARGET,
		button: 'open',
		workoutId: session.workoutId
	};
}

/** The next day with a session still to do; missed and held ones are not coming. */
function findNextSession(weeks: readonly RoadWeek[], today: string): NextSession | null {
	const next = weeks
		.flatMap((week) => week.days)
		.find((day) => day.date > today && day.session?.status === 'planned');
	if (!next?.session) return null;
	const days = daysUntil(next.date, today);
	const { kind, minutes, sport } = next.session;
	return {
		date: next.date,
		when: days === 1 ? 'tomorrow' : days <= 6 ? weekday(next.date) : formatDate(next.date),
		kind,
		minutes,
		sport
	};
}

const weekday = (date: string) =>
	new Date(parseDay(date)).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

function formatDate(date: string): string {
	return new Date(parseDay(date)).toLocaleDateString('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
}

/** Build the RoadSeason for road.ts from the overview. */
export function toRoadSeason(overview: RoadOverview): {
	minutes: readonly number[];
	current: number | null;
	now: number;
	started: boolean;
} {
	return {
		minutes: overview.weeks.map((w) => w.minutes),
		current: overview.current,
		now: overview.now,
		started: overview.started
	};
}
