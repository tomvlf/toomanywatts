// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';

/** Point the externalized svelte runtime at its client build, as the component tests do. */
vi.mock('svelte', async () => {
	const { createRequire } = await import('node:module');
	const clientEntry = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/index-client.js');
	return await import(clientEntry);
});

import type { BeforeNavigate } from '$app/navigation';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Cockpit, LiveReading } from '$lib/activity';
import { RideSession, type RideCapture, type RideRequest } from './ride-session.svelte';
import { stepTarget } from './cockpit';
import { MANUAL_RESISTANCE, RunWorkout } from '../application/use-cases/RunWorkout';
import type { WorkoutPlan } from '../domain/workout-run';
import type { CourseSnapshot } from '../application/use-cases/RideCourse';
import type { CourseProfile } from '../domain/course-ride';
import type { ShiftingController, ShiftingSnapshot } from '../application/use-cases/RideShifting';

/** A recorder that does nothing on its own; each call is a spy the test can read or steer. */
function fakeCockpit() {
	return {
		stop: vi.fn(),
		save: vi.fn<() => Promise<Result<string>>>(async () => ok('recording-1')),
		finish: vi.fn<Cockpit['finish']>(async () =>
			ok({
				name: 'Pyramid',
				workout: null,
				steps: null,
				durations: null,
				figures: {
					seconds: 60,
					normalizedPower: null,
					averagePower: null,
					load: null,
					distanceM: null,
					climbedM: null
				}
			})
		),
		control: vi.fn<Cockpit['control']>(async () => ok(undefined)),
		pause: vi.fn<Cockpit['pause']>(async () => ok(undefined)),
		proceed: vi.fn<Cockpit['proceed']>(async () => ok(undefined)),
		hold: vi.fn<Cockpit['hold']>(async () => ok(undefined)),
		resume: vi.fn<Cockpit['resume']>(async () => ok(undefined)),
		path: () => [],
		where: () => null,
		follow: vi.fn(() => ok(undefined)),
		followCourse: () => ok(undefined),
		followShifting: () => ok(undefined),
		onControllerButton: vi.fn<Cockpit['onControllerButton']>(() => () => {}),
		buzz: async () => ok(undefined)
	} satisfies Cockpit;
}

type Hooks = {
	update: (value: LiveReading) => void;
	report: (message: string) => void;
	end: (message: string) => void;
};

type RigOverrides = {
	capture?: Partial<RideCapture>;
	hold?: (report: (message: string) => void) => Promise<Result<{ release(): void }>>;
};

function rig(
	begun: () => Promise<Result<Cockpit>> = async () => ok(cockpit),
	overrides: RigOverrides = {}
) {
	const hooks: Partial<Hooks> = {};
	const beginActivity = vi.fn<RideCapture['beginActivity']>(
		async (_sport, _mode, _simulate, _thresholds, update, report, end) => {
			Object.assign(hooks, { update, report, end });
			return begun();
		}
	);
	const capture: RideCapture = {
		beginActivity,
		// The real workout runner, on a still clock; its commands go to the fake cockpit.
		runWorkout: (ride, plan, notify) =>
			RunWorkout(plan, { now: () => 0 }, (c) => ride.control(c.mode, c.value), notify),
		rideCourse: () => err('No course in these tests.'),
		rideShifting: () => err('No shifting in these tests.'),
		pressControllerButton: () => ok(null),
		...overrides.capture
	};
	const release = vi.fn();
	const hold = vi.fn(overrides.hold ?? (async () => ok({ release })));
	const open = vi.fn(async () => {});
	const go = vi.fn(async () => {});
	const session = new RideSession({
		capture: async () => capture,
		screen: () => ({ hold }),
		open,
		go
	});
	return { session, beginActivity, hooks: hooks as Hooks, hold, release, open, go };
}

let cockpit = fakeCockpit();
const request = (overrides: Partial<RideRequest> = {}): RideRequest => ({
	sport: 'cycling',
	mode: 'indoor',
	simulate: true,
	thresholds: { ftp: 200 },
	ftp: 200,
	course: null,
	mass: null,
	keepAwake: false,
	driven: true,
	resistance: true,
	...overrides
});

/** A workout with watts: ERG starts on and the trainer holds its targets. */
const wattPlan: WorkoutPlan = {
	workoutId: 'w-watts',
	ftp: 200,
	steps: [
		{
			seconds: 60,
			phase: 'main',
			from: { watts: 100, percent: null, pace: null, hr: null },
			to: { watts: 100, percent: null, pace: null, hr: null },
			cadence: 90
		}
	]
};

/** A workout without watts: ERG stays off, so the rider sets the trainer. */
const percentOnly: WorkoutPlan = {
	workoutId: 'w',
	ftp: null,
	steps: [
		{
			seconds: 60,
			phase: 'main',
			from: { watts: null, percent: 80, pace: null, hr: null },
			to: { watts: null, percent: 80, pace: null, hr: null },
			cadence: null
		}
	]
};

function navigation(type: BeforeNavigate['type'], url: string | null) {
	const cancel = vi.fn();
	const to = url === null ? null : { url: new URL(url) };
	return { cancel, nav: { cancel, type, to } as unknown as BeforeNavigate };
}

async function started(overrides: Partial<RideRequest> = {}, rigOverrides: RigOverrides = {}) {
	cockpit = fakeCockpit();
	const ride = rig(undefined, rigOverrides);
	await ride.session.start(async () => request(overrides));
	return ride;
}

/** A course controller the test can steer; each action is a spy. */
function fakeCourse() {
	return {
		tick: vi.fn(),
		harder: vi.fn(() => ok(undefined)),
		easier: vi.fn(() => ok(undefined)),
		snapshot: vi.fn(() => ({}) as CourseSnapshot),
		stop: vi.fn()
	};
}

/** A virtual-shifting controller the test can steer. */
function fakeShifting(): ShiftingController {
	return {
		tick: vi.fn(),
		shift: vi.fn(),
		setGear: vi.fn(() => ok(undefined)),
		snapshot: vi.fn(() => ({}) as ShiftingSnapshot),
		stop: vi.fn()
	};
}

const courseProfile: CourseProfile = {
	source: { kind: 'route', id: 'route-1' },
	name: 'Test col',
	lengthM: 1000,
	points: [{ d: 0, alt: 100, grade: 5 }]
};

const press = (key: string) => new KeyboardEvent('keydown', { key, cancelable: true });

describe('RideSession', () => {
	it('begins the prepared ride and keeps its live figures', async () => {
		const { session, beginActivity, hooks } = await started();
		expect(beginActivity.mock.calls[0].slice(0, 4)).toEqual([
			'cycling',
			'indoor',
			true,
			{ ftp: 200 }
		]);
		expect(session.active).toBe(cockpit);
		expect(session.ftp).toBe(200);
		expect(session.busy).toBe(false);

		const sample = { at: 1000, power: 200, speedMps: null, grade: null, hr: null, cadence: null };
		hooks.update({ seconds: 1, paused: false, fixes: 0, sample });
		expect(session.live.seconds).toBe(1);
		expect(session.totals.energyJ).toBe(200);
	});

	it('stays on the form when preparing says no, and reports a preparation that throws', async () => {
		const { session, beginActivity } = rig();
		await session.start(async () => null);
		expect(beginActivity).not.toHaveBeenCalled();

		await session.start(async () => {
			throw new Error('storage gone');
		});
		expect(session.error).toBe('Cannot start: Error: storage gone');
		expect(session.busy).toBe(false);
		expect(session.active).toBeUndefined();
	});

	it('reports a ride that cannot begin', async () => {
		const { session } = rig(async () => err('No trainer.'));
		await session.start(async () => request());
		expect(session.error).toBe('No trainer.');
		expect(session.active).toBeUndefined();
	});

	it('runs a workout without watts and hands the trainer to the rider', async () => {
		const { session } = await started({ plan: ok(percentOnly) });
		expect(session.workout).toBeDefined();
		expect(session.steps).toBe(percentOnly.steps);
		expect(session.command).toBe('resistance');
		// Nothing was accepted yet, so the displayed target stays empty rather than guessing.
		expect(session.target).toBeNull();
		expect(session.workoutShown).toBe(true);
	});

	it('shows the manual target once the trainer accepts the ERG-off hand-off', async () => {
		const { session } = await started({ plan: ok(wattPlan) });
		expect(session.target).toBeNull();
		expect(session.workout?.erg(false).ok).toBe(true);
		session.manualResistance();
		// The fake cockpit accepts: the accepted resistance command fills the displayed target.
		await vi.waitFor(() => expect(session.target).toBe(MANUAL_RESISTANCE));
	});

	it('leaves the trainer alone when the sport takes no resistance', async () => {
		const { session } = await started({ plan: ok(percentOnly), resistance: false });
		expect(session.command).toBeUndefined();
	});

	it('records without steps when the workout could not load', async () => {
		const { session } = await started({ plan: err('Workout not found.') });
		expect(session.workout).toBeUndefined();
		expect(session.workoutNotice).toBe('Recording without workout steps: Workout not found.');
		expect(session.active).toBe(cockpit);
	});

	it('sends a manual target and says it was accepted', async () => {
		const { session } = await started();
		session.command = 'erg';
		session.target = 180;
		await session.apply();
		expect(cockpit.control).toHaveBeenLastCalledWith('erg', 180);
		expect(session.status).toBe('Accepted: ERG (W) 180');
	});

	it('steps the manual target with + and −, and leaves the keys to a running workout', async () => {
		const press = (key: string) => new KeyboardEvent('keydown', { key, cancelable: true });
		const { session } = await started();
		session.command = 'erg';
		session.target = 180;
		const plus = press('+');
		session.key(plus);
		expect(plus.defaultPrevented).toBe(true);
		expect(session.target).toBe(stepTarget('erg', 180, 1));
		await vi.waitFor(() => expect(session.busy).toBe(false));
		expect(cockpit.control).toHaveBeenLastCalledWith('erg', session.target);

		const { session: workoutRide } = await started({ plan: ok(percentOnly) });
		const minus = press('-');
		workoutRide.key(minus);
		expect(minus.defaultPrevented).toBe(false);
		expect(workoutRide.target).toBeNull();
	});

	it('opens the saved ride once committed, and lets that navigation through', async () => {
		const { session, open, hold, release } = await started({ keepAwake: true });
		await vi.waitFor(() => expect(hold).toHaveBeenCalled());
		await session.save();
		expect(release).toHaveBeenCalled();
		expect(open).toHaveBeenCalledWith('recording-1', 'cycling');

		const { cancel, nav } = navigation('goto', 'https://app.test/activity/recording-1');
		session.guard(nav);
		expect(cancel).not.toHaveBeenCalled();
	});

	it('keeps a failed save for a retry and still guards leaving', async () => {
		const { session, open } = await started();
		cockpit.save.mockResolvedValueOnce(err('Disk full.'));
		await session.save();
		expect(session.error).toBe('Disk full.');
		expect(session.stopped).toBe(true);
		expect(open).not.toHaveBeenCalled();

		const { cancel, nav } = navigation('link', 'https://app.test/calendar');
		session.guard(nav);
		expect(cancel).toHaveBeenCalled();

		await session.save();
		expect(open).toHaveBeenCalledWith('recording-1', 'cycling');
	});

	it('asks before leaving mid-ride, and continues there after a confirmed discard', async () => {
		const { session, go } = await started();
		const { cancel, nav } = navigation('link', 'https://app.test/calendar');
		session.guard(nav);
		expect(cancel).toHaveBeenCalled();
		expect(session.confirmDiscard).toBe(true);
		expect(session.leavingTo?.href).toBe('https://app.test/calendar');

		session.keepRecording();
		expect(session.confirmDiscard).toBe(false);
		expect(session.leavingTo).toBeNull();

		session.guard(nav);
		session.discard();
		expect(cockpit.stop).toHaveBeenCalled();
		expect(session.active).toBeUndefined();
		expect(go).toHaveBeenCalledWith(new URL('https://app.test/calendar'));
	});

	it('holds a closing tab with the browser prompt only, and lets everything through without a ride', async () => {
		const { session } = await started();
		const leave = navigation('leave', null);
		session.guard(leave.nav);
		expect(leave.cancel).toHaveBeenCalled();
		expect(session.confirmDiscard).toBe(false);

		session.discard();
		const link = navigation('link', 'https://app.test/calendar');
		session.guard(link.nav);
		expect(link.cancel).not.toHaveBeenCalled();
	});

	it('ends the ride unsaved when location is refused, and says why', async () => {
		const { session, hooks } = await started({ mode: 'outdoor' });
		hooks.end('Location access was denied.');
		expect(cockpit.stop).toHaveBeenCalled();
		expect(session.active).toBeUndefined();
		expect(session.error).toBe('Location access was denied.');
	});

	it('pauses and resumes GPS', async () => {
		const { session } = await started({ mode: 'outdoor' });
		await session.hold();
		expect(session.gpsHeld).toBe(true);
		await session.resume();
		expect(session.gpsHeld).toBe(false);
	});

	it('stops a ride that began after the page was gone', async () => {
		cockpit = fakeCockpit();
		let begin!: () => void;
		const { session } = rig(() => new Promise((resolve) => (begin = () => resolve(ok(cockpit)))));
		const starting = session.start(async () => request());
		await vi.waitFor(() => expect(begin).toBeDefined());
		session.dispose();
		begin();
		await starting;
		expect(cockpit.stop).toHaveBeenCalled();
		expect(session.active).toBeUndefined();
	});

	it('stops the running ride when the page goes', async () => {
		const { session } = await started({ plan: ok(percentOnly) });
		session.dispose();
		expect(cockpit.stop).toHaveBeenCalled();
		expect(session.disposed).toBe(true);
	});

	it('derives manual control and reports recorder messages', async () => {
		const { session, hooks } = await started();
		// No workout, course or shifting runs: the rider holds the trainer.
		expect(session.manual).toBe(true);
		hooks.report('Trainer refused the command.');
		expect(session.error).toBe('Trainer refused the command.');
	});

	it('ignores a second start while one is still beginning', async () => {
		cockpit = fakeCockpit();
		let release!: () => void;
		const ride = rig(() => new Promise((resolve) => (release = () => resolve(ok(cockpit)))));
		const first = ride.session.start(async () => request());
		await vi.waitFor(() => expect(ride.beginActivity).toHaveBeenCalled());
		await ride.session.start(async () => request());
		release();
		await first;
		expect(ride.beginActivity).toHaveBeenCalledTimes(1);
	});

	it('does not begin when the page is disposed while the capture module loads', async () => {
		cockpit = fakeCockpit();
		let resolveCapture!: (capture: RideCapture) => void;
		let loading = false;
		const capture: RideCapture = {
			beginActivity: vi.fn(async () => ok(cockpit)),
			runWorkout: () => err('unused'),
			rideCourse: () => err('unused'),
			rideShifting: () => err('unused'),
			pressControllerButton: () => ok(null)
		};
		const session = new RideSession({
			capture: () => {
				loading = true;
				return new Promise((resolve) => (resolveCapture = resolve));
			},
			screen: () => ({ hold: async () => ok({ release: vi.fn() }) }),
			open: async () => {},
			go: async () => {}
		});
		const starting = session.start(async () => request());
		await vi.waitFor(() => expect(loading).toBe(true));
		session.dispose();
		resolveCapture(capture);
		await starting;
		expect(session.active).toBeUndefined();
		expect(capture.beginActivity).not.toHaveBeenCalled();
	});

	it('ignores the recorder ending after the page was disposed', async () => {
		const { session, hooks } = await started();
		session.dispose();
		hooks.end('Location access was denied.');
		expect(session.error).toBe('');
	});

	it('routes controller presses and reports when nothing took them', async () => {
		// The default fake answers ok(null): nothing ran, no notice.
		const quiet = await started();
		const pressQuiet = cockpit.onControllerButton.mock.calls[0]![0] as (
			button: number,
			value: number
		) => void;
		pressQuiet(1, 1);
		expect(quiet.session.controllerNotice).toBe('');

		cockpit = fakeCockpit();
		const refused = rig(undefined, {
			capture: { pressControllerButton: () => err('Nothing to press.') }
		});
		await refused.session.start(async () => request());
		const pressRefused = cockpit.onControllerButton.mock.calls[0]![0] as (
			button: number,
			value: number
		) => void;
		pressRefused(1, 1);
		expect(refused.session.controllerNotice).toBe('Nothing to press.');

		// Once the ride is gone, later presses are ignored.
		refused.session.discard();
		pressRefused(1, 1);
		expect(refused.session.controllerNotice).toBe('');
	});

	it('rides a course and changes its difficulty with - and +', async () => {
		const course = fakeCourse();
		const { session } = await started(
			{ course: courseProfile },
			{ capture: { rideCourse: () => ok(course) } }
		);
		expect(session.course).toBe(course);
		expect(session.coursePoints).toBe(courseProfile.points);

		session.key(press('+'));
		expect(course.harder).toHaveBeenCalledOnce();
		session.key(press('-'));
		expect(course.easier).toHaveBeenCalledOnce();

		course.easier.mockReturnValueOnce(err('Grade refused.'));
		session.key(press('-'));
		expect(session.error).toBe('Grade refused.');
	});

	it('records without the course when it cannot start', async () => {
		const { session } = await started({ course: courseProfile });
		expect(session.course).toBeUndefined();
		expect(session.error).toBe('Recording without the course: No course in these tests.');
	});

	it('shifts gears with the arrow keys and keeps - and + on the course', async () => {
		const shifting = fakeShifting();
		const course = fakeCourse();
		const { session } = await started(
			{ course: courseProfile, mass: 80 },
			{
				capture: {
					rideCourse: () => ok(course),
					rideShifting: () => ok(shifting)
				}
			}
		);
		expect(session.shifting).toBe(shifting);

		session.key(press('ArrowUp'));
		expect(shifting.shift).toHaveBeenCalledWith(1);
		session.key(press('ArrowDown'));
		expect(shifting.shift).toHaveBeenCalledWith(-1);

		// With a course alongside, - and + stay on its difficulty.
		session.key(press('+'));
		expect(course.harder).toHaveBeenCalledOnce();
	});

	it('shifts without a course only on the arrow keys', async () => {
		const shifting = fakeShifting();
		const { session } = await started(
			{ mass: 80 },
			{ capture: { rideShifting: () => ok(shifting) } }
		);
		session.key(press('-'));
		expect(shifting.shift).not.toHaveBeenCalled();
	});

	it('records without virtual shifting when it cannot start', async () => {
		const { session } = await started({ mass: 80 });
		expect(session.shifting).toBeUndefined();
		expect(session.error).toBe('Recording without virtual shifting: No shifting in these tests.');
	});

	it('records without steps when the workout runner refuses', async () => {
		const { session } = await started(
			{ plan: ok(percentOnly) },
			{ capture: { runWorkout: () => err('No trainer.') } }
		);
		expect(session.workout).toBeUndefined();
		expect(session.workoutNotice).toBe('Recording without workout steps: No trainer.');
	});

	it('reports a screen hold that fails or goes dark, and the ride records on', async () => {
		cockpit = fakeCockpit();
		const refused = rig(undefined, { hold: async () => err('Wake lock refused.') });
		await refused.session.start(async () => request({ keepAwake: true }));
		await vi.waitFor(() => expect(refused.session.error).toBe('Wake lock refused.'));
		expect(refused.session.active).toBe(cockpit);

		cockpit = fakeCockpit();
		let report!: (message: string) => void;
		const dark = rig(undefined, {
			hold: async (r) => {
				report = r;
				return ok({ release: vi.fn() });
			}
		});
		await dark.session.start(async () => request({ keepAwake: true }));
		report('Screen went dark.');
		expect(dark.session.error).toBe('Screen went dark.');
	});

	it('releases a screen hold that arrives after the page was disposed', async () => {
		cockpit = fakeCockpit();
		const release = vi.fn();
		let resolveHold!: (value: Result<{ release(): void }>) => void;
		const ride = rig(undefined, { hold: () => new Promise((resolve) => (resolveHold = resolve)) });
		const starting = ride.session.start(async () => request({ keepAwake: true }));
		await vi.waitFor(() => expect(ride.hold).toHaveBeenCalled());
		ride.session.dispose();
		resolveHold(ok({ release }));
		await starting;
		await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
	});

	it('saves nothing without a ride, and keeps the error when opening the saved ride fails', async () => {
		const idle = rig();
		await idle.session.save();
		expect(idle.session.busy).toBe(false);
		expect(idle.open).not.toHaveBeenCalled();

		const ride = await started();
		cockpit.save.mockRejectedValueOnce(new Error('disk gone'));
		await ride.session.save();
		expect(ride.session.error).toBe('Cannot open saved activity: Error: disk gone');
		expect(ride.open).not.toHaveBeenCalled();
	});

	it('applies a manual target only when one is set, and reports a refused or failed control', async () => {
		const { session } = await started();
		await session.apply();
		expect(cockpit.control).not.toHaveBeenCalled();

		session.command = 'erg';
		await session.apply();
		expect(cockpit.control).not.toHaveBeenCalled();

		session.target = 180;
		cockpit.control.mockResolvedValueOnce(err('Refused.'));
		await session.apply();
		expect(session.error).toBe('Refused.');

		cockpit.control.mockRejectedValueOnce(new Error('boom'));
		await session.apply();
		expect(session.error).toBe('Control failed: Error: boom');
	});

	it('steps the target only with a command and a target to step from', async () => {
		const { session } = await started();
		session.step(1);
		session.command = 'erg';
		session.step(1);
		expect(session.target).toBeNull();
		expect(cockpit.control).not.toHaveBeenCalled();
	});

	it('leaves keys alone outdoors, without a manual target, or on an unrelated key', async () => {
		const outdoor = await started({ mode: 'outdoor' });
		outdoor.session.command = 'erg';
		outdoor.session.target = 180;
		outdoor.session.key(press('+'));
		expect(outdoor.session.target).toBe(180);

		const { session } = await started();
		session.key(press('+'));
		expect(session.target).toBeNull();
		session.command = 'erg';
		session.target = 180;
		session.key(press('a'));
		expect(session.target).toBe(180);
	});

	it('holds and resumes GPS only while riding, and reports failures', async () => {
		const idle = rig();
		await idle.session.hold();
		await idle.session.resume();
		expect(idle.session.gpsHeld).toBe(false);

		cockpit = fakeCockpit();
		const ride = await started();
		cockpit.hold.mockResolvedValueOnce(err('Permission denied.'));
		await ride.session.hold();
		expect(ride.session.error).toBe('Permission denied.');

		cockpit.hold.mockRejectedValueOnce(new Error('boom'));
		await ride.session.hold();
		expect(ride.session.error).toBe('Cannot pause GPS: Error: boom');

		cockpit.resume.mockResolvedValueOnce(err('Permission denied.'));
		await ride.session.resume();
		expect(ride.session.error).toBe('Permission denied.');

		cockpit.resume.mockRejectedValueOnce(new Error('boom'));
		await ride.session.resume();
		expect(ride.session.error).toBe('Cannot resume GPS: Error: boom');
	});

	it('pauses while a silent trainer still owes an answer to a command', async () => {
		const ride = await started();
		cockpit.control.mockReturnValueOnce(new Promise(() => {}));
		ride.session.command = 'erg';
		ride.session.target = 200;
		void ride.session.apply();
		// No second command until the first is answered, but the rider can stop.
		void ride.session.apply();
		expect(cockpit.control).toHaveBeenCalledTimes(1);
		await ride.session.pause();
		expect(ride.session.paused).toBe(true);
		expect(cockpit.pause).toHaveBeenCalledTimes(1);
	});

	it('pauses the whole ride once, and resumes it, reporting failures either way', async () => {
		const idle = rig();
		await idle.session.pause();
		await idle.session.proceed();
		expect(idle.session.paused).toBe(false);

		const ride = await started();
		await ride.session.pause();
		expect(ride.session.paused).toBe(true);
		expect(cockpit.pause).toHaveBeenCalledTimes(1);
		// Pausing twice does nothing.
		await ride.session.pause();
		expect(cockpit.pause).toHaveBeenCalledTimes(1);

		await ride.session.proceed();
		expect(ride.session.paused).toBe(false);
		expect(cockpit.proceed).toHaveBeenCalledTimes(1);
		// Resuming a ride that is not paused does nothing.
		await ride.session.proceed();
		expect(cockpit.proceed).toHaveBeenCalledTimes(1);

		// A failed hold is reported and the ride stays paused.
		cockpit.pause.mockResolvedValueOnce(err('Cannot hold GPS.'));
		await ride.session.pause();
		expect(ride.session.paused).toBe(true);
		expect(ride.session.error).toBe('Cannot hold GPS.');

		// A failed resume is reported and the ride stays paused.
		cockpit.proceed.mockResolvedValueOnce(err('Cannot resume GPS.'));
		await ride.session.proceed();
		expect(ride.session.paused).toBe(true);
		expect(ride.session.error).toBe('Cannot resume GPS.');

		cockpit.proceed.mockRejectedValueOnce(new Error('boom'));
		await ride.session.proceed();
		expect(ride.session.paused).toBe(true);
		expect(ride.session.error).toBe('Cannot resume: Error: boom');
	});

	it('does not pause a stopped ride, and forgets the pause on discard', async () => {
		const ride = await started();
		await ride.session.save();
		expect(ride.session.stopped).toBe(true);
		await ride.session.pause();
		expect(cockpit.pause).not.toHaveBeenCalled();
		expect(ride.session.paused).toBe(false);

		const other = await started();
		await other.session.pause();
		expect(other.session.paused).toBe(true);
		other.session.discard();
		expect(other.session.paused).toBe(false);
	});

	it('finishes into a review once, retains the ride for save or discard, and reports failures', async () => {
		const idle = rig();
		await idle.session.finish();
		expect(idle.session.review).toBeNull();

		const ride = await started();
		await ride.session.finish();
		expect(cockpit.finish).toHaveBeenCalledTimes(1);
		expect(ride.session.review?.name).toBe('Pyramid');
		expect(ride.session.stopped).toBe(true);
		// Finishing twice does nothing.
		await ride.session.finish();
		expect(cockpit.finish).toHaveBeenCalledTimes(1);
		// The frozen ride still saves through the same cockpit.
		await ride.session.save();
		expect(cockpit.save).toHaveBeenCalledTimes(1);

		// A failed freeze is reported and the ride goes on.
		const other = await started();
		cockpit.finish.mockResolvedValueOnce(err('Cannot compute.'));
		await other.session.finish();
		expect(other.session.error).toBe('Cannot compute.');
		expect(other.session.review).toBeNull();
		expect(other.session.stopped).toBe(false);

		cockpit.finish.mockRejectedValueOnce(new Error('boom'));
		await other.session.finish();
		expect(other.session.error).toBe('Cannot finish: Error: boom');

		// Discarding forgets the review.
		const third = await started();
		await third.session.finish();
		expect(third.session.review).not.toBeNull();
		third.session.discard();
		expect(third.session.review).toBeNull();
		expect(third.session.stopped).toBe(false);
	});
});
