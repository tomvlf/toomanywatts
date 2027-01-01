// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words of Home's tiles, in the active language. These builders decide what the
 * home page says, so they live in the UI layer, where the messages catalog can be read;
 * `application/queries/home.ts` keeps the data only. The words are read inside each function
 * body, so a language switch speaks the new words.
 */

import { calendarDayDiff } from '$lib/shared-kernel/calendar-core';
import { formatDate, formatKm, hours } from '$lib/shared-kernel/format';
import { getSport, sportId, sportName, type SportId } from '$lib/shared-kernel/sports';
import { formatPace } from '$lib/shared-kernel/units';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import { todaysSport, type CoachDay } from '$lib/contexts/coaching/application/queries/coach-day';
import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
import type { LibraryPreset } from '$lib/contexts/workouts/application/dto';
import type { HomeAction, HomeToday } from '../../application/queries/home';
import { messages } from '../messages';

/** The length offered when nothing says how long. */
const USUAL_MINUTES = 60;

/** The name of a sport on screen, in the active language. */
const labelOf = (sport: SportId) => {
	const known = getSport(sport);
	return sportName(sport, known.ok ? known.value.label : sport);
};
/** A button that starts right away, or that asks for the swim afterwards. */
const rideNow = (sport: SportId): HomeAction => {
	const m = messages();
	return sportId(sport) === 'swim'
		? { kind: 'type', label: m.type_it_in }
		: { kind: 'ride', label: m.action_start, sport };
};
/** A button that opens the library with workouts of this sport, effort and length. */
const library = (
	label: string,
	sport: SportId,
	feel: LibraryPreset['feel'],
	minutes = USUAL_MINUTES
): HomeAction => ({ kind: 'library', label, preset: { sport, feel, minutes } });

/** What today says and does, from the coach's card; without a plan, from the last activity alone. */
export function homeToday({
	day,
	note,
	last
}: Readonly<{
	/** The coach's day; null only when there is no plan, never when it could not be read. */
	day: CoachDay | null;
	/** What the coach says about today, if anything. */
	note: CoachNote | null;
	/** The last activity, if there is one. */
	last: ActivityListItemDto | null;
}>): HomeToday {
	const m = messages();
	const base = { line: '', warning: null, main: null, quiet: null } as const;
	if (!day) {
		const sport = last?.sport ?? sportId();
		const pick = library(m.pick_one, sport, 'medium');
		const now = rideNow(sport);
		// Before a swim there is only a workout to read; typing it in comes after it.
		const free = now.kind === 'type' ? { main: pick, quiet: now } : { main: now, quiet: pick };
		return last
			? { ...base, ...free, title: m.free_day }
			: {
					...base,
					...free,
					title: m.first_sport(labelOf(sport)),
					line: m.no_plan_needed
				};
	}

	const { card } = day.road;
	const sport = todaysSport(day);
	const anyway = library(m.sport_anyway(labelOf(sport)), sport, 'easy');
	switch (card.state) {
		case 'ride': {
			const session = day.overview.decision.session!;
			const hard = session.intensity === 'hard';
			return {
				...base,
				title: card.title,
				line: [card.big, card.sub].filter((part) => part && part !== '--').join(', '),
				warning: note?.tone === 'warn' ? note.text : null,
				main: {
					kind: 'start',
					label: sport === 'swim' ? m.action_pool : m.action_start,
					planId: day.road.planId,
					plannedSessionId: session.id
				},
				quiet: library(m.action_change, sport, hard ? 'hard' : 'easy', session.minutes)
			};
		}
		case 'done': {
			return {
				...base,
				title: m.done,
				line: card.big,
				main: card.recordingId
					? {
							kind: 'activity',
							label: m.see_sport(labelOf(sport)),
							id: card.recordingId
						}
					: null
			};
		}
		case 'held':
			return {
				...base,
				title: card.title,
				line: note?.text ?? card.sub,
				main: library(m.sport_easy(labelOf(sport)), sport, 'easy'),
				quiet: { kind: 'coach', label: m.why }
			};
		case 'goal-day':
			return {
				...base,
				title: card.title,
				line: day.road.goal.name,
				main: rideNow(sport)
			};
		case 'over':
			return {
				...base,
				title: card.title,
				line: card.sub,
				main: { kind: 'coach', label: m.new_goal }
			};
		case 'rest':
		case 'not-started':
			return { ...base, title: card.title, line: card.sub, quiet: anyway };
	}
}

/** When an activity was, in one or two words: "Yesterday", "Tuesday", "12 Dec". */
export function whenWord(day: string, today: string): string {
	const m = messages();
	const ago = calendarDayDiff(day, today);
	if (ago === 0) return m.day_today;
	if (ago === 1) return m.day_yesterday;
	return formatDate(day, ago > 1 && ago <= 6 ? 'weekday' : 'day');
}

/** The target of the first hard part, in the unit of the sport of the day. */
export function targetOf(
	kind: string | undefined,
	share: number | undefined,
	ftp: number | null,
	css: number | null,
	rowFtp: number | null = null
): string {
	if (!share || share <= 0) return '';
	if (kind?.startsWith('swim'))
		return css ? formatPace(css / share, 100).replace(' min/', ' /') : '';
	if (kind === 'run') return '';
	// Rowing has an FTP of its own; the one of the bike says nothing about it.
	const watts = kind?.startsWith('row') ? rowFtp : ftp;
	return watts ? `${Math.round((watts * share) / 5) * 5} W` : '';
}

/** An activity in one number: its distance, else its time, else `--`. */
export const activitySize = ({ distanceM, durationMinutes }: ActivityListItemDto): string =>
	distanceM === null ? hours(durationMinutes) : `${formatKm(distanceM)} km`;

/** How far the goal is: "73 days", "Tomorrow", "Today", or "Done" once it has passed. */
export function goalWhen(date: string, today: string): string {
	const m = messages();
	const days = calendarDayDiff(today, date);
	if (days > 1) return m.goal_days(days);
	if (days === 1) return m.day_tomorrow;
	return days === 0 ? m.day_today : m.done;
}
