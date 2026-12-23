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

/** A recorder that does nothing on its own; each call is a spy the test can read or steer. */
function fakeCockpit() {
	return {
		stop: vi.fn(),
		save: vi.fn<() => Promise<Result<string>>>(async () => ok('recording-1')),
		control: vi.fn<Cockpit['control']>(async () => ok(undefined)),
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

type Hooks = { update: (value: LiveReading) => void; end: (message: string) => void };

function rig(begun: () => Promise<Result<Cockpit>> = async () => ok(cockpit)) {
	const hooks: Partial<Hooks> = {};
	const beginActivity = vi.fn<RideCapture['beginActivity']>(
		async (_sport, _mode, _simulate, _thresholds, update, _report, end) => {
			Object.assign(hooks, { update, end });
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
		pressControllerButton: () => ok(null)
	};
	const release = vi.fn();
	const hold = vi.fn(async () => ok({ release }));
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

async function started(overrides: Partial<RideRequest> = {}) {
	cockpit = fakeCockpit();
	const ride = rig();
	await ride.session.start(async () => request(overrides));
	return ride;
}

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
});
