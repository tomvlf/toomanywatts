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
import type { GuardrailWarning } from '../../domain/goal-model';
import { daysUntil } from './coach-summary';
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
	/** The workout title, when loaded. */
	title: string | null;
}>;

export type RoadDay = Readonly<{
	date: string;
	/** Index within the plan week, 0-6. */
	d: number;
	today: boolean;
	goal: boolean;
	session: RoadDaySession | null;
	/** Ridden time of the day across all sports, when known. */
	riddenMinutes: number | null;
}>;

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
	/** Where the button leads. */
	href: string | null;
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
	/** Where today is on the road: current + 1 + (dayIndex - 3) / 7. */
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

/** Format minutes the prototype's `hm` way: "1 h 15", "45 min", "--" for null. */
export function hours(minutes: number | null): string {
	if (minutes === null || minutes === undefined) return '--';
	if (minutes < 60) return `${Math.round(minutes)} min`;
	const h = Math.floor(minutes / 60);
	const m = Math.round(minutes % 60);
	return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Format minutes as a clock: "1:15", "45". */
export function clock(minutes: number | null): string {
	if (minutes === null || minutes === undefined) return '--';
	if (minutes < 60) return `${Math.round(minutes)}`;
	const h = Math.floor(minutes / 60);
	const m = Math.round(minutes % 60);
	return `${h}:${String(m).padStart(2, '0')}`;
}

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
	/** Goal warnings for the note. */
	warnings?: readonly GuardrailWarning[];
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
				const hardest = sessions.reduce((a, b) =>
					dayKind(b, week) === 'hard' || dayKind(a, week) !== 'hard' ? b : a
				);
				const kind = dayKind(hardest, week);
				const done = sessions.find((s) => s.status === 'completed');
				const activity = done
					? activities.find((a) => a.id === done.completedBy?.recordingId)
					: activities.find((a) => a.day === date);
				const ridden = done
					? (activity?.durationMinutes ?? riddenByDate.get(date) ?? null)
					: null;
				const load = done
					? (activity?.tss ?? hardest.estimatedTss)
					: hardest.estimatedTss;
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
					title: titles.get(hardest.workoutId) ?? null
				};
			}
			const riddenMinutes = riddenByDate.has(date) ? riddenByDate.get(date)! : null;
			days.push({
				date,
				d,
				today: date === today,
				goal: plan.goal.date === date,
				session,
				riddenMinutes
			});
		}
		const doneValues = days
			.flatMap((d) => d.session?.done != null ? [d.session.done] : [])
			.concat(
				days.flatMap((d) =>
					d.riddenMinutes != null && !d.session ? [d.riddenMinutes] : []
				)
			);
		const done =
			doneValues.length > 0
				? doneValues.reduce((a, b) => a + b, 0)
				: days.some((d) => d.riddenMinutes !== null || d.session?.done != null)
					? null
					: 0;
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
		now = current + 1 + (dayIndex - (daysInWeek - 1) / 2) / 7;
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
	const firstWeek = weeks[0];

	// Not started: today is before the first week.
	if (firstWeek && today < firstWeek.startDate) {
		const days = daysUntil(firstWeek.startDate, today);
		const firstDay = firstWeek.days.find((d) => d.session);
		const sub = firstDay?.session
			? `First: ${firstDay.date === shiftDay(today, 1) ? 'tomorrow' : firstDay.date}, ${kindLabel(firstDay.session.kind, firstDay.session.sport, sportLabel).toLowerCase()}, ${hours(firstDay.session.minutes)}`
			: '';
		return {
			state: 'not-started',
			title: days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`,
			big: '',
			sub,
			button: null,
			href: null
		};
	}

	// Goal day.
	if (today === goalDate && !decision.session) {
		return {
			state: 'goal-day',
			title: 'Goal day',
			big: '',
			sub: plan.goal.name,
			button: null,
			href: null
		};
	}

	// Over: today is after the goal's date.
	if (today > goalDate) {
		return {
			state: 'over',
			title: 'Season done',
			big: '',
			sub: `Goal was ${formatDate(goalDate)}`,
			button: 'new-goal',
			href: null
		};
	}

	// Find today's session across all weeks.
	let todaySession: RoadDaySession | null = null;
	for (const week of weeks) {
		const day = week.days.find((d) => d.today);
		if (day?.session) {
			todaySession = day.session;
			break;
		}
	}

	// Ride: decision.session is set.
	if (decision.session && todaySession) {
		const title = titles.get(decision.session.workoutId) ?? '--';
		return {
			state: 'ride',
			title: kindLabel(todaySession.kind, todaySession.sport, sportLabel),
			big: hours(todaySession.minutes),
			sub: title,
			button: 'start',
			href: '/player'
		};
	}

	// Done: a session today is completed.
	const doneSession = todaySession?.status === 'completed' ? todaySession : null;
	if (doneSession) {
		const next = findNextSession(weeks, today);
		const sub = next
			? `Next: ${next.when}, ${kindLabel(next.kind, next.sport, sportLabel).toLowerCase()}, ${hours(next.minutes)}`
			: `Next: ${plan.goal.name}, ${formatDate(goalDate)}`;
		return {
			state: 'done',
			title: `${sportLabel(doneSession.sport)} done`,
			big: hours(doneSession.done),
			sub,
			button: 'ride',
			href: '/activity/'
		};
	}

	// Held: a session today is planned, withheld or missed.
	if (todaySession && (todaySession.status === 'planned' || todaySession.status === 'withheld' || todaySession.status === 'missed')) {
		return {
			state: 'held',
			title: 'Not today',
			big: '',
			sub: `Planned: ${kindLabel(todaySession.kind, todaySession.sport, sportLabel).toLowerCase()}, ${hours(todaySession.minutes)}`,
			button: 'open',
			href: `/workout/${todaySession.workoutId}`
		};
	}

	// Rest: no session today.
	const next = findNextSession(weeks, today);
	const sub = next
		? `Next: ${next.when}, ${kindLabel(next.kind, next.sport, sportLabel).toLowerCase()}, ${hours(next.minutes)}`
		: `Next: ${plan.goal.name}, ${formatDate(goalDate)}`;
	return {
		state: 'rest',
		title: 'Rest day',
		big: '',
		sub,
		button: null,
		href: null
	};
}

function findNextSession(weeks: readonly RoadWeek[], today: string): NextSession | null {
	const allDays = weeks.flatMap((w) => w.days);
	const next = allDays.find((d) => d.date > today && d.session);
	if (!next?.session) return null;
	const days = daysUntil(next.date, today);
	let when: string;
	if (days === 1) when = 'tomorrow';
	else if (days <= 6) {
		when = new Date(parseDay(next.date)).toLocaleDateString('en-GB', {
			weekday: 'long',
			timeZone: 'UTC'
		});
	} else {
		when = formatDate(next.date);
	}
	return {
		date: next.date,
		when,
		kind: next.session.kind,
		minutes: next.session.minutes,
		sport: next.session.sport
	};
}

function formatDate(date: string): string {
	return new Date(parseDay(date)).toLocaleDateString('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
}

/** Heading for the road: goal name, then days to go. */
export function roadHeading(goal: GoalEvent, today: string): { name: string; when: string } {
	const days = daysUntil(goal.date, today);
	let when: string;
	if (days > 1) when = `${days} days to go`;
	else if (days === 1) when = '1 day to go';
	else if (days === 0) when = 'Today';
	else when = `${-days} ${days === -1 ? 'day' : 'days'} ago`;
	return { name: goal.name, when };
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
