// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words for a day in a week strip, the same on Home and Coach.
 */
import { shortHours } from '$lib/shared-kernel/format';
import { sportLabel } from '../../application/dto';
import { kindLabel, type RoadDay } from '../../application/queries/coach-road';

/** The short line under a day: its time, "Rest", "Goal" or "--". */
export function dayTime(day: RoadDay, planned: boolean): string {
	if (day.mark === 'done') return shortHours(day.session?.done ?? day.riddenMinutes);
	if (day.mark === 'open') return '--';
	if (day.mark === 'goal') return 'Goal';
	if (day.session) return shortHours(day.session.minutes);
	return planned ? 'Rest' : '';
}

/** What a day is, for a screen reader: "hard ride, 1:15" or "rest". */
export function daySaid({ mark, session, riddenMinutes }: RoadDay, planned: boolean): string {
	if (mark === 'goal') return 'goal day';
	if (!session) {
		if (mark === 'done') return `done, ${shortHours(riddenMinutes)}`;
		return planned ? 'rest' : 'no activity';
	}
	const name = kindLabel(session.kind, session.sport, sportLabel).toLowerCase();
	if (mark === 'done') return `${name}, done, ${shortHours(session.done ?? riddenMinutes)}`;
	if (mark === 'missed') return `${name}, missed, ${shortHours(session.minutes)}`;
	if (mark === 'held') return `${name}, held back, ${shortHours(session.minutes)}`;
	if (mark === 'open') return `${name}, nothing recorded`;
	return `${name}, ${shortHours(session.minutes)}`;
}
