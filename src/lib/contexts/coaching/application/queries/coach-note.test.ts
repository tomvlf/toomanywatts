// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { GuardrailWarning } from '../../domain/goal-model';
import { coachNote, whyThisDay } from './coach-note';

function makeWarning(ruleId: string, status: 'warning' | 'unavailable' = 'warning'): GuardrailWarning {
	return {
		id: `w-${ruleId}`,
		ruleId,
		status,
		explanation: '',
		planId: 'p1' as any,
		planRevision: 1
	};
}

describe('coachNote', () => {
	it('launch error wins first', () => {
		const note = coachNote({
			state: 'ride',
			launchError: 'Couldn\'t open the recorder.'
		});
		expect(note).toEqual({ tone: 'warn', text: 'Couldn\'t open the recorder.' });
	});

	it('held with missing evidence: days since last ride', () => {
		const note = coachNote({
			state: 'held',
			withheldRule: 'missing-or-limited-evidence',
			daysSinceLastRide: 9,
			hasAnyRide: true
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'No ride recorded for 9 days, so no hard ride today.'
		});
	});

	it('held with no rides at all', () => {
		const note = coachNote({
			state: 'held',
			withheldRule: 'missing-or-limited-evidence',
			daysSinceLastRide: null,
			hasAnyRide: false
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'No rides recorded yet, so no hard ride today.'
		});
	});

	it('held with limited evidence', () => {
		const note = coachNote({
			state: 'held',
			withheldRule: 'missing-or-limited-evidence',
			daysSinceLastRide: 3,
			hasAnyRide: true
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'Not enough recent rides for a hard ride today.'
		});
	});

	it('soreness warning', () => {
		const note = coachNote({
			state: 'ride',
			warnings: [makeWarning('guardrail-soreness')],
			checkin: { soreness: 6, wellness: null }
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'Soreness 6 of 7: keep today easy.'
		});
	});

	it('wellness warning', () => {
		const note = coachNote({
			state: 'ride',
			warnings: [makeWarning('guardrail-hooper-load')],
			checkin: { soreness: null, wellness: 21 }
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'Wellness score 21 of 28: keep today easy.'
		});
	});

	it('HRV below baseline', () => {
		const note = coachNote({
			state: 'ride',
			warnings: [makeWarning('guardrail-hrv-below-baseline')]
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'HRV is below your usual: keep today easy.'
		});
	});

	it('yesterday was hard', () => {
		const note = coachNote({
			state: 'ride',
			warnings: [makeWarning('guardrail-yesterday-hard')]
		});
		expect(note).toEqual({
			tone: 'warn',
			text: 'Yesterday was harder than planned: keep today easy.'
		});
	});

	it('checks could not run', () => {
		const note = coachNote({
			state: 'ride',
			checksFailed: true
		});
		expect(note).toEqual({
			tone: 'warn',
			text: "Couldn't run today's checks."
		});
	});

	it('checked in today, nothing fired', () => {
		const note = coachNote({
			state: 'ride',
			checkin: { soreness: 2, wellness: 20 },
			checkedInToday: true
		});
		expect(note).toEqual({
			tone: 'ok',
			text: 'Nothing stands in the way today.'
		});
	});

	it('returns null when nothing matches', () => {
		const note = coachNote({ state: 'ride' });
		expect(note).toBeNull();
	});
});

describe('whyThisDay', () => {
	it('ride: one hard ride in the week', () => {
		const reasons = whyThisDay({
			state: 'ride',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: true,
			isLongSession: false,
			today: '2027-02-04'
		});
		expect(reasons[0].text).toBe('Week 7 has one hard ride, and this is it.');
	});

	it('ride: two hard rides in the week', () => {
		const reasons = whyThisDay({
			state: 'ride',
			weekNumber: 7,
			hardRidesInWeek: 2,
			isHardSession: true,
			isLongSession: false,
			today: '2027-02-04'
		});
		expect(reasons[0].text).toBe('Week 7 has 2 hard rides.');
	});

	it('ride: last hard ride days ago', () => {
		const reasons = whyThisDay({
			state: 'ride',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: true,
			isLongSession: false,
			daysSinceLastHard: 7,
			today: '2027-02-04'
		});
		expect(reasons.some((r) => r.text === 'Your last hard ride was 7 days ago.')).toBe(true);
	});

	it('ride: within longest ride of last 30 days', () => {
		const reasons = whyThisDay({
			state: 'ride',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: true,
			isLongSession: false,
			plannedMinutes: 75,
			longest30Days: 140,
			today: '2027-02-04'
		});
		expect(
			reasons.some((r) =>
				r.text.includes('is within your longest ride of the last 30 days')
			)
		).toBe(true);
	});

	it('done: planned vs ridden', () => {
		const reasons = whyThisDay({
			state: 'done',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: false,
			isLongSession: false,
			plannedMinutes: 75,
			riddenMinutes: 73,
			planChanged: false,
			today: '2027-02-04'
		});
		expect(reasons[0].text).toBe('Planned 1 h 15, ridden 1 h 13.');
		expect(reasons[1].text).toBe('The rest of the week stays as planned.');
	});

	it('done: plan changed', () => {
		const reasons = whyThisDay({
			state: 'done',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: false,
			isLongSession: false,
			plannedMinutes: 75,
			riddenMinutes: 73,
			planChanged: true,
			today: '2027-02-04'
		});
		expect(reasons.some((r) => r.text.includes('stays as planned'))).toBe(false);
	});

	it('rest: no ride planned on weekday', () => {
		const reasons = whyThisDay({
			state: 'rest',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: false,
			isLongSession: false,
			todayWeekday: 'Friday',
			today: '2027-02-05'
		});
		expect(reasons[0].text).toBe('No ride planned on Friday.');
	});

	it('rest: yesterday hard and long this week', () => {
		const reasons = whyThisDay({
			state: 'rest',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: false,
			isLongSession: false,
			todayWeekday: 'Saturday',
			yesterdayWasHard: true,
			longThisWeek: true,
			longWeekday: 'Sunday',
			today: '2027-02-06'
		});
		expect(reasons.some((r) => r.text.includes('Yesterday was your hard ride.'))).toBe(true);
		expect(reasons.some((r) => r.text.includes('Sunday is your long one.'))).toBe(true);
	});

	it('held: no ride since date', () => {
		const reasons = whyThisDay({
			state: 'held',
			weekNumber: 7,
			hardRidesInWeek: 1,
			isHardSession: false,
			isLongSession: false,
			lastRideDate: '2027-01-26',
			planChanged: false,
			today: '2027-02-04'
		});
		expect(reasons[0].text).toBe('No ride recorded since 26 January.');
		expect(reasons[1].text).toBe('Without recent rides the coach gives no hard ones.');
		expect(reasons[2].text).toBe('Your plan has not changed.');
	});

	it('not-started: no reasons', () => {
		const reasons = whyThisDay({
			state: 'not-started',
			weekNumber: 1,
			hardRidesInWeek: 0,
			isHardSession: false,
			isLongSession: false,
			today: '2027-02-04'
		});
		expect(reasons).toHaveLength(0);
	});
});
