// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs in the background and makes plans without an event.
 */

import { buildSeasonPlan } from '../../domain/services/season-planner';
import type { Continuation } from '../../domain/services/season-input';
import type { GeneratePlanInput, WorkoutReference } from '../../domain/model';
import type { SportRegistry } from '$lib/shared-kernel/sports';

/** Clone-safe planner inputs: a registry and continuation are plain data. */
export type SeasonPlanRequest = [
	input: GeneratePlanInput,
	workouts: readonly WorkoutReference[],
	at: number,
	registry?: SportRegistry,
	continuation?: Continuation
];

/** Compute one schedule with the caller's UTC clock snapshot and return its Result to the command. */
self.onmessage = ({ data }: MessageEvent<SeasonPlanRequest>) => {
	self.postMessage(buildSeasonPlan(...data));
};
