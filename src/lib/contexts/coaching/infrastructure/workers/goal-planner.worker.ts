// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs in the background and makes goal plans.
 */

import { err } from '$lib/shared-kernel/types';
import type { Request, Response } from '$lib/shared-kernel/worker-rpc';
import {
	generateGoalPlan,
	type GoalPlanInput,
	type GoalPlanResult
} from '../../domain/services/goal-season-planner';

/** Clone-safe goal planner request; the worker does no storage writes or events. */
export type GoalPlannerRequest = Request<GoalPlanInput>;
/** The planner's reply, correlated by request ID. */
export type GoalPlannerResponse = Response<GoalPlanResult>;

/** Compute one goal plan from the caller's inputs and return its Result to the command. */
self.onmessage = ({ data }: MessageEvent<GoalPlannerRequest>) => {
	try {
		// The planner reports invalid input as a Result error, never a throw.
		const response: GoalPlannerResponse = {
			id: data.id,
			result: generateGoalPlan(data.payload)
		};
		self.postMessage(response);
	} catch (error) {
		const response: GoalPlannerResponse = {
			id: data.id,
			result: err(`Goal planner failed: ${error instanceof Error ? error.message : String(error)}`)
		};
		self.postMessage(response);
	}
};
