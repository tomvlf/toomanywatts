// SPDX-License-Identifier: Apache-2.0
import { buildSeasonPlan } from '../../domain/services/season-planner';
import type { GeneratePlanInput, WorkoutReference } from '../../domain/model';

/** Clone-safe planner inputs: the worker uses the built-in sport registry. */
export type SeasonPlanRequest = [
	input: GeneratePlanInput,
	workouts: readonly WorkoutReference[],
	at: number
];

/** Compute one schedule with the caller's UTC clock snapshot and return its Result to the command. */
self.onmessage = ({ data }: MessageEvent<SeasonPlanRequest>) => {
	self.postMessage(buildSeasonPlan(...data));
};
