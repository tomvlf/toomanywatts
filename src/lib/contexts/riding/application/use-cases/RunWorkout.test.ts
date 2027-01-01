// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { WorkoutProfileDto } from '../../../workouts/application/queries/workout-profile';
import {
	RunWorkout,
	planFromProfile,
	type TrainerCommand,
	type WorkoutSnapshot
} from './RunWorkout';
import type { WorkoutPlan } from '../../domain/workout-run';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const target = (percent: number) => ({ watts: null, percent, pace: null, hr: null });

function rig(
	plan: WorkoutPlan,
	reply: (command: TrainerCommand) => Result<void> | Promise<Result<void>> = () => ok(undefined),
	driven = true
) {
	let now = 0;
	const sent: TrainerCommand[] = [];
	const snapshots: WorkoutSnapshot[] = [];
	const started = RunWorkout(
		plan,
		{ now: () => now },
		async (command) => {
			sent.push(command);
			return reply(command);
		},
		(snapshot) => snapshots.push(snapshot),
		driven
	);
	if (!started.ok) throw new Error(started.error);
	const controller = started.value;
	/** Advance the clock by whole seconds, one recorder tick each, letting commands settle. */
	const ride = async (seconds: number, cadence: number | null = 90) => {
		for (let second = 0; second < seconds; second++) {
			now += 1000;
			controller.tick(cadence);
			await flush();
		}
	};
	return { controller, sent, snapshots, ride, last: () => snapshots.at(-1)! };
}

const twoSteps: WorkoutPlan = {
	workoutId: 'w',
	ftp: 200,
	steps: [
		{ seconds: 10, phase: 'warmup', from: target(50), to: target(50), cadence: null },
		{ seconds: 20, phase: 'main', from: target(100), to: target(100), cadence: 95 }
	]
};

describe('planFromProfile', () => {
	it('maps profile segments to steps with durations, targets and cadence', () => {
		const profile = {
			id: 'library:x',
			segments: [
				{
					start: 0,
					end: 300,
					phase: 'warmup',
					from: { ...target(40), cadence: null },
					to: { ...target(70), cadence: null },
					fromValue: 40,
					toValue: 70,
					zone: 1
				},
				{
					start: 300,
					end: 360,
					phase: 'main',
					cadence: 100,
					from: { watts: 250, percent: null, pace: null, hr: null },
					to: { watts: 250, percent: null, pace: null, hr: null },
					fromValue: 250,
					toValue: 250,
					zone: 5
				}
			]
		} as unknown as WorkoutProfileDto;
		expect(planFromProfile(profile, 220)).toEqual({
			workoutId: 'library:x',
			ftp: 220,
			steps: [
				{ seconds: 300, phase: 'warmup', from: target(40), to: target(70), cadence: null },
				{
					seconds: 60,
					phase: 'main',
					from: { watts: 250, percent: null, pace: null, hr: null },
					to: { watts: 250, percent: null, pace: null, hr: null },
					cadence: 100
				}
			]
		});
	});
});

describe('RunWorkout', () => {
	it('refuses an invalid plan', () => {
		expect(
			RunWorkout(
				{ ...twoSteps, steps: [] },
				{ now: () => 0 },
				async () => ok(undefined),
				() => {}
			).ok
		).toBe(false);
	});

	it('sends the first target at once and the next one at the step change', async () => {
		const { sent, ride, last } = rig(twoSteps);
		await flush();
		expect(sent).toEqual([{ mode: 'erg', value: 100 }]);
		await ride(9);
		expect(sent).toHaveLength(1);
		await ride(1);
		expect(sent).toEqual([
			{ mode: 'erg', value: 100 },
			{ mode: 'erg', value: 200 }
		]);
		expect(last().view).toMatchObject({ index: 1, remaining: 20, cadence: 95 });
		expect(last().trainer).toEqual({ sent: { mode: 'erg', value: 200 }, error: null });
	});

	it('reports a refused command, keeps the last accepted one and retries after three seconds', async () => {
		let refuse = true;
		const { sent, ride, last } = rig(twoSteps, () => (refuse ? err('No trainer') : ok(undefined)));
		await flush();
		expect(last().trainer).toEqual({ sent: null, error: 'No trainer' });
		await ride(2);
		expect(sent).toHaveLength(1);
		refuse = false;
		await ride(1);
		expect(sent).toHaveLength(2);
		expect(last().trainer).toEqual({ sent: { mode: 'erg', value: 100 }, error: null });
	});

	it('reports a thrown send as a failure', async () => {
		const { controller, last } = rig(twoSteps, () => {
			throw new Error('gatt');
		});
		await flush();
		expect(last().trainer.error).toContain('gatt');
		controller.stop();
	});

	it('applies an intensity change to the trainer straight away', async () => {
		const { controller, sent } = rig(twoSteps);
		await flush();
		expect(controller.bias(10)).toEqual({ ok: true, value: undefined });
		await flush();
		expect(sent.at(-1)).toEqual({ mode: 'erg', value: 110 });
		expect(controller.bias(20).ok).toBe(false);
		// One percent is under the ramp threshold, but a tap is sent anyway.
		controller.bias(-1);
		await flush();
		expect(sent.at(-1)).toEqual({ mode: 'erg', value: 109 });
	});

	it('bails out to a light resistance when cadence stops, and returns to ERG', async () => {
		const { sent, ride, last } = rig(twoSteps);
		await ride(3, 20);
		expect(last().bailout.active).toBe(true);
		expect(sent.at(-1)).toEqual({ mode: 'resistance', value: 10 });
		await ride(2, 80);
		expect(last().bailout.active).toBe(false);
		expect(sent.at(-1)).toEqual({ mode: 'erg', value: 100 });
	});

	it('sends nothing to a machine the app cannot set, and never takes slow strokes for stopping', async () => {
		const { controller, sent, ride, last } = rig(twoSteps, undefined, false);
		await ride(5, 24);
		expect(controller.bias(10).ok).toBe(true);
		await ride(10, null);
		expect(sent).toEqual([]);
		expect(last().bailout.active).toBe(false);
		// The workout itself goes on to the next step, with the new intensity.
		expect(last().view).toMatchObject({ index: 1, bias: 110, erg: true });
		const off = await controller.erg(false);
		expect(off.ok).toBe(false);
		expect(sent).toEqual([]);
	});

	it('hands the trainer to the rider at 20% resistance when ERG goes off', async () => {
		const { controller, sent, ride, last } = rig(twoSteps);
		await flush();
		expect(controller.erg(false).ok).toBe(true);
		await flush();
		expect(sent.at(-1)).toEqual({ mode: 'resistance', value: 20 });
		await ride(12, 20);
		expect(sent).toHaveLength(2);
		expect(last().bailout.active).toBe(false);
		expect(controller.erg(true).ok).toBe(true);
		await flush();
		expect(sent.at(-1)).toEqual({ mode: 'erg', value: 200 });
	});

	it('retries a refused ERG-off hand-off until a resistance command is accepted', async () => {
		let refuse = true;
		const { controller, sent, ride } = rig(twoSteps, (command) =>
			refuse && command.mode === 'resistance' ? err('Not permitted') : ok(undefined)
		);
		await flush();
		expect(controller.erg(false).ok).toBe(true);
		await flush();
		// The first hand-off is refused; later ticks retry it instead of leaving ERG watts held.
		await ride(4);
		expect(sent.filter((command) => command.mode === 'resistance').length).toBeGreaterThan(1);
		refuse = false;
		await ride(4);
		// Once a resistance command is accepted, the pending intent clears and retries stop.
		const count = sent.filter((command) => command.mode === 'resistance').length;
		await ride(4);
		expect(sent.filter((command) => command.mode === 'resistance')).toHaveLength(count);
	});

	it('queues the hand-off behind a command the trainer is still answering', async () => {
		// Like the trainer's command channel, every reply waits for the one before it.
		let answer!: () => void;
		const first = new Promise<Result<void>>((resolve) => (answer = () => resolve(ok(undefined))));
		const { controller, sent, ride, last } = rig(twoSteps, (command) =>
			command.mode === 'erg' ? first : first.then(() => ok(undefined))
		);
		await flush();
		expect(controller.erg(false).ok).toBe(true);
		// Sent at once: a target the rider sets next must reach the trainer after this one.
		expect(sent).toEqual([
			{ mode: 'erg', value: 100 },
			{ mode: 'resistance', value: 20 }
		]);
		answer();
		await ride(5);
		expect(sent).toHaveLength(2);
		expect(last().trainer).toEqual({ sent: { mode: 'resistance', value: 20 }, error: null });
	});

	it('refuses ERG without watts and runs on percent targets', async () => {
		const { controller, sent, last } = rig({ ...twoSteps, ftp: null });
		await flush();
		expect(sent).toEqual([]);
		expect(controller.erg(true).ok).toBe(false);
		expect(last().view.target).toMatchObject({ watts: null, percent: 50 });
	});

	it('holds steps while paused and logs skipped, extended and back actions', async () => {
		const { controller, ride, last } = rig(twoSteps);
		controller.pause(true);
		await ride(5);
		expect(last().view.elapsed).toBe(0);
		controller.pause(false);
		await ride(4);
		expect(controller.skip().ok).toBe(true);
		expect(controller.extend().ok).toBe(true);
		expect(last().view).toMatchObject({ index: 1, stepSeconds: 80 });
		expect(controller.back().ok).toBe(true);
		expect(last().view.index).toBe(0);
		expect(controller.snapshot().log).toEqual([]);
	});

	it('stops notifying and sending after stop', async () => {
		const { controller, sent, snapshots, ride } = rig(twoSteps);
		await flush();
		controller.stop();
		const count = snapshots.length;
		await ride(15);
		expect(snapshots).toHaveLength(count);
		expect(sent).toHaveLength(1);
	});
});

describe('ride record', () => {
	it('gives the current target and records laps with the targets collected', async () => {
		const { controller, ride } = rig(twoSteps);
		expect(controller.targetWatts()).toBe(100);
		expect(controller.stepIndex()).toBe(0);
		await ride(12);
		expect(controller.targetWatts()).toBe(200);
		expect(controller.stepIndex()).toBe(1);
		const record = controller.record([100, 200], [0, 1]);
		expect(record).toMatchObject({
			workoutId: 'w',
			ftp: 200,
			targetWatts: [100, 200],
			steps: [0, 1]
		});
		expect(record.laps.map((lap) => lap.status)).toEqual(['completed', 'unfinished']);
		await ride(20);
		expect(controller.targetWatts()).toBeNull();
		expect(controller.stepIndex()).toBeNull();
	});
});
