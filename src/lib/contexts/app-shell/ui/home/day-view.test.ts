// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { CoachDay } from '$lib/contexts/coaching/application/queries/coach-day';
import type {
	RoadCardState,
	RoadDay,
	RoadDaySession
} from '$lib/contexts/coaching/application/queries/coach-road';
import type { HomeToday } from '../../application/queries/home';
import { dayButtons, dayView, dayWord, landOf, todayView } from './day-view';
import type { Hills } from './hills';

/** A Thursday. */
const TODAY = '2027-02-04';
const HILLS: Hills = {
	steps: [
		[12, 0.55],
		[20, 0.9],
		[43, 0.5]
	],
	names: [{ text: '20 min', from: 0, to: 0 }]
};
const session = (over: Partial<RoadDaySession> = {}): RoadDaySession => ({
	id: 's1',
	workoutId: 'w1',
	sport: 'ride',
	kind: 'hard',
	minutes: 75,
	done: null,
	load: null,
	intensity: 'hard',
	status: 'planned',
	title: null,
	recordingId: null,
	...over
});
const road = (over: Partial<RoadDay> = {}): RoadDay => ({
	date: '2027-02-06',
	d: 5,
	today: false,
	goal: false,
	session: session(),
	ridden: false,
	riddenMinutes: null,
	mark: 'planned',
	...over
});
const card = (over: Partial<HomeToday> = {}) =>
	({ title: 'Hard ride', line: '1 h 15, 2 × 20', ...over }) as HomeToday;
/** The coach's day in one state; only what the view reads. */
const coach = (state: RoadCardState, own: RoadDaySession | null = session()) =>
	({
		road: {
			card: { state },
			weeks: [{ days: [road({ date: TODAY, today: true, session: own, mark: null })] }]
		},
		overview: { decision: { session: state === 'ride' ? own : null } }
	}) as unknown as CoachDay;
/** Half past two in the afternoon, on the clock of this device. */
const now = new Date(2027, 1, 4, 14, 30).getTime();

describe('today', () => {
	const view = (state: RoadCardState, own?: RoadDaySession | null, hills: Hills | null = HILLS) =>
		todayView({ card: card(), day: coach(state, own), first: false, hills, now });

	it('shows the hills with words only for a hard session, and when it will be done', () => {
		expect(view('ride')).toEqual({
			look: { kind: 'hard', steps: HILLS.steps, written: true },
			title: 'Hard ride',
			line: '1 h 15, done at 15:45'
		});
		const easy = view('ride', session({ kind: 'long', intensity: 'easy', minutes: 150 }));
		expect(easy.look).toEqual({ kind: 'long', steps: HILLS.steps, written: false });
		expect(easy.line).toBe('2 h 30, done at 17:00');
	});
	it('draws one low hill while the steps are unknown', () => {
		expect(view('ride', session(), null).look).toEqual({
			kind: 'hard',
			steps: [[75, 0.6]],
			written: false
		});
	});
	it('gives every run the land of a run', () => {
		expect(landOf({ kind: 'long', sport: 'run' })).toBe('run');
		expect(view('ride', session({ sport: 'run' })).look.kind).toBe('run');
	});
	it('gives a swim its own easy and hard water', () => {
		expect(landOf({ kind: 'easy', sport: 'swim' })).toBe('swim');
		expect(landOf({ kind: 'long', sport: 'swim' })).toBe('swim');
		expect(landOf({ kind: 'hard', sport: 'swim' })).toBe('swimhard');
		expect(view('ride', session({ sport: 'swim' })).look.kind).toBe('swimhard');
	});
	it('gives a row the river, a mountain lake for hard days and the still water between them', () => {
		expect(landOf({ kind: 'easy', sport: 'row' })).toBe('row');
		expect(landOf({ kind: 'long', sport: 'row' })).toBe('row');
		expect(landOf({ kind: 'hard', sport: 'row' })).toBe('rowhard');
		expect(view('ride', session({ sport: 'row' })).look.kind).toBe('rowhard');
	});
	it('shows what the coach says on every other day', () => {
		expect(view('done').look).toMatchObject({ kind: 'hard', done: true });
		expect(view('held').look).toMatchObject({ kind: 'hard', held: true });
		expect(view('done', null).look).toMatchObject({ kind: 'easy', done: true });
		expect(view('goal-day').look).toEqual({ kind: 'goal' });
		for (const state of ['rest', 'over', 'not-started'] as const)
			expect(view(state, null).look).toEqual({ kind: 'rest' });
	});
	it('has a picture without a plan, and for a first visit', () => {
		const none = { day: null, hills: null, now };
		const free = todayView({ ...none, card: card({ title: 'Free day', line: '' }), first: false });
		expect(free).toMatchObject({ look: { kind: 'easy' }, line: 'Ride what you like' });
		const welcome = card({ title: 'Your first ride', line: 'No plan needed' });
		expect(todayView({ ...none, card: welcome, first: true }).look).toEqual({ kind: 'new' });
	});
});

describe('another day', () => {
	const view = (over: Partial<RoadDay>, planned = true) =>
		dayView({ day: road(over), hills: HILLS, today: TODAY, goal: 'Gran fondo', planned });

	it('names the day', () => {
		const words = ['2027-02-02', '2027-02-03', TODAY, '2027-02-05', '2027-02-06'];
		expect(words.map((date) => dayWord(date, TODAY))).toEqual([
			'Tuesday',
			'Yesterday',
			'Today',
			'Tomorrow',
			'Saturday'
		]);
	});
	it('shows a planned workout with its hills', () => {
		expect(view({})).toEqual({
			look: { kind: 'hard', steps: HILLS.steps, written: true },
			title: 'Hard ride',
			line: 'Saturday, 1 h 15'
		});
	});
	it('says done, missed, held back and nothing recorded, and never guesses', () => {
		const past = { date: '2027-02-02' };
		const done = view({ ...past, mark: 'done', session: session({ done: 72 }) });
		expect(done).toMatchObject({ look: { done: true }, line: 'Tuesday, 1 h 12' });
		expect(view({ ...past, mark: 'done', session: null, riddenMinutes: null })).toMatchObject({
			title: 'Done',
			line: 'Tuesday, --'
		});
		expect(view({ ...past, mark: 'missed' })).toMatchObject({
			look: { absent: true },
			line: 'Tuesday, missed'
		});
		expect(view({ ...past, mark: 'open' })).toMatchObject({
			look: { absent: true },
			line: 'Tuesday, nothing recorded'
		});
		expect(view({ mark: 'held' })).toMatchObject({ look: { held: true } });
	});
	it('calls an empty day rest only with a plan', () => {
		const empty = { mark: null, session: null };
		expect(view(empty)).toMatchObject({ look: { kind: 'rest' }, title: 'Rest day' });
		expect(view(empty, false).title).toBe('Free day');
		expect(view({ ...empty, date: '2027-02-01' }, false).title).toBe('No activity');
		expect(view({ mark: 'goal', session: null })).toMatchObject({
			look: { kind: 'goal' },
			title: 'Gran fondo'
		});
	});
});

describe('the buttons of another day', () => {
	const labels = (over: Partial<RoadDay>, more: Partial<Parameters<typeof dayButtons>[0]> = {}) =>
		dayButtons({
			day: road(over),
			target: { kind: 'calendar' },
			today: TODAY,
			swaps: true,
			planned: true,
			marks: false,
			...more
		}).map(({ label }) => label);

	it('offers what can be done with that day, and the way back', () => {
		expect(labels({})).toEqual(['Swap with today', 'Today']);
		expect(labels({}, { swaps: false })).toEqual(['See the workout', 'Today']);
		expect(labels({ mark: 'missed' })).toEqual(['See the workout', 'Today']);
		expect(labels({ mark: 'done' })).toEqual(['See the day', 'Today']);
		const target = { kind: 'activity', id: 'a' } as const;
		expect(labels({ mark: 'done' }, { target })).toEqual(['See the ride', 'Today']);
		expect(labels({ mark: 'done', session: null }, { target })).toEqual([
			'See the activity',
			'Today'
		]);
		expect(labels({ mark: 'held' })).toEqual(['Why', 'Today']);
		expect(labels({ mark: 'goal', session: null })).toEqual(['See the plan', 'Today']);
	});
	it('asks about a day without a recording, and says missed only where the plan can', () => {
		expect(labels({ mark: 'open' })).toEqual(['Import the ride', 'Today']);
		expect(labels({ mark: 'open' }, { marks: true })).toEqual(['Import the ride', 'I missed it']);
	});
	it('adds a workout only on a day still to come, with a plan', () => {
		const empty = { mark: null, session: null };
		expect(labels(empty)).toEqual(['Add a workout', 'Today']);
		expect(labels({ ...empty, date: '2027-02-02' })).toEqual(['Today']);
		expect(labels(empty, { planned: false })).toEqual(['Today']);
	});
});
