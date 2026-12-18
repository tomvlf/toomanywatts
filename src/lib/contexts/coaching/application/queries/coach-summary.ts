// SPDX-License-Identifier: Apache-2.0
import type { GoalEvent, PlannedSession } from '../../domain/model';

/**
 * A word for form (TSB) in the commonly used bands: above +5 fresh, -10 to +5 neutral,
 * -30 to -10 building fitness, below -30 heavy fatigue. An estimate from saved load,
 * not a readiness measurement; unknown form has no word.
 */
export function formWord(tsb: number | null): string | null {
	if (tsb == null) return null;
	if (tsb > 5) return 'fresh';
	if (tsb >= -10) return 'neutral';
	if (tsb >= -30) return 'building fitness';
	return 'carrying heavy fatigue';
}

/** Whole UTC days from today to the goal; negative once the goal has passed. */
export const daysUntil = (goalDate: string, today: string) =>
	Math.round((Date.parse(`${goalDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

/**
 * How far the goal event is from `today`, as the coach summary says it: "in 12 days",
 * "tomorrow", "today" or "was 3 days ago".
 */
export function goalCountdown(goal: GoalEvent, today: string): string {
	const days = daysUntil(goal.date, today);
	if (days > 1) return `${goal.name} in ${days} days`;
	if (days === 1) return `${goal.name} tomorrow`;
	if (days === 0) return `${goal.name} today`;
	return `${goal.name} was ${-days} ${days === -1 ? 'day' : 'days'} ago`;
}

/** One sentence on form and today, from the coach's decision and the analysis estimate. */
export function coachSentence(tsb: number | null, session: PlannedSession | null): string {
	const word = formWord(tsb);
	const form = word ? `Your form is ${word} (TSB ${Math.round(tsb!)})` : 'Your form is unknown';
	const today = session
		? `today: ${session.minutes} min ${session.intensity === 'hard' ? 'hard' : 'easy'} session.`
		: 'today: no session planned.';
	return `${form}; ${today}`;
}
