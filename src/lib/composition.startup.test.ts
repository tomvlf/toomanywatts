// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { application } from './composition';

/** The queue's starts, observed through the real queue the composition root builds. */
const kicks = vi.hoisted(() => ({ count: 0 }));

vi.mock('./contexts/analysis/application/use-cases/jobs/RunAnalysisQueue', async (load) => {
	const actual =
		await load<typeof import('./contexts/analysis/application/use-cases/jobs/RunAnalysisQueue')>();
	return {
		...actual,
		RunAnalysisQueue: (deps: Parameters<typeof actual.RunAnalysisQueue>[0]) => {
			const queue = actual.RunAnalysisQueue(deps);
			return {
				...queue,
				start: () => {
					kicks.count++;
					return queue.start();
				}
			};
		}
	};
});

it('starts the analysis of existing history after composing, also without idle callbacks', async () => {
	// Node has no requestIdleCallback, like browsers that never shipped it.
	expect('requestIdleCallback' in globalThis).toBe(false);
	await application();
	await vi.waitFor(() => expect(kicks.count).toBeGreaterThan(0));
});
