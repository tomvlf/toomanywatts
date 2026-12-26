// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes a plan in the background, so the screen does not freeze.
 */

import { err } from '$lib/shared-kernel/types';
import type { buildSeasonPlan } from '../domain/services/season-planner';
import type { SeasonPlanRequest } from './workers/season-planner.worker';

/**
 * Run one plan computation on demand. The adapter owns the worker until it
 * produces a Result or fails; no storage or events cross the worker boundary.
 */
export async function planInWorker(
	...request: SeasonPlanRequest
): Promise<ReturnType<typeof buildSeasonPlan>> {
	try {
		const worker = new Worker(new URL('./workers/season-planner.worker.ts', import.meta.url), {
			type: 'module'
		});
		try {
			return await new Promise<ReturnType<typeof buildSeasonPlan>>((resolve) => {
				/** Return both successful plans and domain validation errors unchanged. */
				worker.onmessage = ({ data }: MessageEvent<ReturnType<typeof buildSeasonPlan>>) =>
					resolve(data);
				/** Surface worker failures through the command rather than falling back to the UI thread. */
				worker.onerror = (event) => {
					event.preventDefault();
					resolve(err(event.message || 'The planning worker failed.'));
				};
				/** An unreadable reply cannot be used to create a plan. */
				worker.onmessageerror = () => resolve(err('The planning worker returned unreadable data.'));
				worker.postMessage(request);
			});
		} finally {
			worker.terminate();
		}
	} catch (error) {
		return err(`Cannot run the planning worker: ${String(error)}`);
	}
}
