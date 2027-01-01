// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ok, err } from '$lib/shared-kernel/types';
import { SPORTS } from '$lib/shared-kernel/sports';
import type { CoachDecision, PlannedSession } from '$lib/contexts/coaching/domain/model';
import type { CourseProfile } from '$lib/contexts/riding/domain/course-ride';
import type { WorkoutPlan } from '$lib/contexts/riding/domain/workout-run';
import {
	courseFrom,
	courseLine,
	courseRecord,
	freeRecord,
	loadShelf,
	outsideRecord,
	shelfRecords,
	todayRecord,
	type ShelfDeps
} from './shelf';

const ride = SPORTS.ride;
const run = SPORTS.run;

const target = (watts: number) => ({ watts, percent: null, pace: null, hr: null });
const plan = (workoutId: string, seconds: number[]): WorkoutPlan => ({
	workoutId,
	ftp: 250,
	steps: seconds.map((s, i) => ({
		seconds: s,
		phase: i === 0 ? 'warmup' : 'main',
		from: target(200),
		to: target(200),
		cadence: null
	}))
});

const session = (id: string, workoutId: string, minutes: number): PlannedSession => ({
	id,
	date: '2026-12-24',
	status: 'planned',
	phase: 'base',
	workoutId,
	minutes,
	intensity: 'easy',
	estimatedTss: null,
	appliedRules: [],
	sport: 'ride'
});

const decision = (s: PlannedSession | null): CoachDecision => ({
	id: 'd1',
	planId: 'p1',
	date: '2026-12-24',
	at: 0,
	session: s,
	explanation: '',
	confidence: 'medium',
	appliedRules: []
});

const profile = (lengthM: number, gain: number): CourseProfile => ({
	source: { kind: 'route', id: 'r1' },
	name: 'Haute Folie',
	lengthM,
	points: [
		{ d: 0, alt: 100, grade: 0 },
		{ d: lengthM, alt: 100 + gain, grade: 0 }
	]
});

it('does not add up the small bumps of a flat road', () => {
	const points = Array.from({ length: 401 }, (_, i) => ({ d: i * 100, alt: 10 + (i % 2), grade: 0 }));
	const flat = { ...profile(40_000, 0), points };
	expect(courseLine(flat)).toBe('40.0 km at 0.0%');
});

describe('courseFrom', () => {
	it('reads route and climb choices, and rides free on anything else', () => {
		expect(courseFrom('route:r1')).toEqual({ kind: 'route', id: 'r1' });
		expect(courseFrom('climb:c1')).toEqual({ kind: 'climb', id: 'c1' });
		expect(courseFrom('')).toBeNull();
		expect(courseFrom('bogus')).toBeNull();
		expect(courseFrom('route:')).toBeNull();
	});
});

describe('courseLine', () => {
	it('says the length and the average gradient', () => {
		expect(courseLine(profile(8400, 563))).toBe('8.4 km at 6.7%');
	});
});

describe('freeRecord and outsideRecord', () => {
	it('names the free record after the sport', () => {
		expect(freeRecord('ride', ride).name).toBe('Free ride');
		expect(freeRecord('run', run).name).toBe('Free run');
		expect(freeRecord('ride', ride).line).toBe('Indoor');
	});

	it('offers outside only for a sport with GPS, disabled without location support', () => {
		expect(outsideRecord('ride', ride, true)?.reason).toBeUndefined();
		const denied = outsideRecord('ride', ride, false);
		expect(denied?.reason).toMatch(/GPS is unavailable/);
		expect(denied?.line).toBe('GPS on');
	});
});

describe('shelfRecords', () => {
	it('keeps the owner’s order and skips today when it is the first record already', () => {
		const opened = {
			...freeRecord('ride', ride),
			id: 'opened-w1',
			kind: 'workout' as const,
			workoutId: 'w1'
		};
		const today = { ...opened, id: 'today-s1', workoutId: 'w1' };
		const other = { ...opened, id: 'today-s2', workoutId: 'w2' };
		const free = freeRecord('ride', ride);
		expect(
			shelfRecords({ opened, today, course: null, free, outside: null }).map((r) => r.id)
		).toEqual(['opened-w1', 'free-ride']);
		expect(
			shelfRecords({ opened, today: other, course: null, free, outside: null }).map((r) => r.id)
		).toEqual(['opened-w1', 'today-s2', 'free-ride']);
	});

	it('puts the free ride first for a rider who came for it', () => {
		const free = freeRecord('ride', ride);
		const today = { ...free, id: 'today-s1', kind: 'workout' as const, workoutId: 'w1' };
		expect(
			shelfRecords({ opened: null, today, course: null, free, outside: null, freeFirst: true }).map(
				(r) => r.id
			)
		).toEqual(['free-ride', 'today-s1']);
	});
});

describe('loadShelf', () => {
	const noCourses = async () => ok([]);
	const noOverview = async () => ok(null);

	function deps(overrides: Partial<ShelfDeps> = {}): ShelfDeps {
		return {
			getWorkout: async (id) => ok({ name: `Workout ${id}`, sport: 'ride' }),
			loadPlan: async (id) => ok(plan(id, [600, 1200])),
			listCourses: noCourses,
			loadCourse: async () => ok(profile(8400, 563)),
			coachOverview: noOverview,
			...overrides
		};
	}

	const input = {
		sport: 'ride',
		descriptor: ride,
		threshold: '250',
		courseChoice: '',
		gpsAvailable: true
	};

	it('offers the free ride and outside when nothing else exists', async () => {
		const state = await loadShelf(input, deps());
		expect(state.records.map((r) => r.name)).toEqual(['Free ride', 'Outside']);
		expect(state.notices).toEqual([]);
	});

	it('puts the opened workout first with its name, minutes and disc', async () => {
		const state = await loadShelf({ ...input, workoutLink: 'w1' }, deps());
		expect(state.records[0]).toMatchObject({
			kind: 'workout',
			name: 'Workout w1',
			line: '30 min',
			workoutId: 'w1',
			sport: 'ride'
		});
		expect(state.records[0].disc?.pieces.length).toBe(2);
		expect(state.leadSport).toBe('ride');
	});

	it('leads with the sport of an opened run, and keeps it off the ride shelf', async () => {
		const running = deps({ getWorkout: async () => ok({ name: 'Cruise', sport: 'Run' }) });
		const wrong = await loadShelf({ ...input, workoutLink: 'w1' }, running);
		expect(wrong.leadSport).toBe('run');
		expect(wrong.records.some((r) => r.kind === 'workout')).toBe(false);
		expect(wrong.notices).toEqual([]);
		const right = await loadShelf(
			{ ...input, sport: 'run', descriptor: run, threshold: '4:30', workoutLink: 'w1' },
			running
		);
		expect(right.records[0]).toMatchObject({ name: 'Cruise', sport: 'run' });
	});

	it('leads with the sport of today’s session when nothing was opened', async () => {
		const today = { ...session('s1', 'w9', 45), sport: 'run' };
		const planned = deps({ coachOverview: async () => ok({ decision: decision(today) }) });
		const wrong = await loadShelf(input, planned);
		expect(wrong.leadSport).toBe('run');
		expect(wrong.records.some((r) => r.id === 'today-s1')).toBe(false);
		const right = await loadShelf({ ...input, sport: 'run', descriptor: run }, planned);
		expect(right.records[0]).toMatchObject({ id: 'today-s1', sport: 'run' });
		expect((await loadShelf(input, deps())).leadSport).toBeNull();
	});

	it('checks the link against today’s recommendation and carries it on the first record', async () => {
		const s = session('s1', 'w1', 56);
		const state = await loadShelf(
			{ ...input, link: { planId: 'p1', plannedSessionId: 's1' } },
			deps({ coachOverview: async () => ok({ decision: decision(s) }) })
		);
		expect(state.planError).toBe('');
		expect(state.prescription?.id).toBe('s1');
		expect(state.records[0]).toMatchObject({
			workoutId: 'w1',
			line: '56 min',
			plannedSession: { planId: 'p1', plannedSessionId: 's1' }
		});
		// Today's session is the first record already, so it is not repeated.
		expect(state.records.filter((r) => r.kind === 'workout')).toHaveLength(1);
	});

	it('says when the link is no longer today’s recommendation', async () => {
		const state = await loadShelf(
			{ ...input, link: { planId: 'p1', plannedSessionId: 'gone' } },
			deps({ coachOverview: async () => ok({ decision: decision(session('s1', 'w1', 56)) }) })
		);
		expect(state.planError).toBe('This session is no longer today’s recommendation.');
		// The stale link starts nothing; today's actual recommendation may still be offered.
		expect(state.records.some((r) => r.plannedSession?.plannedSessionId === 'gone')).toBe(false);
		expect(state.prescription).toBeNull();
	});

	it('offers today’s planned session as its own record with its link', async () => {
		const s = session('s1', 'w9', 45);
		const state = await loadShelf(
			input,
			deps({ coachOverview: async () => ok({ decision: decision(s) }) })
		);
		const today = state.records.find((r) => r.id === 'today-s1');
		expect(today).toMatchObject({
			name: 'Workout w9',
			line: 'Today, 45 min',
			plannedSession: { planId: 'p1', plannedSessionId: 's1' }
		});
	});

	it('costs only its own record when a read fails, and says why in one line', async () => {
		const state = await loadShelf(
			{ ...input, workoutLink: 'w1' },
			deps({ loadPlan: async () => err('Cannot load the workout: gone') })
		);
		expect(state.records.some((r) => r.workoutId === 'w1')).toBe(false);
		expect(state.notices).toEqual(['Cannot load the workout: gone']);
		// The rest can still be started.
		expect(state.records.map((r) => r.name)).toEqual(['Free ride', 'Outside']);
	});

	it('still offers a planned session whose workout cannot be read, and says why', async () => {
		const unread = deps({
			getWorkout: async () => err('Workout not found.'),
			coachOverview: async () => ok({ decision: decision(session('s1', 'w9', 45)) })
		});
		const planned = { planId: 'p1', plannedSessionId: 's1' };
		const linked = await loadShelf({ ...input, link: planned }, unread);
		expect(linked.records[0]).toMatchObject({
			name: 'Planned ride',
			line: '45 min',
			workoutId: 'w9',
			plannedSession: planned,
			prescription: { id: 's1' },
			disc: null
		});
		expect(linked.notices).toEqual(['Workout not found.']);
		expect(linked.records.filter((r) => r.kind === 'workout')).toHaveLength(1);
		const today = await loadShelf(input, unread);
		expect(today.records[0]).toMatchObject({
			name: 'Planned ride',
			line: 'Today, 45 min',
			plannedSession: planned
		});
	});

	it('says a reason once when two records fail on it', async () => {
		const state = await loadShelf(
			{ ...input, workoutLink: 'w1' },
			deps({
				loadPlan: async () => err('No library.'),
				getWorkout: async () => err('No library.'),
				coachOverview: async () => ok({ decision: decision(session('s1', 'w9', 45)) })
			})
		);
		expect(state.notices).toEqual(['No library.']);
	});

	it('offers the course when the trainer takes a slope, chosen or first', async () => {
		const courses = [
			{ source: { kind: 'route' as const, id: 'r1' }, name: 'Haute Folie', lengthM: null },
			{ source: { kind: 'route' as const, id: 'r2' }, name: 'Other', lengthM: null }
		];
		const listing = async () => ok(courses);
		const first = await loadShelf(input, deps({ listCourses: listing }));
		expect(first.records.find((r) => r.kind === 'course')).toMatchObject({
			name: 'Haute Folie',
			line: '8.4 km at 6.7%'
		});
		const chosen = await loadShelf(
			{ ...input, courseChoice: 'route:r2' },
			deps({ listCourses: listing })
		);
		expect(chosen.records.find((r) => r.kind === 'course')?.name).toBe('Other');
	});

	it('opens on the road the rider pressed Start on, before today and never twice', async () => {
		const source = { kind: 'climb' as const, id: 'c1' };
		const road = { ...profile(1000, 80), source, name: 'Mur du Loup' };
		const listed = [{ source, name: 'Mur du Loup', lengthM: 1000 }];
		const state = await loadShelf(
			{ ...input, course: source },
			deps({ listCourses: async () => ok(listed), loadCourse: async () => ok(road) })
		);
		expect(state.records.map((r) => r.name)).toEqual(['Mur du Loup', 'Free ride', 'Outside']);
		expect(state.records[0]).toMatchObject({ course: source, line: '1.0 km at 8.0%' });
	});

	it('offers a part of a road beside the whole of it', async () => {
		const source = { kind: 'route' as const, id: 'r1' };
		const part = { ...source, part: { fromM: 0, toM: 500 } };
		const state = await loadShelf(
			{ ...input, course: part },
			deps({
				listCourses: async () => ok([{ source, name: 'Haute Folie', lengthM: null }]),
				loadCourse: async (asked) => ok({ ...profile(1000, 80), source: asked })
			})
		);
		const roads = state.records.filter((r) => r.kind === 'course');
		expect(roads.map((r) => r.course)).toEqual([part, source]);
		expect(new Set(roads.map((r) => r.id)).size).toBe(2);
	});

	it('keeps the other records when the asked road cannot be read, and says why', async () => {
		const state = await loadShelf(
			{ ...input, course: { kind: 'climb', id: 'gone' } },
			deps({ loadCourse: async () => err('This climb is no longer stored.') })
		);
		expect(state.records.map((r) => r.name)).toEqual(['Free ride', 'Outside']);
		expect(state.notices).toEqual(['This climb is no longer stored.']);
	});

	it('offers no course for a sport without slope, and says when listing fails', async () => {
		const running = await loadShelf({ ...input, sport: 'run', descriptor: run }, deps());
		expect(running.records.some((r) => r.kind === 'course')).toBe(false);
		const failed = await loadShelf(
			input,
			deps({ listCourses: async () => err('Cannot list courses: gone') })
		);
		expect(failed.records.some((r) => r.kind === 'course')).toBe(false);
		expect(failed.notices).toEqual(['Cannot list courses: gone']);
	});
});

describe('todayRecord', () => {
	it('is null without a session or a workout', () => {
		expect(
			todayRecord({ decision: decision(null), name: '', plan: plan('w', [60]), ftp: 250 })
		).toBeNull();
	});
});

describe('courseRecord', () => {
	it('draws the road disc at rest', () => {
		const record = courseRecord({
			option: { source: { kind: 'route', id: 'r1' }, name: 'Haute Folie', lengthM: null },
			profile: profile(8400, 563),
			sport: 'ride'
		});
		expect(record.road).toBe(true);
		expect(record.disc?.at).toBeNull();
		expect(record.disc?.total).toBe(8400);
	});
});
