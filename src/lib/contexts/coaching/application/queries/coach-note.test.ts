// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { GuardrailWarning } from '../../domain/goal-model';
import { coachNote, whyThisDay } from './coach-note';

const warning = (
	ruleId: string,
	status: 'warning' | 'unavailable' = 'warning'
): GuardrailWarning => ({
	id: `w-${ruleId}`,
	ruleId,
	status,
	explanation: '',
	planId: 'p1',
	planRevision: 1
});

const note = (input: Omit<Parameters<typeof coachNote>[0], 'sport'> & { sport?: string }) =>
	coachNote({ sport: 'ride', ...input });
const why = (input: Partial<Parameters<typeof whyThisDay>[0]>) =>
	whyThisDay({
		state: 'ride',
		sport: 'ride',
		weekNumber: 7,
		hardInWeek: 1,
		isHard: false,
		isLong: false,
		planChanged: false,
		...input
	}).map(({ text }) => text);

describe('coachNote', () => {
	it('shows a failed launch before anything else', () => {
		expect(
			note({ state: 'held', held: { kind: 'evidence' }, launchError: 'Couldn’t open.' })
		).toEqual({ tone: 'warn', text: 'Couldn’t open.' });
	});

	it.each([
		[{ daysSinceLast: 9, hasAny: true }, 'No ride recorded for 9 days, so no hard ride today.'],
		[{ daysSinceLast: null, hasAny: false }, 'No rides recorded yet, so no hard ride today.'],
		[{ daysSinceLast: 3, hasAny: true }, 'Not enough recent rides for a hard ride today.']
	])('held for missing evidence %j', (input, text) => {
		expect(note({ state: 'held', held: { kind: 'evidence' }, ...input })).toEqual({
			tone: 'warn',
			text
		});
	});

	it('names the plan’s sport, not always a ride', () => {
		expect(
			note({ state: 'held', sport: 'run', held: { kind: 'evidence' }, hasAny: false })?.text
		).toBe('No runs recorded yet, so no hard run today.');
	});

	it('blames the check that held the session, never missing rides', () => {
		const held = { kind: 'guardrail', ruleId: 'guardrail-soreness' } as const;
		expect(note({ state: 'held', held, checkin: { soreness: 6, wellness: null } })?.text).toBe(
			'Soreness 6 of 7: keep today easy.'
		);
		expect(note({ state: 'held', held: { kind: 'guardrail', ruleId: null } })?.text).toBe(
			'A check held this ride back.'
		);
	});

	it('says who called a session missed', () => {
		expect(
			note({ state: 'held', held: { kind: 'missed', confirmed: true, skipped: false } })
		).toEqual({
			tone: 'muted',
			text: 'You marked this ride as missed.'
		});
		expect(
			note({ state: 'held', held: { kind: 'missed', confirmed: false, skipped: false } })?.text
		).toBe('Counted as missed.');
		expect(
			note({ state: 'held', held: { kind: 'missed', confirmed: true, skipped: true } })?.text
		).toBe('You skipped this ride.');
	});

	it.each([
		['guardrail-soreness', { soreness: 6, wellness: null }, 'Soreness 6 of 7: keep today easy.'],
		[
			'guardrail-hooper-load',
			{ soreness: null, wellness: 21 },
			'Wellness score 21 of 28: keep today easy.'
		],
		['guardrail-hrv-below-baseline', null, 'HRV is below your usual: keep today easy.'],
		['guardrail-yesterday-hard', null, 'Yesterday was harder than planned: keep today easy.'],
		[
			'guardrail-today-hard',
			null,
			'Recent training was harder than planned: keep the next hard day easy.'
		],
		['guardrail-high-zone-time', null, 'Many hard minutes in 48 h: keep the next hard day easy.'],
		[
			'guardrail-high-session-rpe',
			null,
			'A recent session felt very hard: keep the next hard day easy.'
		],
		['guardrail-weekly-load-spike', null, 'Last week went well over plan.'],
		['guardrail-polarization-breach', null, 'Few easy minutes in the last 7 days.'],
		['guardrail-training-monotony', null, 'Your days are too much alike.']
	])('gives %s its line', (ruleId, checkin, text) => {
		expect(note({ state: 'ride', warnings: [warning(ruleId)], checkin })).toEqual({
			tone: 'warn',
			text
		});
	});

	it('never prints an unknown score', () => {
		const texts = ['guardrail-soreness', 'guardrail-hooper-load'].map(
			(id) => note({ state: 'ride', warnings: [warning(id)], checkin: null })?.text
		);
		expect(texts).toEqual([
			'You reported high soreness: keep today easy.',
			'Your wellness score is high: keep today easy.'
		]);
	});

	it('skips an unavailable check and one without a line', () => {
		const warnings = [
			warning('guardrail-soreness', 'unavailable'),
			warning('guardrail-unknown'),
			warning('guardrail-hrv-below-baseline')
		];
		expect(note({ state: 'ride', warnings })?.text).toBe(
			'HRV is below your usual: keep today easy.'
		);
	});

	it('says when the checks could not run', () => {
		expect(note({ state: 'ride', checksFailed: true, hardUnconfirmed: true })?.text).toBe(
			"Couldn't run today's checks."
		);
	});

	it('warns about a hard session little training confirms, once there is one to ride', () => {
		expect(note({ state: 'ride', hardUnconfirmed: true })?.text).toBe(
			'Little recent training recorded: take this ride with care.'
		);
		expect(note({ state: 'done', hardUnconfirmed: true })).toBeNull();
	});

	it('asks for the training days an imported plan does not have, below every warning', () => {
		expect(note({ state: 'ride', daysUnknown: true })?.text).toContain('Choose them under');
		expect(note({ state: 'ride', daysUnknown: true, checksFailed: true })?.tone).toBe('warn');
		expect(note({ state: 'over', daysUnknown: true })).toBeNull();
	});

	it('gives the all-clear only after a check-in, before the ride', () => {
		const checkin = { soreness: 2, wellness: 20 };
		expect(note({ state: 'ride', checkin, checkedInToday: true })).toEqual({
			tone: 'ok',
			text: 'Nothing stands in the way today.'
		});
		expect(note({ state: 'done', checkin, checkedInToday: true })).toBeNull();
		expect(note({ state: 'ride' })).toBeNull();
	});
});

describe('whyThisDay', () => {
	it('ride: how many hard ones the week has', () => {
		expect(why({ isHard: true })[0]).toBe('Week 7 has one hard ride, and this is it.');
		expect(why({ isHard: true, hardInWeek: 2 })[0]).toBe('Week 7 has 2 hard rides.');
	});

	it('ride: the long one is counted as long, whatever the hard ones are', () => {
		expect(why({ isLong: true, hardInWeek: 0 })).toEqual([
			'Week 7 has one long ride, and this is it.'
		]);
	});

	it('ride: last hard ride and the longest of 30 days', () => {
		expect(
			why({ isHard: true, daysSinceLastHard: 1, plannedMinutes: 75, longest30Days: 119.7 }).slice(1)
		).toEqual([
			'Your last hard ride was 1 day ago.',
			'1 h 15 is within your longest ride of the last 30 days, 2 h.'
		]);
	});

	it('done: planned against done, and only an unchanged plan is called unchanged', () => {
		const input = { state: 'done', plannedMinutes: 75, doneMinutes: 73 } as const;
		expect(why(input)).toEqual([
			'Planned 1 h 15, done 1 h 13.',
			'The rest of the week stays as planned.'
		]);
		expect(why({ ...input, planChanged: true })).toEqual(['Planned 1 h 15, done 1 h 13.']);
	});

	it('rest: what surrounds the day', () => {
		expect(
			why({
				state: 'rest',
				sport: 'run',
				todayWeekday: 'Friday',
				yesterdayWasHard: true,
				longWeekday: 'Sunday'
			})
		).toEqual([
			'No run planned on Friday.',
			'Yesterday was your hard run.',
			'Sunday is your long run.'
		]);
	});

	it('held: each cause gives its own reason', () => {
		const unchanged = 'The rest of your plan has not changed.';
		expect(why({ state: 'held', held: { kind: 'evidence' }, lastDate: '2027-01-26' })).toEqual([
			'No ride recorded since 26 January.',
			'Without enough recent rides the coach gives no hard ones.',
			unchanged
		]);
		expect(
			why({
				state: 'held',
				held: { kind: 'guardrail', ruleId: 'guardrail-soreness' },
				planChanged: true
			})
		).toEqual(['You reported high soreness.']);
		expect(why({ state: 'held', held: { kind: 'guardrail', ruleId: 'other' } })[0]).toBe(
			'A check held this ride back.'
		);
		expect(
			why({ state: 'held', held: { kind: 'missed', confirmed: true, skipped: false } })[0]
		).toBe('You marked this ride as missed.');
		expect(
			why({ state: 'held', held: { kind: 'missed', confirmed: false, skipped: false } })[0]
		).toBe('It was not recorded in time.');
		expect(
			why({ state: 'held', held: { kind: 'missed', confirmed: true, skipped: true } })[0]
		).toBe('You skipped this ride.');
	});

	it('leaves the row out before, on and after the season', () => {
		for (const state of ['not-started', 'goal-day', 'over'] as const)
			expect(why({ state })).toEqual([]);
	});
});
