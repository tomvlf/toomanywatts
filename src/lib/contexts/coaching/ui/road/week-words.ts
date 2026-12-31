// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words for a day in a week strip, the same on Home and Coach. The words follow the
 * active locale; these functions read them when called, never at module top level.
 */
import { shortHours } from '$lib/shared-kernel/format';
import type { RoadDay } from '../../application/queries/coach-road';
import { messages } from '../messages';

/** The short line under a day: its time, "Rest", "Goal" or "--". */
export function dayTime(day: RoadDay, planned: boolean): string {
	const m = messages();
	if (day.mark === 'done') return shortHours(day.session?.done ?? day.riddenMinutes);
	if (day.mark === 'open') return '--';
	if (day.mark === 'goal') return m.goal;
	if (day.session) return shortHours(day.session.minutes);
	return planned ? m.rest : '';
}

/** What a day is, for a screen reader: "hard ride, 1:15" or "rest". */
export function daySaid({ mark, session, riddenMinutes }: RoadDay, planned: boolean): string {
	const m = messages();
	if (mark === 'goal') return m.said_goal_day;
	if (!session) {
		if (mark === 'done') return m.said_done(shortHours(riddenMinutes));
		return planned ? m.said_rest : m.said_no_activity;
	}
	const name = m.kind_sport_low(session.kind, session.sport);
	if (mark === 'done') return m.said_name_done(name, shortHours(session.done ?? riddenMinutes));
	if (mark === 'missed') return m.said_name_missed(name, shortHours(session.minutes));
	if (mark === 'held') return m.said_name_held(name, shortHours(session.minutes));
	if (mark === 'open') return m.said_name_open(name);
	return m.said_name_time(name, shortHours(session.minutes));
}
