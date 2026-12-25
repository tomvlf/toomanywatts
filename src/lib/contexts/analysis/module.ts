// SPDX-License-Identifier: Apache-2.0
import { readCoachingAdaptationEvidence } from './application/queries/coaching-adaptation';
import { readCoachingPlanningHistory } from './application/queries/coaching-planning-history';
import { readRecordingForCoaching } from './application/queries/recording-review';
import {
	getClimb,
	getClimbAttempts,
	getClimbOverview,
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
import { getClimbRideProfile } from './application/queries/climb-ride-profile';
import { readSegmentHistory, readSegments } from './application/queries/segments';
import { getNamedClimb, getNamedClimbs } from './application/queries/named-climbs';

export type AnalysisRecordingQueries = Readonly<{
	readRecordingForCoaching: typeof readRecordingForCoaching;
	readCoachingAdaptationEvidence: typeof readCoachingAdaptationEvidence;
	readCoachingPlanningHistory: typeof readCoachingPlanningHistory;
}>;

/** Read-only terrain projections for AI and Coaching; they never mutate plans or rides. */
export type AnalysisTerrainQueries = Readonly<{
	readClimbs: typeof readClimbs;
	getClimbs: typeof getClimbs;
	getClimb: typeof getClimb;
	getClimbRideProfile: typeof getClimbRideProfile;
	getClimbAttempts: typeof getClimbAttempts;
	getClimbOverview: typeof getClimbOverview;
	getRideClimbs: typeof getRideClimbs;
	getClimbAtlas: typeof getClimbAtlas;
	getClimbGround: typeof getClimbGround;
	getClimbHeights: typeof getClimbHeights;
	getClimbTimes: typeof getClimbTimes;
	readSegments: typeof readSegments;
	readSegmentHistory: typeof readSegmentHistory;
	getNamedClimbs: typeof getNamedClimbs;
	getNamedClimb: typeof getNamedClimb;
}>;

type AnalysisRegistrar = Readonly<{
	/** Analysis needs permission to publish projections, not access to the rest of the container. */
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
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
		getClimbAttempts,
		getClimbOverview,
		getRideClimbs,
		getClimbAtlas,
		getClimbGround,
		getClimbHeights,
		getClimbTimes,
		readSegments,
		readSegmentHistory,
		getNamedClimbs,
		getNamedClimb
	});
}
