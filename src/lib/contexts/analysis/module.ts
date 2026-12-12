// SPDX-License-Identifier: Apache-2.0
import { readCoachingAdaptationEvidence } from './application/queries/coaching-adaptation';
import { readCoachingPlanningHistory } from './application/queries/coaching-planning-history';
import { readRecordingForCoaching } from './application/queries/recording-review';

export type AnalysisRecordingQueries = Readonly<{
	readRecordingForCoaching: typeof readRecordingForCoaching;
	readCoachingAdaptationEvidence: typeof readCoachingAdaptationEvidence;
	readCoachingPlanningHistory: typeof readCoachingPlanningHistory;
}>;

type AnalysisRegistrar = Readonly<{
	/** Analysis needs permission to publish projections, not access to the rest of the container. */
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
}>;

/** Publish read-only query factories. Composition supplies storage and the Coaching adapter. */
export function register(container: AnalysisRegistrar): void {
	container.bindAnalysisRecordingQueries({
		readRecordingForCoaching,
		readCoachingAdaptationEvidence,
		readCoachingPlanningHistory
	});
}
