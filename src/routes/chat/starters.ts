// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the questions on an empty chat from the athlete's own plan and activities.
 */

import type { Thing } from '$lib/contexts/ai-chat/ui/chat-session.svelte';
import type { Starter } from '$lib/contexts/ai-chat/ui/ChatPage.svelte';
import { messages } from '$lib/contexts/ai-chat/ui/messages';
import {
	localDay,
	type ActivityListItemDto
} from '$lib/contexts/analysis/application/queries/activity-calendar';
import { activitySize, whenWord } from '$lib/contexts/app-shell/ui/home/home-words';
import { sportLabel } from '$lib/contexts/coaching/application/dto';
import { kindLabel } from '$lib/contexts/coaching/application/queries/coach-road';
import {
	shiftDay,
	type PlanCalendarDto
} from '$lib/contexts/coaching/application/queries/plan-calendar';
import { formatDate, hours } from '$lib/shared-kernel/format';
import { sportName } from '$lib/shared-kernel/sports';

/** Activities offered under the plus. */
const RECENT = 3;
/** Questions on an empty chat. */
const STARTERS = 4;

/** "today", "tomorrow", "Saturday". Reads the active locale when called. */
const dayWord = (day: string, today: string) => {
	const m = messages();
	return day === today
		? m.day_today
		: day === shiftDay(today, 1)
			? m.day_tomorrow
			: formatDate(day, 'weekday');
};

/**
 * "Saturday's ride", "Yesterday's run", "Ride of 12 Dec". The day word comes from app-shell
 * and the sport's name from the kernel registry, both in the active language; the catalog
 * only joins them.
 */
function activityName(item: ActivityListItemDto, today: string): string {
	const m = messages();
	const day = localDay(item.recordedAt!);
	const when = whenWord(day, today);
	const sport = sportName(item.sport, item.sportLabel);
	return /\d/.test(when) ? m.activity_name_date(sport, when) : m.activity_name_day(when, sport);
}

/** The picture of an activity: water has its own, every other sport shows the line of a ride. */
const iconOf = (sport: string) => (sport === 'swim' || sport === 'row' ? sport : 'ride');

/** What a question can be about: the last activities, the next workout and the plan. */
export function chatThings(
	calendar: PlanCalendarDto | null,
	activities: readonly ActivityListItemDto[],
	today: string
): readonly Thing[] {
	const m = messages();
	const recent = activities
		.filter((item) => !item.simulated && item.recordedAt !== null)
		.slice(0, RECENT)
		.map((item): Thing => ({
			ref: { kind: 'activity', id: item.id },
			icon: iconOf(item.sport),
			name: activityName(item, today),
			line: `${formatDate(localDay(item.recordedAt!), 'day')}, ${activitySize(item)}`,
			asks: [m.ask_how_did_it_go, m.ask_too_hard, m.ask_differently]
		}));
	const next = nextSession(calendar);
	const goal = calendar?.goal;
	return [
		...recent,
		...(next
			? [
					{
						ref: { kind: 'workout', id: next.workoutId },
						icon: 'workout',
						name: m.workout_of(dayWord(next.date, calendar!.today)),
						line: `${kindLabel(next.kind, next.sport, sportLabel)}, ${hours(next.minutes)}`,
						asks: [m.ask_why_this_workout, m.ask_only_45, m.ask_what_it_trains]
					} as const satisfies Thing
				]
			: []),
		...(calendar?.planId && goal
			? [
					{
						ref: { kind: 'plan', id: calendar.planId },
						icon: 'flag',
						name: goal.name,
						line: m.plan_with_date(formatDate(goal.date, 'dayLong')),
						asks: [m.ask_will_i_be_ready, m.ask_which_matter, m.ask_too_much]
					} as const satisfies Thing
				]
			: [])
	];
}

/** The first session still to come in the next week. */
function nextSession(calendar: PlanCalendarDto | null) {
	if (!calendar) return null;
	const last = shiftDay(calendar.today, 6);
	for (const day of calendar.weeks.flatMap((week) => week.days)) {
		if (day.date < calendar.today || day.date > last) continue;
		const session = day.sessions.find((item) => item.status === 'planned');
		if (session) return { ...session, date: day.date };
	}
	return null;
}

/** The questions on an empty chat, from what there is: no question about a plan without one. */
export function chatStarters(
	calendar: PlanCalendarDto | null,
	things: readonly Thing[]
): readonly Starter[] {
	const m = messages();
	const next = nextSession(calendar);
	const ride = things.find((thing) => thing.ref.kind === 'activity');
	const goal = calendar?.goal;
	// The goal is still ahead while its day has not passed; comparing words would break in
	// another language, so the days themselves decide.
	const ahead = goal && goal.date >= calendar.today;
	const list: (Starter | null)[] = [
		next && { icon: 'calendar', text: m.cant_train(dayWord(next.date, calendar!.today)) },
		next && { icon: 'legs', text: m.legs_tired },
		ride
			? {
					icon: iconOf(ride.icon),
					text: m.how_was(m.ride_words(ride.name)),
					thing: ride
				}
			: null,
		ahead ? { icon: 'flag', text: m.ready_for(goal.name) } : null,
		ride ? { icon: 'up', text: m.getting_fitter } : null,
		{ icon: 'food', text: m.eat_long_ride },
		{ icon: 'legs', text: m.how_often_rest }
	];
	return list.filter((item) => item !== null).slice(0, STARTERS);
}
