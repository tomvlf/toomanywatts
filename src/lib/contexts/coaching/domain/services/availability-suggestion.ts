// SPDX-License-Identifier: Apache-2.0
/**
 * @file Suggests training days from what the athlete usually does.
 */

import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { Availability, DoneActivity } from '../model';
import { addDays, weekday } from './dates';

// Sources and labels of these numbers: docs/coach-evidence.md.

/** Full Monday-to-Sunday weeks read. */
export const SUGGESTION_WEEKS = 8;
/** Weeks a weekday must have training in before it is suggested. */
export const DAY_ON_WEEKS = 3;
/** Weeks with any activity needed before anything is suggested. */
export const MIN_HISTORY_WEEKS = 4;

/**
 * Training days a first plan starts from, read from the last eight full weeks before `today`
 * (the athlete's local day). A weekday is on when it was trained in at least three of those
 * weeks; its sport is the plannable sport done on the most of those days (ties by `sports`
 * order); its minutes are the 75th percentile (nearest rank) of its trained days' minutes,
 * rounded up to 15. Fewer than four weeks with any activity suggest nothing (`[]`).
 * Simulated activities and unknown durations do not count. Weekday keys follow `weekday`.
 */
export function suggestAvailability(
	activities: readonly DoneActivity[],
	today: string,
	sports: readonly SportId[]
): Availability[] {
	if (!sports.length) return [];
	const monday = addDays(today, -((weekday(today) + 6) % 7));
	const from = addDays(monday, -7 * SUGGESTION_WEEKS);
	const minutes = new Map<string, number>();
	const sportCount = new Map<number, Map<SportId, number>>();
	const weeks = new Set<number>();
	const counted = new Set<string>();
	for (const activity of activities) {
		if (activity.simulated || activity.day < from || activity.day >= monday) continue;
		if (activity.durationMinutes === null || !(activity.durationMinutes > 0)) continue;
		weeks.add(Math.floor((Date.parse(activity.day) - Date.parse(from)) / (7 * 86_400_000)));
		minutes.set(activity.day, (minutes.get(activity.day) ?? 0) + activity.durationMinutes);
		const sport = sportId(activity.sport);
		// A sport counts once per day, however many activities of it that day has.
		if (!sports.includes(sport) || counted.has(`${activity.day}|${sport}`)) continue;
		counted.add(`${activity.day}|${sport}`);
		const day = weekday(activity.day);
		const counts = sportCount.get(day) ?? new Map<SportId, number>();
		counts.set(sport, (counts.get(sport) ?? 0) + 1);
		sportCount.set(day, counts);
	}
	if (weeks.size < MIN_HISTORY_WEEKS) return [];
	const byWeekday = new Map<number, number[]>();
	for (const [day, total] of minutes) {
		const list = byWeekday.get(weekday(day)) ?? [];
		list.push(total);
		byWeekday.set(weekday(day), list);
	}
	return [...byWeekday]
		.filter(([, days]) => days.length >= DAY_ON_WEEKS)
		.sort(([a], [b]) => a - b)
		.map(([day, days]) => {
			const sorted = [...days].sort((a, b) => a - b);
			const p75 = sorted[Math.ceil(0.75 * sorted.length) - 1];
			const counts = sportCount.get(day);
			const sport = counts
				? sports.reduce((best, s) => ((counts.get(s) ?? 0) > (counts.get(best) ?? 0) ? s : best))
				: sports[0];
			return { weekday: day, minutes: Math.min(1440, Math.ceil(p75 / 15) * 15), sport };
		});
}
