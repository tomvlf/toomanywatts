// SPDX-License-Identifier: Apache-2.0
/**
 * @file Builds the app once, the first time a page needs it.
 */

import { composeAnalysis } from './analysis';
import { composeCoaching } from './coaching';
import { registerContexts } from './container';
import { startIntervalsSync } from './integrations';
import { bus, loadOnce } from './shared';
import { composeTerrain } from './terrain';
import { readUsedSports } from './used-sports';
import { composeWorkouts } from './workouts';

/**
 * Build the application from what the contexts registered. The coach listens for saved rides
 * before the analysis does, and for finished analysis after it.
 */
async function compose() {
	const bindings = await registerContexts();
	const coaching = composeCoaching(bindings);
	const terrain = composeTerrain(bindings);
	const analysis = composeAnalysis(bindings, terrain, coaching.recheck);
	coaching.follow();
	startIntervalsSync();
	return {
		...composeWorkouts(bindings),
		...analysis,
		...terrain.operations,
		...coaching.operations,
		/** The sports with a threshold, a planned session or an activity. */
		usedSports: readUsedSports({
			thresholds: bindings.athleteInputs.thresholds,
			plans: bindings.planRepository,
			recordings: bindings.recordingRepository
		}),
		saveSession: bindings.saveSession(bindings.rideSessionRepository, bus)
	};
}
/** Resolve the page-facing operations once per loaded SPA. */
export const application = loadOnce(compose);
