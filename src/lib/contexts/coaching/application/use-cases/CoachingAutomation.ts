// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import type { PlanRepository } from '../../domain/ports';

/** How background coaching writes run: one at a time, and never blocking what triggered them. */
export type CoachingAutomation = Readonly<{
	/** Run `task` after every automatic coaching write queued before it, failed or not. */
	serialize<T>(task: () => Promise<T>): Promise<T>;
	/**
	 * Queue `step` on the newest legacy plan; no plan or another mode means nothing to do.
	 * A failure is reported as `<failurePrefix>: <message>` and never rejects, so the saved
	 * trigger is not shown as lost.
	 */
	onLatest(failurePrefix: string, step: (planId: ID) => Promise<Result<unknown>>): Promise<void>;
	/** Session 4 goal-only path; session 5 replaces this temporary split with full mode dispatch. */
	onLatestGoal(failurePrefix: string, step: (planId: ID) => Promise<Result<unknown>>): Promise<void>;
}>;

/**
 * Automatic coaching writes share one queue, so an evidence refresh, a guardrail check and a
 * replan never compete for the same plan revision.
 */
export function CoachingAutomation(deps: {
	plans: Pick<PlanRepository, 'getLatest'>;
	report: (message: string) => void;
}): CoachingAutomation {
	let queue: Promise<unknown> = Promise.resolve();
	const serialize = <T>(task: () => Promise<T>): Promise<T> => {
		const run = queue.then(task, task);
		queue = run.catch(() => undefined);
		return run;
	};
	const onLatestFor = (
		mode: 'legacy' | 'goal-directed',
		failurePrefix: string,
		step: (planId: ID) => Promise<Result<unknown>>
	) =>
		serialize(async () => {
			try {
				const latest = await deps.plans.getLatest();
				if (!latest.ok) throw Error(latest.error);
				if (!latest.value) return;
				const planMode = latest.value.planningMode ?? 'legacy';
				if (planMode !== mode) return;
				const result = await step(latest.value.id);
				if (!result.ok) throw Error(result.error);
			} catch (error) {
				deps.report(
					`${failurePrefix}: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		});
	return {
		serialize,
		onLatest: (failurePrefix, step) => onLatestFor('legacy', failurePrefix, step),
		onLatestGoal: (failurePrefix, step) => onLatestFor('goal-directed', failurePrefix, step)
	};
}
