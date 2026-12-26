// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs the coach's own work in the background, one job at a time.
 */

import type { ID, Result } from '$lib/shared-kernel/types';
import type { PlanRepository } from '../../domain/ports';

/** One automation step per planning mode; an omitted mode means no action there. */
export type CoachingModeSteps = Readonly<{
	/** What to do for a plan without an event. */
	legacy?: (planId: ID) => Promise<Result<unknown>>;
	/** What to do for a plan with an event. */
	goal?: (planId: ID) => Promise<Result<unknown>>;
}>;

/** How background coaching writes run: one at a time, and never blocking what triggered them. */
export type CoachingAutomation = Readonly<{
	/** Run `task` after every automatic coaching write queued before it, failed or not. */
	serialize<T>(task: () => Promise<T>): Promise<T>;
	/**
	 * Run the step registered for the newest plan's planning mode. No plan, or no
	 * step for that mode, means nothing to do. A failure is reported as
	 * `<failurePrefix>: <message>` and never rejects, so the saved trigger is not
	 * shown as lost. Full mode dispatch: session 5 replaced the temporary
	 * legacy/goal split with this single per-mode routing.
	 */
	onLatest(failurePrefix: string, steps: CoachingModeSteps): Promise<void>;
}>;

/**
 * Automatic coaching writes share one queue, so an evidence refresh, a guardrail check and a
 * replan never compete for the same plan revision.
 */
export function CoachingAutomation(deps: {
	/** Finds the newest plan. */
	plans: Pick<PlanRepository, 'getLatest'>;
	/** Tells what went wrong. */
	report: (message: string) => void;
}): CoachingAutomation {
	let queue: Promise<unknown> = Promise.resolve();
	/** Runs tasks one after another, so two changes to the plan never cross. */
	const serialize = <T>(task: () => Promise<T>): Promise<T> => {
		const run = queue.then(task, task);
		queue = run.catch(() => undefined);
		return run;
	};
	return {
		serialize,
		onLatest: (failurePrefix, steps) =>
			serialize(async () => {
				try {
					const latest = await deps.plans.getLatest();
					if (!latest.ok) throw Error(latest.error);
					if (!latest.value) return;
					const mode = latest.value.planningMode ?? 'legacy';
					const step = mode === 'goal-directed' ? steps.goal : steps.legacy;
					if (!step) return;
					const result = await step(latest.value.id);
					if (!result.ok) throw Error(result.error);
				} catch (error) {
					deps.report(
						`${failurePrefix}: ${error instanceof Error ? error.message : String(error)}`
					);
				}
			})
	};
}
