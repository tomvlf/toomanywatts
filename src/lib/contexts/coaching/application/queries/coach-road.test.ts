// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import type { CoachDecision, DoneActivity, PlannedSession, Plan, PlanWeek } from '../../domain/model';
import {
	buildRoadOverview,
	clock,
	hours,
	isLongSession,
	dayKind,
	kindLabel,
	roadHeading,
	toRoadSeason,
	type RoadWeek
} from './coach-road';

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

describe('hours', () => {
	it('formats minutes the prototype way', () => {
		expect(hours(null)).toBe('--');
		expect(hours(45)).toBe('45 min');
		expect(hours(60)).toBe('1 h');
		expect(hours(75)).toBe('1 h 15');
		expect(hours(120)).toBe('2 h');
	});
});

describe('clock', () => {
	it('formats minutes as a clock', () => {
		expect(clock(null)).toBe('--');
		expect(clock(45)).toBe('45');
		expect(clock(75)).toBe('1:15');
		expect(clock(120)).toBe('2:00');
	});
});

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

describe('roadHeading', () => {
	it('formats days to go', () => {
		const goal = { id: 'g' as ID, name: 'Gran fondo', date: '2027-04-18', priority: 'A' as const };
		expect(roadHeading(goal, '2027-02-04').when).toBe('73 days to go');
		expect(roadHeading(goal, '2027-04-17').when).toBe('1 day to go');
		expect(roadHeading(goal, '2027-04-18').when).toBe('Today');
		expect(roadHeading(goal, '2027-04-20').when).toBe('2 days ago');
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
		expect(overview.card.button).toBe('start');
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
			simulated: false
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

	it('after the goal: season done', () => {
		const week = makeWeek({ startDate: '2027-04-16', endDate: '2027-04-18' });
		const plan = makePlan({ weeks: [week], goal: { id: 'g' as ID, name: 'Gran fondo', date: '2027-04-18', priority: 'A' } });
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
