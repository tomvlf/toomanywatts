// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Plan } from '../../domain/model';
import { CoachingAutomation } from './CoachingAutomation';

function rig(latest: () => Promise<Result<Plan | null>>) {
	const reports: string[] = [];
	const automation = CoachingAutomation({
		plans: { getLatest: latest },
		report: (message) => reports.push(message)
	});
	return { automation, reports };
}

const plan = { id: 'plan-1' } as Plan;

describe('CoachingAutomation', () => {
	it('runs a step on the newest plan', async () => {
		const { automation, reports } = rig(async () => ok(plan));
		const seen: string[] = [];
		await automation.onLatest('Coaching replan failed', async (planId) => {
			seen.push(planId);
			return ok(undefined);
		});
		expect(seen).toEqual(['plan-1']);
		expect(reports).toEqual([]);
	});

	it('does nothing without a plan', async () => {
		const { automation, reports } = rig(async () => ok(null));
		let ran = false;
		await automation.onLatest('Coaching replan failed', async () => {
			ran = true;
			return ok(undefined);
		});
		expect(ran).toBe(false);
		expect(reports).toEqual([]);
	});

	it('reports a failed step, a failed read and a thrown step with its prefix, never rejecting', async () => {
		const failing = rig(async () => ok(plan));
		await failing.automation.onLatest('Coaching replan failed', async () => err('no volume'));
		await failing.automation.onLatest('Automatic coaching check failed', async () => {
			throw Error('boom');
		});
		expect(failing.reports).toEqual([
			'Coaching replan failed: no volume',
			'Automatic coaching check failed: boom'
		]);
		const unreadable = rig(async () => err('database closed'));
		await unreadable.automation.onLatest('Coaching evidence refresh failed', async () =>
			ok(undefined)
		);
		expect(unreadable.reports).toEqual(['Coaching evidence refresh failed: database closed']);
	});

	it('runs queued writes one at a time, in order, even after a failure', async () => {
		const { automation } = rig(async () => ok(plan));
		const order: string[] = [];
		let release!: () => void;
		const first = automation.serialize(async () => {
			order.push('first started');
			await new Promise<void>((resolve) => (release = resolve));
			order.push('first done');
			throw Error('first failed');
		});
		const second = automation.onLatest('Coaching replan failed', async () => {
			order.push('second');
			return ok(undefined);
		});
		await Promise.resolve();
		expect(order).toEqual(['first started']);
		release();
		await expect(first).rejects.toThrow('first failed');
		await second;
		expect(order).toEqual(['first started', 'first done', 'second']);
	});

	it('keeps legacy steps and goal warning steps on separate modes', async () => {
		const goal = { ...plan, planningMode: 'goal-directed' as const };
		const goalRig = rig(async () => ok(goal));
		const calls: string[] = [];
		await goalRig.automation.onLatest('Legacy failed', async () => {
			calls.push('legacy');
			return ok(undefined);
		});
		await goalRig.automation.onLatestGoal('Warnings failed', async (planId) => {
			calls.push(`goal:${planId}`);
			return ok(undefined);
		});
		expect(calls).toEqual(['goal:plan-1']);
		expect(goalRig.reports).toEqual([]);

		const legacyRig = rig(async () => ok(plan));
		await legacyRig.automation.onLatestGoal('Warnings failed', async () => {
			calls.push('wrong-mode');
			return ok(undefined);
		});
		expect(calls).toEqual(['goal:plan-1']);
	});
});
