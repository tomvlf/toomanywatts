// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import type {
	CoachDecision,
	DoneActivity,
	PlannedSession,
	Plan,
	PlanWeek
} from '../../domain/model';
import {
	buildRoadOverview,
	dayMark,
	isLongSession,
	dayKind,
	kindLabel,
	toRoadSeason
} from './coach-road';
import { recordedByDay } from './read-coach-road';

const sportLabel = (s: string) => (s === 'run' ? 'Run' : 'Ride');

function makeSession(overrides: Partial<PlannedSession> = {}): PlannedSession {
	return {
		id: 's1' as ID,
		date: '2027-02-04',
		status: 'planned',
		phase: 'base',
		workoutId: 'w1' as ID,
		minutes: 75,
		intensity: 'hard',
		estimatedTss: 80,
		appliedRules: [],
		...overrides
	};
}

function makeWeek(overrides: Partial<PlanWeek> = {}): PlanWeek {
	return {
		id: 'week1' as ID,
		startDate: '2027-02-01',
		endDate: '2027-02-07',
		phase: 'base',
		targetMinutes: 300,
		scheduledMinutes: 300,
		targetTss: null,
		scheduledTss: null,
		rampRate: 0,
		sessions: [],
		appliedRules: [],
		...overrides
	};
}

function makePlan(overrides: Partial<Plan> = {}): Plan {
	return {
		id: 'plan1' as ID,
		goal: { id: 'goal1' as ID, name: 'Gran fondo', date: '2027-04-18', priority: 'A' },
		startDate: '2027-02-01',
		generatedAt: 0,
		revision: 1,
		phase: 'base',
		periodization: 'linear',
		availability: [],
		polarizationTargets: null,
		evidence: {
			asOf: null,
			sufficiency: 'missing',
			ftpWatts: null,
			recentWeeklyMinutes: null,
			recentWeeklyTss: null,
			longestSessionMinutes: null
		},
		confidence: 'low',
		weeks: [],
		workoutIds: [],
		appliedRules: [],
		...overrides
	};
}

function makeDecision(overrides: Partial<CoachDecision> = {}): CoachDecision {
	return {
		id: 'decision1' as ID,
		planId: 'plan1' as ID,
		date: '2027-02-04',
		at: 0,
		session: null,
		explanation: '',
		confidence: 'low',
		appliedRules: [],
		...overrides
	};
}

describe('isLongSession', () => {
	it('requires 1.25x the next longest session', () => {
		const week = makeWeek({
			sessions: [
				makeSession({ id: 's1' as ID, minutes: 150, intensity: 'easy' }),
				makeSession({ id: 's2' as ID, minutes: 120, intensity: 'easy' })
			]
		});
		expect(isLongSession(week.sessions[0], week)).toBe(true);
		expect(isLongSession(week.sessions[1], week)).toBe(false);
	});

	it('a hard session is never long', () => {
		const week = makeWeek({
			sessions: [makeSession({ id: 's1' as ID, minutes: 200, intensity: 'hard' })]
		});
		expect(isLongSession(week.sessions[0], week)).toBe(false);
	});
});

describe('dayKind', () => {
	it('hard intensity wins', () => {
		const week = makeWeek({
			sessions: [makeSession({ intensity: 'hard', minutes: 200 })]
		});
		expect(dayKind(week.sessions[0], week)).toBe('hard');
	});

	it('long rule applies to easy sessions', () => {
		const week = makeWeek({
			sessions: [
				makeSession({ id: 's1' as ID, intensity: 'easy', minutes: 150 }),
				makeSession({ id: 's2' as ID, intensity: 'easy', minutes: 100 })
			]
		});
		expect(dayKind(week.sessions[0], week)).toBe('long');
		expect(dayKind(week.sessions[1], week)).toBe('easy');
	});
});

describe('kindLabel', () => {
	it('labels with the sport in lower case', () => {
		expect(kindLabel('hard', 'ride', sportLabel)).toBe('Hard ride');
		expect(kindLabel('long', 'run', sportLabel)).toBe('Long run');
		expect(kindLabel('easy', 'ride', sportLabel)).toBe('Easy ride');
	});
});

describe('buildRoadOverview', () => {
	it('builds weeks with days and sessions', () => {
		const session = makeSession({ date: '2027-02-04', intensity: 'hard', minutes: 75 });
		const week = makeWeek({ sessions: [session] });
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ session });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map([['w1' as ID, 'Sweet spot 3 × 12 min']]),
			sportLabel
		});
		expect(overview.weeks).toHaveLength(1);
		expect(overview.weeks[0].days).toHaveLength(7);
		expect(overview.weeks[0].current).toBe(true);
		expect(overview.current).toBe(0);
		expect(overview.started).toBe(true);
	});

	it('card shows ride state when decision has a session', () => {
		const session = makeSession({ date: '2027-02-04', intensity: 'hard', minutes: 75 });
		const week = makeWeek({ sessions: [session] });
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ session });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map([['w1' as ID, 'Sweet spot 3 × 12 min']]),
			sportLabel
		});
		expect(overview.card.state).toBe('ride');
		expect(overview.card.title).toBe('Hard ride');
		expect(overview.card.big).toBe('1 h 15');
		expect(overview.card.sub).toBe('Sweet spot 3 × 12 min');
		expect(overview.card).toMatchObject({ button: 'start', sessionId: 's1' });
	});

	it('card shows rest when no session today', () => {
		const week = makeWeek({ sessions: [] });
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ session: null });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.card.state).toBe('rest');
		expect(overview.card.title).toBe('Rest day');
	});

	it('card shows done when session is completed', () => {
		const session = makeSession({
			date: '2027-02-04',
			status: 'completed',
			intensity: 'easy',
			minutes: 75
		});
		const week = makeWeek({ sessions: [session] });
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ session: null });
		const activity: DoneActivity = {
			id: 'a1' as ID,
			sport: 'ride',
			day: '2027-02-04',
			durationMinutes: 73,
			tss: 78,
			simulated: false,
			name: null
		};
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [activity],
			riddenByDate: new Map([['2027-02-04', 73]]),
			titles: new Map(),
			sportLabel
		});
		expect(overview.card.state).toBe('done');
		expect(overview.card.title).toBe('Ride done');
		expect(overview.card.big).toBe('1 h 13');
	});

	it('card shows held when session is withheld', () => {
		const session = makeSession({
			date: '2027-02-04',
			status: 'withheld',
			intensity: 'hard',
			minutes: 75
		});
		const week = makeWeek({ sessions: [session] });
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ session: null });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.card.state).toBe('held');
		expect(overview.card.title).toBe('Not today');
	});

	it('handles a plan starting on a Wednesday', () => {
		const week = makeWeek({
			startDate: '2027-02-03', // Wednesday
			endDate: '2027-02-09',
			sessions: [makeSession({ date: '2027-02-04', intensity: 'hard' })]
		});
		const plan = makePlan({ weeks: [week], startDate: '2027-02-03' });
		const decision = makeDecision({ date: '2027-02-04' });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.weeks[0].days[0].date).toBe('2027-02-03');
		expect(overview.weeks[0].days[1].date).toBe('2027-02-04');
		expect(overview.weeks[0].days[1].today).toBe(true);
	});

	it('handles a last week of 3 days', () => {
		const week = makeWeek({
			startDate: '2027-04-16',
			endDate: '2027-04-18', // 3 days, ending on goal day
			sessions: []
		});
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ date: '2027-04-17' });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.weeks[0].days).toHaveLength(3);
	});

	it('before the start: not started', () => {
		const week = makeWeek({ startDate: '2027-03-01', endDate: '2027-03-07' });
		const plan = makePlan({ weeks: [week], startDate: '2027-03-01' });
		const decision = makeDecision({ date: '2027-02-04' });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.started).toBe(false);
		expect(overview.now).toBe(1);
		expect(overview.current).toBeNull();
		expect(overview.card.state).toBe('not-started');
	});

	it('on the first days of week 1 today stands at the start of the road, not before it', () => {
		const now = (date: string) =>
			buildRoadOverview({
				plan: makePlan({ weeks: [makeWeek()] }),
				decision: makeDecision({ date }),
				activities: [],
				riddenByDate: new Map(),
				titles: new Map(),
				sportLabel
			}).now;
		expect(now('2027-02-01')).toBe(1);
		expect(now('2027-02-04')).toBe(1);
		expect(now('2027-02-05')).toBeCloseTo(1 + 1 / 7);
	});

	it('after the goal: season done', () => {
		const week = makeWeek({ startDate: '2027-04-16', endDate: '2027-04-18' });
		const plan = makePlan({
			weeks: [week],
			goal: { id: 'g' as ID, name: 'Gran fondo', date: '2027-04-18', priority: 'A' }
		});
		const decision = makeDecision({ date: '2027-04-20' });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.card.state).toBe('over');
		expect(overview.card.title).toBe('Season done');
	});

	it('goal day: no session', () => {
		const week = makeWeek({ startDate: '2027-04-16', endDate: '2027-04-18' });
		const plan = makePlan({
			weeks: [week],
			goal: { id: 'g' as ID, name: 'Gran fondo', date: '2027-04-18', priority: 'A' }
		});
		const decision = makeDecision({ date: '2027-04-18', session: null });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		expect(overview.card.state).toBe('goal-day');
		expect(overview.card.title).toBe('Goal day');
	});
});

describe('the card and the week', () => {
	const build = (
		sessions: PlannedSession[],
		input: { session?: PlannedSession; activities?: DoneActivity[]; date?: string } = {}
	) =>
		buildRoadOverview({
			plan: makePlan({ weeks: [makeWeek({ sessions })] }),
			decision: makeDecision({
				session: input.session ?? null,
				...(input.date ? { date: input.date } : {})
			}),
			activities: input.activities ?? [],
			riddenByDate: recordedByDay(input.activities ?? []),
			titles: new Map([['w2' as ID, 'Endurance']]),
			sportLabel
		});
	const activity = (over: Partial<DoneActivity>): DoneActivity => ({
		id: 'a1' as ID,
		sport: 'ride',
		day: '2027-02-04',
		durationMinutes: 60,
		tss: 50,
		simulated: false,
		name: null,
		...over
	});

	it('describes the offered session, not the harder one of the day', () => {
		const hard = makeSession({ status: 'withheld' });
		const easy = makeSession({
			id: 's2' as ID,
			workoutId: 'w2' as ID,
			minutes: 45,
			intensity: 'easy'
		});
		expect(build([hard, easy], { session: easy }).card).toMatchObject({
			state: 'ride',
			title: 'Easy ride',
			big: '45 min',
			sub: 'Endurance',
			sessionId: 's2'
		});
	});

	it('opens the ride that completed the session, and offers nothing when it is unknown', () => {
		const done = makeSession({
			status: 'completed',
			completedBy: { recordingId: 'a1' as ID, match: 'linked' }
		});
		expect(build([done], { activities: [activity({ tss: null })] })).toMatchObject({
			card: { state: 'done', button: 'ride', recordingId: 'a1' }
		});
		// The measured load is missing: the estimate must not take its place.
		expect(
			build([done], { activities: [activity({ tss: null })] }).weeks[0].days[3].session?.load
		).toBeNull();
		expect(build([makeSession({ status: 'completed' })]).card).toMatchObject({
			state: 'done',
			big: '--',
			button: null
		});
	});

	it('opens the workout of a held session', () => {
		expect(build([makeSession({ status: 'withheld' })]).card).toMatchObject({
			state: 'held',
			button: 'open',
			workoutId: 'w1'
		});
	});

	it('announces only a session still to do', () => {
		const card = build([
			makeSession({ id: 'gone' as ID, date: '2027-02-05', status: 'withheld' }),
			makeSession({ id: 'next' as ID, date: '2027-02-06', intensity: 'easy', minutes: 60 })
		]).card;
		expect(card.sub).toBe('Next: Saturday, easy ride, 1 h');
	});

	it('names the first day in words before the start', () => {
		const { card } = build([makeSession({ date: '2027-02-02' })], { date: '2027-01-30' });
		expect(card.sub).toBe('First: Tuesday, hard ride, 1 h 15');
	});

	it('counts every activity of the week, beside or instead of the planned ones', () => {
		const done = makeSession({
			status: 'completed',
			completedBy: { recordingId: 'a1' as ID, match: 'linked' }
		});
		const open = makeSession({ id: 's2' as ID, date: '2027-02-05' });
		const week = (activities: DoneActivity[]) => build([done, open], { activities }).weeks[0].done;
		expect(
			week([
				activity({}),
				activity({ id: 'a2' as ID, sport: 'run', durationMinutes: 30 }),
				activity({ id: 'a3' as ID, day: '2027-02-05', durationMinutes: 40 }),
				activity({ id: 'a4' as ID, day: '2027-02-06', durationMinutes: 500, simulated: true })
			])
		).toBe(130);
		expect(week([activity({ durationMinutes: null })])).toBeNull();
		expect(build([open]).weeks[0].done).toBe(0);
	});
});

describe('toRoadSeason', () => {
	it('converts overview to RoadSeason', () => {
		const session = makeSession({ date: '2027-02-04' });
		const week = makeWeek({ sessions: [session], scheduledMinutes: 300 });
		const plan = makePlan({ weeks: [week] });
		const decision = makeDecision({ session });
		const overview = buildRoadOverview({
			plan,
			decision,
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		const season = toRoadSeason(overview);
		expect(season.minutes).toEqual([300]);
		expect(season.current).toBe(0);
		expect(season.started).toBe(true);
		expect(typeof season.now).toBe('number');
	});
});

describe('dayMark', () => {
	const today = '2027-02-04';
	const [past, coming] = ['2027-02-02', '2027-02-06'];
	const mark = (
		date: string,
		status: PlannedSession['status'] | null,
		{ ridden = false, goal = false, offered = true } = {}
	) => {
		const session = status && makeSession({ date, status });
		const { weeks } = buildRoadOverview({
			plan: makePlan({ weeks: [makeWeek({ sessions: session ? [session] : [] })] }),
			decision: makeDecision({ session: null }),
			activities: [],
			riddenByDate: new Map(),
			titles: new Map(),
			sportLabel
		});
		const day = weeks[0]!.days.find((item) => item.date === date)!;
		return dayMark({ ...day, ridden, goal }, { today, offered });
	};

	it('keeps a session without a recording apart from a missed one', () => {
		expect(mark(past, 'planned')).toBe('open');
		expect(mark(past, 'missed')).toBe('missed');
		expect(mark(today, 'planned')).toBe('planned');
		expect(mark(coming, 'planned')).toBe('planned');
	});

	it('marks a day done by its session or by any recording, planned or not', () => {
		expect(mark(past, 'completed')).toBe('done');
		expect(mark(past, null, { ridden: true })).toBe('done');
		expect(mark(past, 'planned', { ridden: true })).toBe('done');
		// The coach has not paired today's activity: the session may still be to come.
		expect(mark(today, 'planned', { ridden: true })).toBe('planned');
		// What the athlete said about the session is not undone by another activity.
		expect(mark(past, 'missed', { ridden: true })).toBe('missed');
	});

	it('shows what the coach holds back, today also before the plan says so', () => {
		expect(mark(coming, 'withheld')).toBe('held');
		expect(mark(today, 'planned', { offered: false })).toBe('held');
	});

	it('marks the goal and leaves an empty day empty', () => {
		expect(mark(coming, null, { goal: true })).toBe('goal');
		expect(mark(coming, null)).toBeNull();
	});

	it('is part of every day on the road', () => {
		const session = makeSession({ date: today });
		const build = (offered: PlannedSession | null) =>
			buildRoadOverview({
				plan: makePlan({ weeks: [makeWeek({ sessions: [session] })] }),
				decision: makeDecision({ session: offered }),
				activities: [],
				riddenByDate: new Map([[past, null]]),
				titles: new Map(),
				sportLabel
			}).weeks[0]!.days;
		expect(build(session).map((day) => day.mark)).toEqual([
			null,
			'done',
			null,
			'planned',
			null,
			null,
			null
		]);
		expect(build(null)[3]!.mark).toBe('held');
		// An activity without a measured time is still an activity.
		expect(build(session)[1]).toMatchObject({ ridden: true, riddenMinutes: null });
	});
});
