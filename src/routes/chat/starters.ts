// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the questions on an empty chat from the athlete's own plan and activities.
 */

import type { Thing } from '$lib/contexts/ai-chat/ui/chat-session.svelte';
import type { Starter } from '$lib/contexts/ai-chat/ui/ChatPage.svelte';
import {
	localDay,
	type ActivityListItemDto
} from '$lib/contexts/analysis/application/queries/activity-calendar';
import { activitySize, goalWhen, whenWord } from '$lib/contexts/app-shell/application/queries/home';
import { sportLabel } from '$lib/contexts/coaching/application/dto';
import { kindLabel } from '$lib/contexts/coaching/application/queries/coach-road';
import {
	shiftDay,
	type PlanCalendarDto
} from '$lib/contexts/coaching/application/queries/plan-calendar';
import { formatDate, hours } from '$lib/shared-kernel/format';

/** Activities offered under the plus. */
const RECENT = 3;
/** Questions on an empty chat. */
const STARTERS = 4;

/** "today", "tomorrow", "Saturday". */
const dayWord = (day: string, today: string) =>
	day === today ? 'today' : day === shiftDay(today, 1) ? 'tomorrow' : formatDate(day, 'weekday');

/** The text with a small first letter. */
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** "Saturday's ride", "Yesterday's run", "Ride of 12 Dec". */
function activityName(item: ActivityListItemDto, today: string): string {
	const day = localDay(item.recordedAt!);
	const sport = item.sportLabel.toLowerCase();
	const when = whenWord(day, today);
	return /\d/.test(when) ? `${item.sportLabel} of ${when}` : `${when}’s ${sport}`;
}

/** What a question can be about: the last activities, the next workout and the plan. */
export function chatThings(
	calendar: PlanCalendarDto | null,
	activities: readonly ActivityListItemDto[],
	today: string
): readonly Thing[] {
	const recent = activities
		.filter((item) => !item.simulated && item.recordedAt !== null)
		.slice(0, RECENT)
		.map((item): Thing => ({
			ref: { kind: 'activity', id: item.id },
			icon: 'ride',
			name: activityName(item, today),
			line: `${formatDate(localDay(item.recordedAt!), 'day')}, ${activitySize(item)}`,
			asks: ['How did it go?', 'Was it too hard?', 'What do I do differently next time?']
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
						name: `The workout of ${dayWord(next.date, calendar!.today)}`,
						line: `${kindLabel(next.kind, next.sport, sportLabel)}, ${hours(next.minutes)}`,
						asks: ['Why this workout?', 'What if I only have 45 minutes?', 'What does it train?']
					} as const satisfies Thing
				]
			: []),
		...(calendar?.planId && goal
			? [
					{
						ref: { kind: 'plan', id: calendar.planId },
						icon: 'flag',
						name: goal.name,
						line: `Your plan, ${formatDate(goal.date, 'dayLong')}`,
						asks: ['Will I be ready?', 'Which workouts matter most?', 'Is my plan too much?']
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
	const next = nextSession(calendar);
	const ride = things.find((thing) => thing.ref.kind === 'activity');
	const goal = calendar?.goal;
	const ahead = goal && goalWhen(goal.date, calendar.today) !== 'Done';
	const list: (Starter | null)[] = [
		next && { icon: 'calendar', text: `I can’t train ${dayWord(next.date, calendar!.today)}` },
		next && { icon: 'legs', text: 'My legs are tired' },
		ride ? { icon: 'ride', text: `How was ${rideWords(ride.name)}?`, thing: ride } : null,
		ahead ? { icon: 'flag', text: `Will I be ready for ${goal.name}?` } : null,
		ride ? { icon: 'up', text: 'Am I getting fitter?' } : null,
		{ icon: 'food', text: 'What do I eat on a long ride?' },
		{ icon: 'legs', text: 'How often should I rest?' }
	];
	return list.filter((item) => item !== null).slice(0, STARTERS);
}

/** "Yesterday's ride" and "Ride of 12 Dec" inside a sentence; a weekday keeps its capital. */
const rideWords = (name: string) =>
	/^(Today|Yesterday)/.test(name) ? small(name) : / of /.test(name) ? `my ${small(name)}` : name;
