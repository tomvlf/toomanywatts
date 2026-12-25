// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import type { CapacityVector, GoalAvailableDay, GoalRequirements } from '../domain/goal-model';
import type { GoalWorkoutReference } from '../domain/goal-ports';
import { generateGoalPlan, type GoalPlanInput } from '../domain/services/goal-season-planner';
import type { GoalPlannerRequest, GoalPlannerResponse } from './workers/goal-planner.worker';
import { goalPlanInWorker } from './goal-plan-in-worker';

const goal: GoalRequirements = {
	sport: 'ride'
};

const days: readonly GoalAvailableDay[] = [
	{ weekday: 2, sport: 'ride' },
	{ weekday: 4, sport: 'ride' },
	{ weekday: 6, sport: 'ride' }
];

const demonstrated: CapacityVector = {
	weeklyMinutes: 180,
	longestSessionMinutes: 150,
	intensityMinutes: 20,
	loadByMethod: [{ sport: 'ride', loadMethod: 'powerTSS', weeklyTss: 100 }]
};

const required: CapacityVector = {
	weeklyMinutes: 240,
	longestSessionMinutes: 180,
	intensityMinutes: 45,
	loadByMethod: [{ sport: 'ride', loadMethod: 'powerTSS', weeklyTss: null }]
};

const workouts: readonly GoalWorkoutReference[] = [
	{ id: 'easy-60', sport: 'ride', minutes: 60, intensity: 'easy', estimatedTss: 40 },
	{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80 },
	{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120 },
	{ id: 'tempo-90', sport: 'ride', minutes: 90, intensity: 'hard', estimatedTss: 100 }
];

const input: GoalPlanInput = {
	goal,
	days,
	startDay: '2026-12-21',
	goalDay: '2027-03-15',
	timeZone: 'UTC',
	demonstrated,
	required,
	workouts
};

/**
 * The worker module's global scope, stubbed so the real worker code can load
 * in Node: the module assigns its handler to `self.onmessage` and replies
 * through `self.postMessage`.
 */
const workerScope = {
	onmessage: (_event: MessageEvent<GoalPlannerRequest>) => {},
	postMessage: (_message: GoalPlannerResponse) => {}
};

beforeEach(async () => {
	// The real worker handler reads the global `self` at call time, so it must
	// be stubbed for every test, not just before the module first loads.
	vi.stubGlobal('self', workerScope);
	await import('./workers/goal-planner.worker');
});

afterEach(() => {
	vi.unstubAllGlobals();
});

/** A Worker fake that dispatches postMessage to the real worker module handler. */
class BridgeWorker {
	onmessage: ((event: MessageEvent<GoalPlannerResponse>) => void) | null = null;
	onerror: ((event: ErrorEvent) => void) | null = null;
	onmessageerror: (() => void) | null = null;
	static posted = 0;
	constructor() {
		workerScope.postMessage = (message) => {
			this.onmessage?.({ data: message } as MessageEvent<GoalPlannerResponse>);
		};
	}
	postMessage(request: GoalPlannerRequest) {
		BridgeWorker.posted += 1;
		workerScope.onmessage({ data: request } as MessageEvent<GoalPlannerRequest>);
	}
	terminate() {}
}

describe('goalPlanInWorker', () => {
	it('returns the same result as the synchronous planner through the real worker code', async () => {
		vi.stubGlobal('Worker', BridgeWorker);
		const viaWorker = await goalPlanInWorker(input);
		expect(BridgeWorker.posted).toBeGreaterThan(0);
		expect(viaWorker).toEqual(generateGoalPlan(input));
	});

	it('falls back with an audit rule when the worker fails', async () => {
		class FailingWorker {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;
			onmessageerror: (() => void) | null = null;
			postMessage() {
				this.onerror?.({
					message: 'worker crashed',
					preventDefault() {}
				} as unknown as ErrorEvent);
			}
			terminate() {}
		}
		vi.stubGlobal('Worker', FailingWorker);
		const result = await goalPlanInWorker(input);
		if (!result.ok) throw new Error(result.error);
		const sync = generateGoalPlan(input);
		if (!sync.ok) throw new Error(sync.error);
		expect(result.value.sessions).toEqual(sync.value.sessions);
		expect(result.value.emptySlots).toEqual(sync.value.emptySlots);
		expect(result.value.weeklyTargets).toEqual(sync.value.weeklyTargets);
		expect(result.value.appliedRules).toHaveLength(sync.value.appliedRules.length + 1);
		expect(result.value.appliedRules.at(-1)?.id).toBe('goal-planner-worker-fallback');
		expect(result.value.appliedRules.at(-1)?.explanation).toContain('worker crashed');
	});

	it('falls back with an audit rule when the worker returns an error', async () => {
		class ErrorReplyWorker {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;
			onmessageerror: (() => void) | null = null;
			postMessage(request: GoalPlannerRequest) {
				this.onmessage?.({
					data: { id: request.id, result: err('planner exploded') }
				} as MessageEvent);
			}
			terminate() {}
		}
		vi.stubGlobal('Worker', ErrorReplyWorker);
		const result = await goalPlanInWorker(input);
		if (!result.ok) throw new Error(result.error);
		const sync = generateGoalPlan(input);
		if (!sync.ok) throw new Error(sync.error);
		expect(result.value.sessions).toEqual(sync.value.sessions);
		expect(result.value.appliedRules.at(-1)?.id).toBe('goal-planner-worker-fallback');
		expect(result.value.appliedRules.at(-1)?.explanation).toContain('planner exploded');
	});

	it('falls back with an audit rule when the reply is unreadable', async () => {
		class UnreadableWorker {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;
			onmessageerror: (() => void) | null = null;
			postMessage() {
				this.onmessageerror?.();
			}
			terminate() {}
		}
		vi.stubGlobal('Worker', UnreadableWorker);
		const result = await goalPlanInWorker(input);
		if (!result.ok) throw new Error(result.error);
		const sync = generateGoalPlan(input);
		if (!sync.ok) throw new Error(sync.error);
		expect(result.value.sessions).toEqual(sync.value.sessions);
		expect(result.value.appliedRules.at(-1)?.id).toBe('goal-planner-worker-fallback');
	});

	it('falls back with an audit rule when the worker cannot be constructed', async () => {
		vi.stubGlobal(
			'Worker',
			class {
				constructor() {
					throw new Error('workers blocked');
				}
			}
		);
		const result = await goalPlanInWorker(input);
		if (!result.ok) throw new Error(result.error);
		const sync = generateGoalPlan(input);
		if (!sync.ok) throw new Error(sync.error);
		expect(result.value.sessions).toEqual(sync.value.sessions);
		expect(result.value.appliedRules.at(-1)?.id).toBe('goal-planner-worker-fallback');
		expect(result.value.appliedRules.at(-1)?.explanation).toContain('workers blocked');
	});

	it('runs the synchronous planner without a rule when no Worker exists', async () => {
		vi.stubGlobal('Worker', undefined);
		const result = await goalPlanInWorker(input);
		expect(result).toEqual(generateGoalPlan(input));
		expect(
			result.ok &&
				result.value.appliedRules.some((rule) => rule.id === 'goal-planner-worker-fallback')
		).toBe(false);
	});

	it('ignores replies with a foreign request ID', async () => {
		class ForeignReplyWorker {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;
			onmessageerror: (() => void) | null = null;
			postMessage(request: GoalPlannerRequest) {
				// A stale reply from another request must not resolve this one.
				this.onmessage?.({
					data: { id: 'other-request', result: generateGoalPlan(request.payload) }
				} as MessageEvent);
				queueMicrotask(() => {
					this.onmessage?.({
						data: { id: request.id, result: generateGoalPlan(request.payload) }
					} as MessageEvent);
				});
			}
			terminate() {}
		}
		vi.stubGlobal('Worker', ForeignReplyWorker);
		const result = await goalPlanInWorker(input);
		expect(result).toEqual(generateGoalPlan(input));
	});
});
