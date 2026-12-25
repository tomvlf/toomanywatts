// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { GoalEvent } from '../../domain/model';
import type { DoneActivity } from '../../domain/model';
import { mondayOf, shiftDay } from './plan-calendar';
import type { PlanCalendarDay, PlanCalendarDto, PlanCalendarSession, PlanCalendarWeek } from './plan-calendar';
import { calendarMonth, weekLineName, type ElsewhereItem } from './calendar-month';

const TOT = { count: 0, minutes: null, minutesMissing: 0, tss: null, tssMissing: 0 };

const session = (over: Partial<PlanCalendarSession> & { id: string }): PlanCalendarSession => ({
	workoutId: 'w1',
	sport: 'ride',
	loadMethod: null,
	minutes: 60,
	estimatedTss: 50,
	intensity: 'easy',
	phase: 'base',
	status: 'planned',
	autoMatched: false,
	kind: 'easy',
	recordingId: null,
	movedFrom: null,
	skipped: false,
	added: false,
	...over
});

const activity = (over: Partial<DoneActivity> & { id: string }): DoneActivity => ({
	sport: 'ride',
	day: '2026-12-16',
	durationMinutes: 60,
	tss: 40,
	simulated: false,
	name: null,
	...over
});

const day = (
	date: string,
	over: { sessions?: PlanCalendarSession[]; activities?: DoneActivity[]; goal?: GoalEvent | null } = {}
): PlanCalendarDay => ({
	date,
	today: false,
	sessions: over.sessions ?? [],
	activities: over.activities ?? [],
	goal: over.goal ?? null,
	planned: TOT,
	done: TOT
});

const week = (start: string, days: PlanCalendarDay[]): PlanCalendarWeek => ({
	start,
	week: 1,
	end: shiftDay(start, 6),
	days,
	planned: TOT,
	done: TOT,
	completed: 0,
	missed: 0,
	withheld: 0
});

/** A read model holding exactly these days, grouped into their Monday weeks. */
const dtoWith = (days: PlanCalendarDay[], over: Partial<PlanCalendarDto> = {}): PlanCalendarDto => {
	const byWeek = new Map<string, PlanCalendarDay[]>();
	for (const item of days) {
		const start = mondayOf(item.date);
		byWeek.set(start, [...(byWeek.get(start) ?? []), item]);
	}
	return {
		planId: 'plan',
		goal: null,
		today: '2026-12-16',
		firstDay: '2026-12-14',
		lastDay: '2026-12-20',
		weeks: [...byWeek.entries()].map(([start, daysOfWeek]) => week(start, daysOfWeek)),
		...over
	};
};

const month = (calendar: PlanCalendarDto, value = '2026-12', elsewhere: readonly ElsewhereItem[] = []) =>
	calendarMonth({ calendar, month: value, elsewhere });

const weekOf = (weeks: ReturnType<typeof month>, start: string) => {
	const found = weeks.find((item) => item.start === start);
	if (!found) throw Error(`no week ${start}`);
	return found;
};
const dayOf = (weeks: ReturnType<typeof month>, date: string) => {
	const found = weeks.flatMap((item) => item.days).find((item) => item.date === date);
	if (!found) throw Error(`no day ${date}`);
	return found;
};

describe('the month layout', () => {
	it('lays whole Monday weeks from the Monday of the first to the Sunday after the last', () => {
		const weeks = month(dtoWith([]));
		expect(weeks.map((item) => item.start)).toEqual([
			'2026-11-30',
			'2026-12-07',
			'2026-12-14',
			'2026-12-21',
			'2026-12-28'
		]);
		expect(weeks.every((item) => item.days.length === 7)).toBe(true);
		expect(dayOf(weeks, '2026-11-30').inMonth).toBe(false);
		expect(dayOf(weeks, '2026-12-01').inMonth).toBe(true);
		expect(dayOf(weeks, '2026-12-31').inMonth).toBe(true);
		expect(dayOf(weeks, '2027-01-03').inMonth).toBe(false);
		expect(dayOf(weeks, '2026-12-16').today).toBe(true);
	});

	it('starts on the Monday before when the month starts on a Sunday', () => {
		const weeks = month(dtoWith([]), '2026-11');
		expect(weeks[0]!.start).toBe('2026-10-26');
		expect(weeks).toHaveLength(6);
		expect(dayOf(weeks, '2026-11-01').inMonth).toBe(true);
		expect(dayOf(weeks, '2026-10-31').inMonth).toBe(false);
	});

	it('spans the New Year inside one week', () => {
		const weeks = month(dtoWith([]), '2027-01');
		expect(weeks[0]!.start).toBe('2026-12-28');
		const first = weeks[0]!;
		expect(first.days.map((item) => item.date)).toEqual([
			'2026-12-28',
			'2026-12-29',
			'2026-12-30',
			'2026-12-31',
			'2027-01-01',
			'2027-01-02',
			'2027-01-03'
		]);
		expect(first.days[3]!.inMonth).toBe(false);
		expect(first.days[4]!.inMonth).toBe(true);
	});

	it('keeps weeks the read model does not cover empty', () => {
		const weeks = month(dtoWith([day('2026-12-16')]));
		expect(dayOf(weeks, '2026-12-01').items).toEqual([]);
		expect(weekOf(weeks, '2026-11-30').sum).toBe('');
	});
});

describe('a done session and its activity are one item', () => {
	it('pairs a completed session with the activity its recordingId names', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-16', {
					sessions: [
						session({ id: 's1', status: 'completed', kind: 'long', recordingId: 'a1', minutes: 90 })
					],
					activities: [activity({ id: 'a1', day: '2026-12-16', durationMinutes: 75, name: 'Morning' })]
				})
			])
		);
		const items = dayOf(weeks, '2026-12-16').items;
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			key: 's1',
			state: 'done',
			effort: 'long',
			minutes: 75,
			plannedMinutes: 90,
			activityId: 'a1',
			drawn: true
		});
		expect(items[0]!.session?.id).toBe('s1');
	});

	it('falls back to the longest activity of the sport on the day without a saved recordingId', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-16', {
					sessions: [session({ id: 's1', status: 'completed' })],
					activities: [
						activity({ id: 'a1', day: '2026-12-16', durationMinutes: 30 }),
						activity({ id: 'a2', day: '2026-12-16', durationMinutes: 80 }),
						activity({ id: 'a3', day: '2026-12-16', durationMinutes: 90, sport: 'run' })
					]
				})
			])
		);
		const items = dayOf(weeks, '2026-12-16').items;
		expect(items.find((item) => item.key === 's1')).toMatchObject({ activityId: 'a2', minutes: 80 });
		// The other activities stand on their own.
		expect(items.map((item) => item.key).sort()).toEqual(['a1', 'a3', 's1']);
	});

	it('shows a done session without any activity with unknown minutes', () => {
		const weeks = month(
			dtoWith([day('2026-12-16', { sessions: [session({ id: 's1', status: 'completed' })] })])
		);
		expect(dayOf(weeks, '2026-12-16').items[0]).toMatchObject({
			state: 'done',
			minutes: null,
			activityId: null,
			drawn: true
		});
	});
});

describe('activities on their own', () => {
	it('lists two activities on a day as two items, ordered by key', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-16', {
					activities: [
						activity({ id: 'b', day: '2026-12-16' }),
						activity({ id: 'a', day: '2026-12-16' })
					]
				})
			])
		);
		expect(dayOf(weeks, '2026-12-16').items.map((item) => item.key)).toEqual(['a', 'b']);
	});

	it('gives an activity its effort from load per hour, the LONG rule, or unknown', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-14', {
					activities: [
						// 70 per hour: hard.
						activity({ id: 'hard', day: '2026-12-14', durationMinutes: 60, tss: 70 }),
						// 30 per hour, the week's longest by 1.25x: long.
						activity({ id: 'long', day: '2026-12-14', durationMinutes: 100, tss: 50 }),
						// 30 per hour, not long: easy.
						activity({ id: 'easy', day: '2026-12-15', durationMinutes: 60, tss: 30 }),
						// No load: other.
						activity({ id: 'other', day: '2026-12-15', durationMinutes: 60, tss: null })
					]
				})
			])
		);
		const effort = (id: string) =>
			weeks.flatMap((item) => item.days).flatMap((item) => item.items).find((item) => item.key === id)
				?.effort;
		expect(effort('hard')).toBe('hard');
		expect(effort('long')).toBe('long');
		expect(effort('easy')).toBe('easy');
		expect(effort('other')).toBe('other');
	});

	it('lists a simulated activity but does not draw or count it', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-16', {
					activities: [activity({ id: 'sim', day: '2026-12-16', simulated: true })]
				})
			])
		);
		const item = dayOf(weeks, '2026-12-16').items[0]!;
		expect(item).toMatchObject({ drawn: false, simulated: true, state: 'done' });
		expect(dayOf(weeks, '2026-12-16').spoken).toContain('simulated');
		expect(weekOf(weeks, '2026-12-14').sum).toBe('');
	});
});

describe('session states', () => {
	it('marks a past planned session open, and not drawn when something was recorded', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-15', {
					sessions: [session({ id: 's1' })],
					activities: [activity({ id: 'a1', day: '2026-12-15' })]
				}),
				day('2026-12-14', { sessions: [session({ id: 's2' })] })
			])
		);
		const withRide = dayOf(weeks, '2026-12-15').items.find((item) => item.key === 's1')!;
		expect(withRide).toMatchObject({ state: 'open', drawn: false });
		const alone = dayOf(weeks, '2026-12-14').items.find((item) => item.key === 's2')!;
		expect(alone).toMatchObject({ state: 'open', drawn: true });
	});

	it('keeps a planned session today or later planned, even next to an activity', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-16', {
					sessions: [session({ id: 's1' })],
					activities: [activity({ id: 'a1', day: '2026-12-16' })]
				}),
				day('2026-12-20', { sessions: [session({ id: 's2' })] })
			])
		);
		expect(dayOf(weeks, '2026-12-16').items.find((item) => item.key === 's1')).toMatchObject({
			state: 'planned',
			drawn: true
		});
		expect(dayOf(weeks, '2026-12-20').items[0]).toMatchObject({ state: 'planned' });
	});

	it('marks missed, skipped and withheld by status', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-15', {
					sessions: [
						session({ id: 'm', status: 'missed' }),
						session({ id: 'k', status: 'missed', skipped: true }),
						session({ id: 'h', status: 'withheld' })
					]
				})
			])
		);
		const states = Object.fromEntries(
			dayOf(weeks, '2026-12-15').items.map((item) => [item.key, item.state])
		);
		expect(states).toEqual({ h: 'held', k: 'skipped', m: 'missed' });
	});
});

describe('ordering and the bar cap', () => {
	it('orders done, planned, the rest, elsewhere, then by key, and draws at most four bars', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-16', {
					sessions: [
						session({ id: 's-plan' }),
						session({ id: 's-held', status: 'withheld' }),
						session({ id: 's-done', status: 'completed', recordingId: 'a-done' })
					],
					activities: [
						activity({ id: 'a-done', day: '2026-12-16' }),
						activity({ id: 'a-own', day: '2026-12-16' }),
						activity({ id: 'a-sim', day: '2026-12-16', simulated: true })
					]
				})
			]),
			'2026-12',
			[{ id: 'x', day: '2026-12-16', name: 'Intervals', type: 'Ride', minutes: 45, load: 38 }]
		);
		const items = dayOf(weeks, '2026-12-16').items;
		// a-done is paired into s-done, so it is not an item of its own.
		expect(items.map((item) => item.key)).toEqual([
			'a-own',
			'a-sim',
			's-done',
			's-plan',
			's-held',
			'intervals:x'
		]);
		expect(items.filter((item) => item.drawn).map((item) => item.key)).toEqual([
			'a-own',
			's-done',
			's-plan',
			's-held'
		]);
		// The card still lists everything.
		expect(items).toHaveLength(6);
	});
});

describe('Intervals.icu listings', () => {
	it('shows them as elsewhere, never counted in a sum', () => {
		const weeks = month(
			dtoWith([day('2026-12-16')]),
			'2026-12',
			[{ id: 'x', day: '2026-12-16', name: 'Tempo', type: 'Ride', minutes: 45, load: null }]
		);
		const item = dayOf(weeks, '2026-12-16').items[0]!;
		expect(item).toMatchObject({
			key: 'intervals:x',
			state: 'elsewhere',
			name: 'Tempo',
			minutes: 45,
			load: null,
			drawn: true
		});
		expect(dayOf(weeks, '2026-12-16').spoken).toContain('planned in Intervals.icu');
		expect(weekOf(weeks, '2026-12-14').sum).toBe('');
		expect(weekOf(weeks, '2026-12-14').text).toBe('--');
	});
});

describe('the week line', () => {
	it('says done of planned this week, done for a week over, planned for a later week', () => {
		const weeks = month(
			dtoWith(
				[
					day('2026-12-14', {
						sessions: [session({ id: 's1', minutes: 60 })],
						activities: [activity({ id: 'a1', day: '2026-12-14', durationMinutes: 50 })]
					}),
					day('2026-12-16', { sessions: [session({ id: 's2', minutes: 90 })] }),
					day('2026-12-21', { sessions: [session({ id: 's3', minutes: 120 })] })
				],
				{ today: '2026-12-16' }
			)
		);
		// This week (14-20): 50 done of 150 planned.
		expect(weekOf(weeks, '2026-12-14').text).toBe('50 min of 2 h 30');
		// Last week is over: only done, and nothing was done.
		expect(weekOf(weeks, '2026-12-07').text).toBe('--');
		// Next week: what is planned.
		expect(weekOf(weeks, '2026-12-21').text).toBe('2 h');
	});

	it('counts missed and open as planned, but not skipped or held', () => {
		const weeks = month(
			dtoWith(
				[
					day('2026-12-14', {
						sessions: [
							session({ id: 'a', status: 'missed', minutes: 30 }),
							session({ id: 'b', minutes: 30 }),
							session({ id: 'c', status: 'missed', skipped: true, minutes: 30 }),
							session({ id: 'd', status: 'withheld', minutes: 30 })
						]
					})
				],
				{ today: '2026-12-16' }
			)
		);
		// a (missed) and b (open, past) count: 60 planned; c and d do not.
		expect(weekOf(weeks, '2026-12-14').text).toBe('-- of 1 h');
	});

	it('ends the line in a count of unknown durations, and shows -- when all are unknown', () => {
		const oneUnknown = month(
			dtoWith([
				day('2026-12-14', {
					activities: [
						activity({ id: 'a1', day: '2026-12-14', durationMinutes: 50 }),
						activity({ id: 'a2', day: '2026-12-14', durationMinutes: null })
					]
				})
			])
		);
		expect(weekOf(oneUnknown, '2026-12-14').text).toBe('50 min of -- + 1 unknown');
		const allUnknown = month(
			dtoWith([
				day('2026-12-14', {
					activities: [activity({ id: 'a1', day: '2026-12-14', durationMinutes: null })]
				})
			])
		);
		expect(weekOf(allUnknown, '2026-12-14').text).toBe('--');
		expect(weekOf(allUnknown, '2026-12-14').sum).toBe('--');
	});

	it('follows a swap across two weeks', () => {
		const weeks = month(
			dtoWith([
				day('2026-12-15', { sessions: [session({ id: 's1', minutes: 60, movedFrom: '2026-12-22' })] }),
				day('2026-12-22', { sessions: [session({ id: 's2', minutes: 90, movedFrom: '2026-12-15' })] })
			])
		);
		expect(dayOf(weeks, '2026-12-15').items[0]).toMatchObject({ key: 's1' });
		expect(dayOf(weeks, '2026-12-22').items[0]).toMatchObject({ key: 's2' });
		expect(weekOf(weeks, '2026-12-14').sum).toBe('1 h');
		expect(weekOf(weeks, '2026-12-21').sum).toBe('1 h 30');
	});
});

describe('the spoken day', () => {
	it('says the day, every item with its word, and the goal', () => {
		const goal: GoalEvent = { id: 'g', name: 'Gran fondo', date: '2026-12-26', priority: 'A' };
		const weeks = month(
			dtoWith([
				day('2026-12-26', {
					sessions: [session({ id: 's1', kind: 'long', minutes: 150 })],
					goal
				})
			])
		);
		expect(dayOf(weeks, '2026-12-26').goal).toBe('Gran fondo');
		expect(dayOf(weeks, '2026-12-26').spoken).toBe(
			'Saturday 26 December: Long ride, 2 h 30, planned; Gran fondo'
		);
	});

	it('says rest inside the plan, nothing planned outside it, nothing recorded in the past', () => {
		const weeks = month(
			dtoWith(
				[day('2026-12-10', { sessions: [session({ id: 's1' })] }), day('2026-12-20', { sessions: [session({ id: 's2' })] })],
				{ today: '2026-12-16' }
			)
		);
		expect(dayOf(weeks, '2026-12-16').spoken).toBe('Wednesday 16 December: rest');
		expect(dayOf(weeks, '2026-12-05').spoken).toBe('Saturday 5 December: nothing recorded');
		expect(dayOf(weeks, '2026-12-25').spoken).toBe('Friday 25 December: nothing planned');
		const noPlan = month(dtoWith([], { planId: null }), '2026-12');
		expect(dayOf(noPlan, '2026-12-16').spoken).toBe('Wednesday 16 December: nothing planned');
		expect(dayOf(noPlan, '2026-12-10').spoken).toBe('Thursday 10 December: nothing recorded');
	});
});

describe('the week line name', () => {
	it('names this, next and last week, else the week of a day', () => {
		expect(weekLineName('2026-12-14', '2026-12-16')).toBe('This week');
		expect(weekLineName('2026-12-21', '2026-12-16')).toBe('Next week');
		expect(weekLineName('2026-12-07', '2026-12-16')).toBe('Last week');
		expect(weekLineName('2026-03-02', '2026-12-16')).toBe('Week of 2 Mar');
	});
});
