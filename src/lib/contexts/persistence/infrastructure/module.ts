// SPDX-License-Identifier: Apache-2.0
/**
 * @file Hands the storage to the rest of the app.
 */

import type { Container } from '$lib/composition';
import { planRepository } from './repositories/plan.idb';
import { typedSwimWriter } from './repositories/typed-swim.idb';
import { recordingRepository } from './repositories/training';
import { rideSessionRepository } from './repositories/ride-session.idb';
import {
	morningReadingRepository,
	recordingCoverageRepository,
	sessionEffortWriter,
	thresholdHistoryRepository,
	wellnessRepository
} from './repositories/athlete-inputs.idb';
import {
	athleteClimbRepository,
	climbRepository,
	climbWishRepository,
	namedClimbAttemptRepository
} from './repositories/terrain.idb';
import { analysisSettled } from './analysis-settled.local';
import { oldHeatmaps } from './repositories/old-heatmaps.idb';
import { heatmapOverviewRepository } from './repositories/heatmap-overview.idb';
import {
	analysisJobRepository,
	recordingAnalysisWriter,
	recordingSamplesReader
} from './repositories/analysis-jobs.idb';

/** Supply composition with the IndexedDB adapters used by coaching, analysis and riding. */
export function register(container: Container): void {
	container.bindPlanRepository(planRepository());
	container.bindRecordingRepository(recordingRepository());
	container.bindRideSessionRepository(rideSessionRepository());
	container.bindAthleteInputRepositories({
		wellness: wellnessRepository(),
		coverage: recordingCoverageRepository(),
		effort: sessionEffortWriter(),
		typedSwims: typedSwimWriter(),
		thresholds: thresholdHistoryRepository(),
		morning: morningReadingRepository()
	});
	container.bindTerrainRepositories({
		climbs: climbRepository(),
		namedAttempts: namedClimbAttemptRepository(),
		athleteClimbs: athleteClimbRepository(),
		climbWishes: climbWishRepository(),
		heatmapOverviews: heatmapOverviewRepository(),
		oldHeatmaps: oldHeatmaps()
	});
	container.bindAnalysisJobRepositories({
		jobs: analysisJobRepository(),
		writer: recordingAnalysisWriter(),
		samples: recordingSamplesReader(),
		settled: analysisSettled()
	});
}
