// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import { dayNote, type CoachDay } from '$lib/contexts/coaching/application/queries/coach-day';
import { buildRoadOverview } from '$lib/contexts/coaching/application/queries/coach-road';
import { recordedByDay } from '$lib/contexts/coaching/application/queries/read-coach-road';
import { sportLabel, type CoachOverviewDto } from '$lib/contexts/coaching/application/dto';
import { activitySize, goalWhen, homeToday, targetOf, whenWord } from './home-words';

/** A Thursday; its week runs from Monday 1 to Sunday 7 February. */
const TODAY = '2027-02-04';
type Plan = CoachOverviewDto['plan'];
type Session = Plan['weeks'][number]['sessions'][number];
type Done = CoachDay['activities'][number];

const session = (over: Partial<Session> = {}): Session => ({
	id: 'today',
	date: TODAY,
	status: 'planned',
	phase: 'base',
	workoutId: 'w1',
	minutes: 75,
	intensity: 'hard',
	estimatedTss: 70,
	appliedRules: [],
	...over
});
const done = (day: string, over: Partial<Done> = {}): Done => ({
	id: `a-${day}`,
	sport: 'ride',
	day,
	durationMinutes: 60,
	tss: 50,
	simulated: false,
	name: null,
	...over
});
const listed = (over: Partial<ActivityListItemDto> = {}) =>
	({
		id: 'last',
		sport: 'ride',
		simulated: false,
		recordedAt: 1,
		durationMinutes: 62,
		distanceM: null,
		...over
	}) as ActivityListItemDto;

type Season = Readonly<{
	sessions?: readonly Session[];
	/** The session the coach offers today; none by default. */
	offered?: Session | null;
	activities?: readonly Done[];
	plan?: Partial<Plan>;
	today?: string;
}>;

/** One plan week with the coach's day and the calendar's week made from the same rows. */
function season({
	sessions = [],
	offered = null,
	activities = [],
	plan: over = {},
	today = TODAY
}: Season) {
	const plan = {
		id: 'plan',
		goal: { id: 'goal', name: 'Gran fondo', date: '2027-04-18', priority: 'A' },
		revision: 2,
		startDate: '2027-02-01',
		availability: [{ day: 1, sport: 'ride', minutes: 60 }],
		weeks: [
			{
				id: 'week',
				startDate: '2027-02-01',
				endDate: '2027-02-07',
				phase: 'base',
				scheduledMinutes: 300,
				sessions,
				appliedRules: []
			}
		],
		...over
	} as unknown as Plan;
	const decision = { planId: 'plan', date: today, session: offered, appliedRules: [] };
	const overview = { plan, decision, audit: [] } as unknown as CoachOverviewDto;
	const road = buildRoadOverview({
		plan,
		decision: overview.decision,
		activities,
		riddenByDate: recordedByDay(activities),
		titles: new Map([['w1', '4 × 8 min']]),
		sportLabel
	});
	const day: CoachDay = { overview, road, activities };
	return { day, road };
}
const noteOf = (day: CoachDay, checksFailed = false) =>
	dayNote(day, { checkIn: null, goalWarnings: [], checksFailed, launchError: '' });
const todayOf = (input: Season) => {
	const { day } = season(input);
	return homeToday({ day, note: noteOf(day), last: null });
};

describe('Today', () => {
	it('welcomes a first visit and needs no plan', () => {
		expect(homeToday({ day: null, note: null, last: null })).toEqual({
			title: 'Your first ride',
			line: 'No plan needed',
			warning: null,
			main: { kind: 'ride', label: 'Start', sport: 'ride' },
			quiet: {
				kind: 'library',
				label: 'Pick one',
				preset: { sport: 'ride', feel: 'medium', minutes: 60 }
			}
		});
	});

	it('is a free day in the last sport without a plan', () => {
		expect(homeToday({ day: null, note: null, last: listed({ sport: 'run' }) })).toMatchObject({
			title: 'Free day',
			main: { label: 'Start', sport: 'run' },
			quiet: { preset: { sport: 'run' } }
		});
	});

	it.each(['legacy', 'goal-directed'] as const)(
		'starts the very session the coach offers in a %s plan',
		(planningMode) => {
			const offered = session();
			expect(todayOf({ sessions: [offered], offered, plan: { planningMode } })).toMatchObject({
				title: 'Hard ride',
				line: '1 h 15, 4 × 8 min',
				warning: null,
				main: { kind: 'start', label: 'Start', planId: 'plan', plannedSessionId: 'today' },
				quiet: { label: 'Change', preset: { sport: 'ride', feel: 'hard', minutes: 75 } }
			});
		}
	);

	it('offers a planned swim at the pool', () => {
		const offered = session({ sport: 'swim' });
		expect(todayOf({ sessions: [offered], offered })).toMatchObject({
			main: { kind: 'start', label: 'At the pool', planId: 'plan', plannedSessionId: 'today' }
		});
	});

	it('speaks of runs in a running plan, and leaves an unknown title out', () => {
		const offered = session({ sport: 'run', intensity: 'easy', minutes: 40, workoutId: 'gone' });
		expect(todayOf({ sessions: [offered], offered })).toMatchObject({
			// The only session of its week is also its longest.
			title: 'Long run',
			line: '40 min',
			quiet: { preset: { sport: 'run', feel: 'easy', minutes: 40 } }
		});
	});

	it('repeats a warning beside a session that is still offered, but no good news', () => {
		const offered = session();
		const { day } = season({ sessions: [offered], offered });
		const said = (note: Parameters<typeof homeToday>[0]['note']) =>
			homeToday({ day, note, last: null }).warning;
		expect(said({ tone: 'warn', text: 'Soreness 6 of 7: keep today easy.' })).toBe(
			'Soreness 6 of 7: keep today easy.'
		);
		expect(said(noteOf(day, true))).toBe("Couldn't run today's checks.");
		expect(said({ tone: 'ok', text: 'Nothing stands in the way today.' })).toBeNull();
	});

	it('never starts a session the coach holds back', () => {
		expect(todayOf({ sessions: [session()] })).toMatchObject({
			title: 'Not today',
			line: 'No rides recorded yet, so no hard ride today.',
			main: { label: 'Ride easy', kind: 'library', preset: { feel: 'easy', minutes: 60 } },
			quiet: { label: 'Why', kind: 'coach' }
		});
	});

	it('shows the finished session, and its ride when the plan knows it', () => {
		const finished = (completedBy?: Session['completedBy']) =>
			todayOf({
				sessions: [session({ status: 'completed', completedBy })],
				activities: [done(TODAY)]
			});
		const by = { recordingId: `a-${TODAY}` } as Session['completedBy'];
		expect(finished(by)).toMatchObject({
			title: 'Done',
			line: '1 h',
			main: { kind: 'activity', label: 'See the ride', id: `a-${TODAY}` },
			quiet: null
		});
		expect(finished().main).toBeNull();
	});

	it('offers only the quiet button on a day without a session', () => {
		const rest = todayOf({ sessions: [session({ date: '2027-02-06', intensity: 'easy' })] });
		expect(rest).toMatchObject({
			title: 'Rest day',
			line: 'Next: Saturday, long ride, 1 h 15',
			main: null,
			quiet: { label: 'Ride anyway' }
		});
		expect(todayOf({ today: '2027-01-31' })).toMatchObject({
			title: 'Starts tomorrow',
			main: null,
			quiet: { label: 'Ride anyway' }
		});
	});

	it('has nothing to start for a swim: a workout to read, and the swim to type in', () => {
		expect(homeToday({ day: null, note: null, last: listed({ sport: 'swim' }) })).toMatchObject({
			title: 'Free day',
			main: { kind: 'library', label: 'Pick one', preset: { sport: 'swim' } },
			quiet: { kind: 'type', label: 'Type it in' }
		});
	});

	it('names the goal on its day and asks for a new one after it', () => {
		const goal = { id: 'goal', name: 'Gran fondo', date: TODAY, priority: 'A' } as const;
		expect(todayOf({ plan: { goal } })).toMatchObject({
			title: 'Goal day',
			line: 'Gran fondo',
			main: { kind: 'ride', label: 'Start' },
			quiet: null
		});
		expect(todayOf({ plan: { goal: { ...goal, date: '2027-02-03' } } })).toMatchObject({
			title: 'Season done',
			main: { kind: 'coach', label: 'New goal' }
		});
	});
});

describe('the words of an activity and a goal', () => {
	it('tells the last activity in a word and a number', () => {
		const words = ['2027-02-04', '2027-02-03', '2027-01-29', '2027-01-28', '2027-02-05'];
		expect(words.map((day) => whenWord(day, TODAY))).toEqual([
			'Today',
			'Yesterday',
			'Friday',
			'28 Jan',
			'5 Feb'
		]);
		expect(activitySize(listed({ distanceM: 42_345 }))).toBe('42.3 km');
		expect(activitySize(listed())).toBe('1 h 02');
		expect(activitySize(listed({ durationMinutes: null }))).toBe('--');
	});

	it('uses the sport of the day for the first hard target', () => {
		expect(targetOf('hard', 0.85, 200, 1000)).toBe('170 W');
		expect(targetOf('swimhard', 0.8, 200, 1000)).toBe('2:05 /100 m');
		expect(targetOf('swimhard', 0.8, 200, null)).toBe('');
		expect(targetOf('run', 0.8, 200, 1000)).toBe('');
		expect(targetOf('swimhard', undefined, 200, 1000)).toBe('');
		// A rower has watts of their own; the FTP on the bike says nothing about them.
		expect(targetOf('rowhard', 1.1, 200, 1000, 150)).toBe('165 W');
		expect(targetOf('rowhard', 1.1, 200, 1000)).toBe('');
	});

	it('counts down to the goal', () => {
		const days = ['2027-04-18', '2027-02-05', TODAY, '2027-02-01'];
		expect(days.map((date) => goalWhen(date, TODAY))).toEqual([
			'73 days',
			'Tomorrow',
			'Today',
			'Done'
		]);
	});
});
