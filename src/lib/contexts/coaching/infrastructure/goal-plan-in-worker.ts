// SPDX-License-Identifier: Apache-2.0
import type { GoalPlanInput, GoalPlanResult } from '../domain/services/goal-season-planner';
import type { GoalPlannerRequest, GoalPlannerResponse } from './workers/goal-planner.worker';

/**
 * Run one goal plan computation on demand, off the main thread when the
 * platform provides Workers. The adapter owns the worker until it produces a
 * result or fails; no storage or events cross the worker boundary.
 *
 * Without a Worker (test environments) the pure planner runs synchronously.
 * When the worker itself fails, the same deterministic planner produces the
 * result on the main thread and an audit rule records the fallback. The
 * planner is imported on demand in both paths so the browser UI thread never
 * parses it while the worker handles generation.
 */
export async function goalPlanInWorker(input: GoalPlanInput): Promise<GoalPlanResult> {
	if (typeof Worker === 'undefined') {
		const { generateGoalPlan } = await import('../domain/services/goal-season-planner');
		return generateGoalPlan(input);
	}
	try {
		const worker = new Worker(new URL('./workers/goal-planner.worker.ts', import.meta.url), {
			type: 'module'
		});
		try {
			return await new Promise<GoalPlanResult>((resolve) => {
				const request: GoalPlannerRequest = { id: 'goal-plan', payload: input };
				/** Return the worker's plan unchanged; a worker error falls back with an audit rule. */
				worker.onmessage = ({ data }: MessageEvent<GoalPlannerResponse>) => {
					if (data.id !== request.id) return;
					resolve(
						data.result.ok
							? data.result.value
							: fallback(input, `The planning worker returned an error: ${data.result.error}`)
					);
				};
				worker.onerror = (event) => {
					event.preventDefault();
					resolve(fallback(input, `The planning worker failed: ${event.message || 'unknown error'}`));
				};
				/** An unreadable reply cannot be used to create a plan. */
				worker.onmessageerror = () =>
					resolve(fallback(input, 'The planning worker returned unreadable data.'));
				worker.postMessage(request);
			});
		} finally {
			worker.terminate();
		}
	} catch (error) {
		return fallback(input, `Cannot run the planning worker: ${String(error)}`);
	}
}

/** The deterministic synchronous result, with the fallback recorded as an audit rule. */
async function fallback(input: GoalPlanInput, reason: string): Promise<GoalPlanResult> {
	const { generateGoalPlan } = await import('../domain/services/goal-season-planner');
	const result = generateGoalPlan(input);
	return {
		...result,
		appliedRules: [
			...result.appliedRules,
			{
				id: 'goal-planner-worker-fallback',
				explanation: `${reason} The deterministic synchronous planner produced the same result on the main thread.`
			}
		]
	};
}
