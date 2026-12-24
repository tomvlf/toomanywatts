// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { SPORTS } from '$lib/shared-kernel/sports';
import type { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
import type { StartChoices } from './start-choices.svelte';
import type { ShelfRecord } from './shelf';
import { prepareRide, type PrepareInput } from './prepare-ride';

/** The capture module is loaded only on a start; the test stands in for it. */
const activity = vi.hoisted(() => ({
	loadWorkoutPlan: vi.fn(),
	loadCourse: vi.fn(),
	saveBodyWeight: vi.fn(),
	shiftingMass: vi.fn()
}));
vi.mock('$lib/activity', () => activity);

const plan = {
	workoutId: 'w1',
	ftp: 250,
	steps: [
		{
			seconds: 300,
			phase: 'main',
			from: { watts: 250, percent: null, pace: null, hr: null },
			to: { watts: 250, percent: null, pace: null, hr: null },
			cadence: null
		}
	]
};
const profile = {
	source: { kind: 'route', id: 'r1' },
	name: 'Hill',
	lengthM: 8400,
	points: [
		{ d: 0, alt: 100, grade: 0 },
		{ d: 8400, alt: 600, grade: 6 }
	]
};

const free: ShelfRecord = {
	id: 'free-ride',
	kind: 'free',
	name: 'Free ride',
	line: 'Indoor',
	sport: 'ride',
	mode: 'indoor',
	disc: null
};
const freeRun: ShelfRecord = { ...free, id: 'free-run', name: 'Free run', sport: 'run' };
const workout: ShelfRecord = {
	...free,
	id: 'opened-w1',
	kind: 'workout',
	name: 'Pyramid',
	workoutId: 'w1'
};
const course: ShelfRecord = {
	...free,
	id: 'course-route-r1',
	kind: 'course',
	name: 'Hill',
	course: { kind: 'route', id: 'r1' }
};

/** The page's fakes: only what prepareRide reads and writes. */
function fakeSession() {
	return { disposed: false } as unknown as RideSession;
}
function fakeChoices(over: Record<string, unknown> = {}) {
	return {
		threshold: '',
		hr: null,
		shiftingOn: false,
		weightNeeded: false,
		bodyWeight: '',
		keepAwake: false,
		...over
	} as unknown as StartChoices;
}

function makeInput(
	record: ShelfRecord,
	session: RideSession,
	choices: StartChoices,
	over: Partial<PrepareInput> = {}
): PrepareInput {
	return {
		session,
		choices,
		record,
		descriptor: SPORTS.ride,
		value: 0,
		checkPlannedSession: vi.fn(),
		onPlanError: vi.fn(),
		onSheetError: vi.fn(),
		simulate: false,
		...over
	};
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('prepareRide', () => {
	it('starts a free indoor ride with no plan, no course and no mass', async () => {
		const result = await prepareRide(makeInput(free, fakeSession(), fakeChoices()));
		expect(result).toEqual({
			sport: 'ride',
			mode: 'indoor',
			simulate: false,
			thresholds: {},
			ftp: null,
			plan: undefined,
			course: null,
			mass: null,
			keepAwake: false,
			resistance: true
		});
		expect(activity.loadWorkoutPlan).not.toHaveBeenCalled();
		expect(activity.loadCourse).not.toHaveBeenCalled();
	});

	it('passes a watts threshold as FTP', async () => {
		const result = await prepareRide(
			makeInput(free, fakeSession(), fakeChoices({ threshold: '250' }), { value: 250 })
		);
		expect(result?.ftp).toBe(250);
		expect(result?.thresholds).toEqual({ ftp: 250 });
	});

	it('passes a pace threshold as seconds for a run, without resistance', async () => {
		const result = await prepareRide(
			makeInput(freeRun, fakeSession(), fakeChoices({ threshold: '5:30' }), {
				descriptor: SPORTS.run,
				value: 330
			})
		);
		expect(result?.sport).toBe('run');
		expect(result?.ftp).toBeNull();
		expect(result?.thresholds).toEqual({ paceSeconds: 330 });
		expect(result?.resistance).toBe(false);
	});

	it('passes the threshold heart rate through', async () => {
		const result = await prepareRide(
			makeInput(free, fakeSession(), fakeChoices({ threshold: '250', hr: 180 }), { value: 250 })
		);
		expect(result?.thresholds).toEqual({ ftp: 250, hr: 180 });
	});

	it('passes the simulator and the wake lock choice through', async () => {
		const result = await prepareRide(
			makeInput(free, fakeSession(), fakeChoices({ keepAwake: true }), { simulate: true })
		);
		expect(result?.simulate).toBe(true);
		expect(result?.keepAwake).toBe(true);
	});

	it('loads the workout plan indoors, with the FTP the rider confirmed', async () => {
		activity.loadWorkoutPlan.mockResolvedValue(ok(plan));
		const result = await prepareRide(
			makeInput(workout, fakeSession(), fakeChoices({ threshold: '250' }), { value: 250 })
		);
		expect(activity.loadWorkoutPlan).toHaveBeenCalledWith('w1', 250);
		expect(result?.plan).toEqual(ok(plan));
	});

	it('runs no plan outdoors: there is no trainer to set', async () => {
		const outside = { ...workout, mode: 'outdoor' as const };
		const result = await prepareRide(makeInput(outside, fakeSession(), fakeChoices()));
		expect(activity.loadWorkoutPlan).not.toHaveBeenCalled();
		expect(result?.plan).toBeUndefined();
		expect(result?.mode).toBe('outdoor');
	});

	it('still starts when the plan does not load: the cockpit says the steps are off', async () => {
		activity.loadWorkoutPlan.mockResolvedValue(err('cannot read the workout'));
		const result = await prepareRide(makeInput(workout, fakeSession(), fakeChoices()));
		expect(result?.plan).toEqual(err('cannot read the workout'));
	});

	it('refuses a course that does not load, at the course field of the sheet', async () => {
		activity.loadCourse.mockResolvedValue(err('bad file'));
		const input = makeInput(course, fakeSession(), fakeChoices());
		const result = await prepareRide(input);
		expect(result).toBeNull();
		expect(input.onSheetError).toHaveBeenCalledWith(
			'course',
			expect.stringContaining('bad file')
		);
		expect(input.onPlanError).not.toHaveBeenCalled();
	});

	it('starts a course that loads', async () => {
		activity.loadCourse.mockResolvedValue(ok(profile));
		const result = await prepareRide(makeInput(course, fakeSession(), fakeChoices()));
		expect(activity.loadCourse).toHaveBeenCalledWith({ kind: 'route', id: 'r1' });
		expect(result?.course).toEqual(profile);
	});

	describe('the planned session', () => {
		const link = { planId: 'p1', plannedSessionId: 's1' };
		const prescription = { id: 's1', workoutId: 'w1', minutes: 56, sport: 'ride' };
		const planned: ShelfRecord = {
			...workout,
			plannedSession: link,
			prescription: prescription as ShelfRecord['prescription']
		};

		it('starts when today still recommends it', async () => {
			activity.loadWorkoutPlan.mockResolvedValue(ok(plan));
			const check = vi.fn().mockResolvedValue(ok(prescription));
			const input = makeInput(planned, fakeSession(), fakeChoices(), {
				checkPlannedSession: check
			});
			const result = await prepareRide(input);
			expect(check).toHaveBeenCalledWith(link);
			expect(result?.plannedSession).toEqual(link);
			expect(result?.plan).toEqual(ok(plan));
		});

		it('refuses when the recommendation moved on', async () => {
			const input = makeInput(planned, fakeSession(), fakeChoices(), {
				checkPlannedSession: vi.fn().mockResolvedValue(err('no longer recommended'))
			});
			const result = await prepareRide(input);
			expect(result).toBeNull();
			expect(input.onPlanError).toHaveBeenCalledWith('no longer recommended');
			expect(activity.loadWorkoutPlan).not.toHaveBeenCalled();
		});

		it('refuses when the prescribed workout changed', async () => {
			const input = makeInput(planned, fakeSession(), fakeChoices(), {
				checkPlannedSession: vi
					.fn()
					.mockResolvedValue(ok({ ...prescription, workoutId: 'w2' }))
			});
			const result = await prepareRide(input);
			expect(result).toBeNull();
			expect(input.onPlanError).toHaveBeenCalledWith('The planned workout has changed.');
		});

		it('starts nothing once the page is gone', async () => {
			const session = fakeSession();
			const check = vi.fn().mockImplementation(async () => {
				(session as { disposed: boolean }).disposed = true;
				return ok(prescription);
			});
			const input = makeInput(planned, session, fakeChoices(), { checkPlannedSession: check });
			const result = await prepareRide(input);
			expect(result).toBeNull();
			expect(activity.loadWorkoutPlan).not.toHaveBeenCalled();
		});
	});

	describe('virtual shifting', () => {
		it('refuses a typed weight that is not a number, at the weight field', async () => {
			const input = makeInput(
				free,
				fakeSession(),
				fakeChoices({ shiftingOn: true, weightNeeded: true, bodyWeight: 'abc' })
			);
			const result = await prepareRide(input);
			expect(result).toBeNull();
			expect(input.onSheetError).toHaveBeenCalledWith('weight', expect.stringContaining('weight'));
			expect(activity.saveBodyWeight).not.toHaveBeenCalled();
		});

		it('saves a typed weight first, then rides with rider plus bike', async () => {
			activity.saveBodyWeight.mockResolvedValue(ok(undefined));
			activity.shiftingMass.mockResolvedValue(ok(82));
			const choices = fakeChoices({
				shiftingOn: true,
				weightNeeded: true,
				bodyWeight: '75,5'
			});
			const result = await prepareRide(makeInput(free, fakeSession(), choices));
			expect(activity.saveBodyWeight).toHaveBeenCalledWith('ride', 75.5);
			expect(result?.mass).toBe(82);
			expect(choices.weightNeeded).toBe(false);
		});

		it('asks for a weight when none was ever entered', async () => {
			activity.shiftingMass.mockResolvedValue(ok(null));
			const choices = fakeChoices({ shiftingOn: true });
			const input = makeInput(free, fakeSession(), choices);
			const result = await prepareRide(input);
			expect(result).toBeNull();
			expect(input.onSheetError).toHaveBeenCalledWith('weight', expect.stringContaining('weight'));
			expect(choices.weightNeeded).toBe(true);
		});

		it('does not offer shifting on a workout, which prescribes its own targets', async () => {
			activity.loadWorkoutPlan.mockResolvedValue(ok(plan));
			const choices = fakeChoices({ shiftingOn: true });
			const result = await prepareRide(makeInput(workout, fakeSession(), choices));
			expect(activity.shiftingMass).not.toHaveBeenCalled();
			expect(result?.mass).toBeNull();
		});

		it('does not offer shifting to a run, whose trainer takes no ERG target', async () => {
			const choices = fakeChoices({ shiftingOn: true });
			const result = await prepareRide(
				makeInput(freeRun, fakeSession(), choices, { descriptor: SPORTS.run })
			);
			expect(activity.shiftingMass).not.toHaveBeenCalled();
			expect(result?.mass).toBeNull();
		});
	});
});
