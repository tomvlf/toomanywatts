// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
import { planRepository } from './repositories/plan.idb';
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
	namedClimbAttemptRepository,
	segmentRepository
} from './repositories/terrain.idb';
import { heatmapRepository } from './repositories/heatmap.idb';
import { heatmapLineRepository } from './repositories/heatmap-lines.idb';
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
		thresholds: thresholdHistoryRepository(),
		morning: morningReadingRepository()
	});
	container.bindTerrainRepositories({
		climbs: climbRepository(),
		namedAttempts: namedClimbAttemptRepository(),
		athleteClimbs: athleteClimbRepository(),
		segments: segmentRepository(),
		heatmap: heatmapRepository(),
		heatmapLines: heatmapLineRepository(),
		heatmapOverviews: heatmapOverviewRepository()
	});
	container.bindAnalysisJobRepositories({
		jobs: analysisJobRepository(),
		writer: recordingAnalysisWriter(),
		samples: recordingSamplesReader()
	});
}
