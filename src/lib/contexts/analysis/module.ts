// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the app that the analysis exists and what others may ask.
 */

import { readCoachingAdaptationEvidence } from './application/queries/coaching-adaptation';
import { readCoachingPlanningHistory } from './application/queries/coaching-planning-history';
import { readRecordingForCoaching } from './application/queries/recording-review';
import {
	getClimb,
	getClimbAttempts,
	getClimbs,
	getRideClimbs,
	readClimbs
} from './application/queries/climbs';
import {
	getClimbAtlas,
	getClimbGround,
	getClimbHeights,
	getClimbTimes
} from './application/queries/climb-atlas';
import { getActivityRideProfile } from './application/queries/activity-ride-profile';
import {
	getCatalogClimbRideProfile,
	getClimbRideProfile
} from './application/queries/climb-ride-profile';
import { getNamedClimb } from './application/queries/named-climbs';

/** What the coach may ask about activities. */
export type AnalysisRecordingQueries = Readonly<{
	/** The main numbers of one activity. */
	readRecordingForCoaching: typeof readRecordingForCoaching;
	/** The facts to check a plan with. */
	readCoachingAdaptationEvidence: typeof readCoachingAdaptationEvidence;
	/** The recent training to make a plan with. */
	readCoachingPlanningHistory: typeof readCoachingPlanningHistory;
}>;

/** Read-only terrain projections for AI and Coaching; they never mutate plans or rides. */
export type AnalysisTerrainQueries = Readonly<{
	/** All climbs that were found. */
	readClimbs: typeof readClimbs;
	/** The climbs as a list. */
	getClimbs: typeof getClimbs;
	/** One climb. */
	getClimb: typeof getClimb;
	/** A climb as a road for the trainer. */
	getClimbRideProfile: typeof getClimbRideProfile;
	/** Reads a known climb for the indoor trainer, also one never ridden. */
	getCatalogClimbRideProfile: typeof getCatalogClimbRideProfile;
	/** Reads the road of a whole activity for the indoor trainer. */
	getActivityRideProfile: typeof getActivityRideProfile;
	/** The rides over one climb. */
	getClimbAttempts: typeof getClimbAttempts;
	/** The climbs in one ride. */
	getRideClimbs: typeof getRideClimbs;
	/** All climbs for the climbs page. */
	getClimbAtlas: typeof getClimbAtlas;
	/** The land under the climbs. */
	getClimbGround: typeof getClimbGround;
	/** The heights along a climb. */
	getClimbHeights: typeof getClimbHeights;
	/** The times on one climb. */
	getClimbTimes: typeof getClimbTimes;
	/** One known climb. */
	getNamedClimb: typeof getNamedClimb;
}>;

/** The places where the app connects these questions. */
type AnalysisRegistrar = Readonly<{
	/** Analysis needs permission to publish projections, not access to the rest of the container. */
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
	/** Publish what others may ask about climbs. */
	bindAnalysisTerrainQueries(queries: AnalysisTerrainQueries): void;
}>;

/** Publish read-only query factories. Composition supplies storage and the Coaching adapter. */
export function register(container: AnalysisRegistrar): void {
	container.bindAnalysisRecordingQueries({
		readRecordingForCoaching,
		readCoachingAdaptationEvidence,
		readCoachingPlanningHistory
	});
	container.bindAnalysisTerrainQueries({
		readClimbs,
		getClimbs,
		getClimb,
		getClimbRideProfile,
		getCatalogClimbRideProfile,
		getActivityRideProfile,
		getClimbAttempts,
		getRideClimbs,
		getClimbAtlas,
		getClimbGround,
		getClimbHeights,
		getClimbTimes,
		getNamedClimb
	});
}
