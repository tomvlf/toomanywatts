// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import type { CoachDay } from '$lib/contexts/coaching/application/queries/coach-day';
import { buildRoadOverview } from '$lib/contexts/coaching/application/queries/coach-road';
import { buildPlanCalendar } from '$lib/contexts/coaching/application/queries/plan-calendar';
import { recordedByDay } from '$lib/contexts/coaching/application/queries/read-coach-road';
import { sportLabel, type CoachOverviewDto } from '$lib/contexts/coaching/application/dto';
import { weekTime } from '$lib/contexts/coaching/application/queries/plan-calendar';
import { dayTarget, homeWeek, lastActivity } from './home';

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
	const [week] = buildPlanCalendar(plan, activities, today, today, today);
	return { day, road, week: week! };
}

describe('This week', () => {
	it('lays the plan and the recordings over Monday to Sunday', () => {
		const { week, road } = season({
			sessions: [
				session({ id: 'a', date: '2027-02-01' }),
				session({ id: 'b', date: '2027-02-02', status: 'missed' }),
				session(),
				session({ id: 'd', date: '2027-02-06' })
			],
			activities: [done('2027-02-03'), done('2027-02-05', { simulated: true })]
		});
		const days = homeWeek(week, road);
		expect(days.map((day) => day.mark)).toEqual([
			'open',
			'missed',
			'done',
			'held',
			null,
			'planned',
			null
		]);
		expect(days.map((day) => day.d)).toEqual([0, 1, 2, 3, 4, 5, 6]);
		expect(days.map((day, i) => dayTarget(day, week.days[i]!))).toEqual([
			{ kind: 'ask' },
			{ kind: 'calendar' },
			{ kind: 'activity', id: 'a-2027-02-03' },
			{ kind: 'coach' },
			{ kind: 'calendar' },
			{ kind: 'workout', id: 'w1' },
			{ kind: 'calendar' }
		]);
		expect(weekTime(week)).toBe('1 h of 5 h');
	});

	it('shows recordings without a plan, and days before or after one', () => {
		const activities = [done(TODAY), done('2027-02-02'), done('2027-02-02', { id: 'second' })];
		const [week] = buildPlanCalendar(null, activities, TODAY, TODAY, TODAY);
		const days = homeWeek(week!, null);
		expect(days.map((day) => day.mark)).toEqual([null, 'done', null, 'done', null, null, null]);
		expect(days[1]!.riddenMinutes).toBe(120);
		expect(days[3]!.today).toBe(true);
		// Two activities on one day: the calendar lists both.
		expect(dayTarget(days[1]!, week!.days[1]!)).toEqual({ kind: 'calendar' });
		expect(weekTime(week!)).toBe('3 h');

		// The plan's weeks end the day before its goal, so the goal's day is not on the road.
		const goal = { id: 'goal', name: 'Fondo', date: '2027-02-14', priority: 'A' } as const;
		const late = season({ plan: { goal }, today: '2027-02-10' });
		const sunday = homeWeek(late.week, late.road)[6]!;
		expect(sunday.mark).toBe('goal');
		expect(dayTarget(sunday, late.week.days[6]!)).toEqual({ kind: 'coach' });
	});

	it('keeps an unknown time unknown and an empty week at zero', () => {
		expect(weekTime(season({}).week)).toBe('0 min');
		const unmeasured = season({ activities: [done(TODAY, { durationMinutes: null })] });
		expect(weekTime(unmeasured.week)).toBe('--');
	});
});

describe('the last activity', () => {
	it('is the newest real one with a date, whatever its sport', () => {
		const run = listed({ id: 'run', sport: 'run' });
		expect(lastActivity([listed({ simulated: true }), run, listed()])).toBe(run);
		expect(lastActivity([listed({ recordedAt: null })])).toBeNull();
	});
});
