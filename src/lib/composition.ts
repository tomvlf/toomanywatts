// SPDX-License-Identifier: Apache-2.0
import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import { onUpgradeBlocked } from './contexts/persistence/infrastructure/db';
import { rideSessionReader } from './contexts/persistence/infrastructure/repositories/ride-session.idb';
import { readWorkoutSessions } from './contexts/riding/application/queries/session-workout';
import type {
	MorningReadingRepository,
	RecordingCoverageRepository,
	RecordingRepository,
	SessionEffortWriter,
	ThresholdHistoryRepository,
	WellnessRepository,
	AthleteClimbRepository,
	ClimbRepository,
	NamedClimbAttemptRepository,
	SegmentRepository,
	HeatmapOverviewRepository,
	AnalysisJobRepository,
	RecordingAnalysisWriter,
	RecordingSamplesReader
} from './contexts/analysis/domain/ports';
import { AnalyzeRecording } from './contexts/analysis/application/use-cases/performance/AnalyzeRecording';
import { RunAnalysisQueue } from './contexts/analysis/application/use-cases/jobs/RunAnalysisQueue';
import {
	RecalculateAnalysis,
	type RecalculationChoice
} from './contexts/analysis/application/use-cases/jobs/RecalculateAnalysis';
import { performanceInWorker } from './contexts/analysis/infrastructure/performance-in-worker';
import {
	RecordWellnessCheckIn,
	type WellnessAnswers
} from './contexts/analysis/application/use-cases/monitoring/RecordWellnessCheckIn';
import {
	RecordMorningReadings,
	type MorningReadingInput
} from './contexts/analysis/application/use-cases/monitoring/RecordMorningReadings';
import { DeclareRecordingCoverage } from './contexts/analysis/application/use-cases/monitoring/DeclareRecordingCoverage';
import {
	RecordThresholdEntry,
	type ThresholdEntryInput
} from './contexts/analysis/application/use-cases/thresholds/RecordThresholdEntry';
import {
	RecordPastWeights,
	type PastWeight
} from './contexts/analysis/application/use-cases/thresholds/RecordPastWeights';
import { EditThreshold } from './contexts/analysis/application/use-cases/thresholds/EditThreshold';
import {
	EstimateFtpHistory,
	RaiseFtpFromRecording
} from './contexts/analysis/application/use-cases/thresholds/EstimateFtp';
import {
	RecordEstimatedPace,
	type EstimatedPaceInput
} from './contexts/analysis/application/use-cases/thresholds/RecordEstimatedPace';
import {
	RecordEstimatedHr,
	type EstimatedHrInput
} from './contexts/analysis/application/use-cases/thresholds/RecordEstimatedHr';
import {
	readBodyWeight,
	readHrEstimates,
	readPaceEstimates,
	readThresholdHistory,
	readThresholdsInEffect,
	readWeightHistory
} from './contexts/analysis/application/queries/thresholds';
import { readTimeMachine } from './contexts/analysis/application/queries/time-machine';
import { readCurrentZones } from './contexts/analysis/application/queries/zones';
import { readAerobicSignals } from './contexts/analysis/application/queries/aerobic-signals';
import {
	readMorningReadings,
	readNewestMorningDay
} from './contexts/analysis/application/queries/morning';
import {
	previewThresholdEntry,
	readThresholdOverview
} from './contexts/analysis/application/queries/threshold-overview';
import { RateSessionEffort } from './contexts/analysis/application/use-cases/monitoring/RateSessionEffort';
import type { AnalysisRecordingQueries, AnalysisTerrainQueries } from './contexts/analysis/module';
import type { DevicesApp } from './contexts/devices/module';
import type { GetCoachOverview } from './contexts/coaching/application/use-cases/GetCoachOverview';
import type { ReviewSession } from './contexts/coaching/application/use-cases/ReviewSession';
import { AdaptAfterMissedSessions } from './contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
import { AdaptGoalPlan } from './contexts/coaching/application/use-cases/AdaptGoalPlan';
import type { GeneratePlan } from './contexts/coaching/application/use-cases/GeneratePlan';
import {
	RevisePlan,
	type RevisePlanInput
} from './contexts/coaching/application/use-cases/RevisePlan';
import { ChangePlanByHand } from './contexts/coaching/application/use-cases/ChangePlanByHand';
import type { HandChange } from './contexts/coaching/application/use-cases/ChangePlanByHand';
import type { PreviewPlan } from './contexts/coaching/application/use-cases/PreviewPlan';
import type { RefreshPlanEvidence } from './contexts/coaching/application/use-cases/RefreshPlanEvidence';
import type { ReplanFutureWeeks } from './contexts/coaching/application/use-cases/ReplanFutureWeeks';
import type { ResetCoachingPlan } from './contexts/coaching/application/use-cases/ResetCoachingPlan';
import type { EvaluateGoalWarnings } from './contexts/coaching/application/use-cases/EvaluateGoalWarnings';
import type { GeneratePlanInput, PlanningEvidence } from './contexts/coaching/application/dto';
import { planInWorker } from './contexts/coaching/infrastructure/plan-in-worker';
import { goalPlanInWorker } from './contexts/coaching/infrastructure/goal-plan-in-worker';
import type { PlanRepository } from './contexts/coaching/domain/ports';
import type { RideSessionRepository } from './contexts/riding/domain/ports';
import type { SaveSession } from './contexts/riding/application/use-cases/SaveSession';
import { ListWorkouts } from './contexts/workouts/application/use-cases/ListWorkouts';
import { GetWorkout } from './contexts/workouts/application/use-cases/GetWorkout';
import { ListCatalog } from './contexts/workouts/application/use-cases/ListCatalog';
import { SaveWorkout } from './contexts/workouts/application/use-cases/SaveWorkout';
import type { WorkoutLibrary, WorkoutRepository } from './contexts/workouts/domain/ports';
import { EventBus } from './shared-kernel/events';
import { CheckLocation } from './contexts/outdoor/application/use-cases/CheckLocation';
import { locationGateway } from './contexts/devices/infrastructure/gateways/location';
import { providerGateway } from './contexts/ai-chat/infrastructure/gateways/provider';
import { localAiKeyStore } from './contexts/ai-chat/infrastructure/repositories/ai-key.local';
import type { AdvisorApp, AiChatApp } from './contexts/ai-chat/module';
import type {
	AskOptions,
	CreatePlanCommand,
	RevisePlanCommand
} from './contexts/ai-chat/domain/model';
import { analysisRecordingReader } from './contexts/coaching/infrastructure/acl/analysis-recording-reader';
import { analysisAdaptationEvidenceReader } from './contexts/coaching/infrastructure/acl/analysis-adaptation-evidence-reader';
import { analysisPlanningHistoryReader } from './contexts/coaching/infrastructure/acl/analysis-planning-history-reader';
import { analysisGoalHistoryReader } from './contexts/coaching/infrastructure/acl/analysis-goal-history-reader';
import { readGoalHistory } from './contexts/analysis/application/queries/goal-history';
import { goalWorkoutCatalogReader } from './contexts/coaching/infrastructure/acl/goal-workout-catalog-reader';
import { workoutTitleReader } from './contexts/coaching/infrastructure/acl/workout-title-reader';
import { composeGoalCoaching } from './composition/goal-coaching';
import type { GoalPlanFormInput } from './contexts/coaching/application/dto';
import { createPlanFromAi } from './composition/ai-plan-command';
import { withPlanningEvidence } from './contexts/coaching/application/queries/planning-history';
import { readGoalWarnings as readGoalWarningAudit } from './contexts/coaching/application/queries/goal-warnings';
import { workoutsCatalogReader } from './contexts/coaching/infrastructure/acl/workout-catalog-reader';
import { readWorkoutCatalog } from './contexts/workouts/application/queries/workout-catalog';
import { readLibrary } from './contexts/workouts/application/queries/library';
import {
	readActivity,
	readCombinedForm,
	readCombinedProgress,
	readProgress
} from './contexts/analysis/application/queries/progress';
import {
	localDay,
	readActivityCalendar
} from './contexts/analysis/application/queries/activity-calendar';
import { GetPlanCalendar } from './contexts/coaching/application/queries/plan-calendar';
import { ReadCoachRoad } from './contexts/coaching/application/queries/read-coach-road';
import { SuggestAvailability } from './contexts/coaching/application/queries/suggest-availability';
import { analysisActivityReader } from './contexts/coaching/infrastructure/acl/analysis-activity-reader';
import { MoveDays } from './contexts/coaching/application/queries/move-days';
import { QuickWorkouts } from './contexts/coaching/application/queries/quick-workouts';
import type { ElsewhereItem } from './contexts/coaching/application/queries/calendar-month';
import {
	readActivityDetail,
	readEarlierRides
} from './contexts/analysis/application/queries/activity-detail';
import { openActivityStreams } from './contexts/analysis/application/queries/activity-streams';
import { activityStreamsInWorker } from './contexts/analysis/infrastructure/activity-in-worker';
import { exportClimbsCsv } from './contexts/analysis/application/queries/export-climbs-csv';
import { AnalyzeTrackTerrain } from './contexts/analysis/application/use-cases/terrain/AnalyzeTrackTerrain';
import {
	BuildHeatmapOverview,
	GetHeatmapOverview
} from './contexts/analysis/application/use-cases/terrain/GetHeatmapOverview';
import { openHeatmapGrowInWorker } from './contexts/analysis/infrastructure/heatmap-grow-in-worker';
import {
	heatmapsPrepared,
	RefreshHeatmaps
} from './contexts/analysis/application/use-cases/terrain/RefreshHeatmaps';
import { CoachingAutomation } from './contexts/coaching/application/use-cases/CoachingAutomation';
import { MatchActivitiesToPlan } from './contexts/coaching/application/use-cases/MatchActivitiesToPlan';
import { UnlinkSessionMatch } from './contexts/coaching/application/use-cases/UnlinkSessionMatch';
import { InferMissedSessions } from './contexts/coaching/application/use-cases/InferMissedSessions';
import { ScheduleHeatmapRefresh } from './contexts/analysis/application/use-cases/terrain/ScheduleHeatmapRefresh';
import { terrainInWorker } from './contexts/analysis/infrastructure/terrain-in-worker';
import { buildHeatmapOverviewInWorker } from './contexts/analysis/infrastructure/heatmap-in-worker';
import { httpNamedClimbCatalog } from './contexts/analysis/infrastructure/gateways/named-climb-catalog.http';
import { namedClimbsInWorker } from './contexts/analysis/infrastructure/named-climbs-in-worker';
import { MatchNamedClimbs } from './contexts/analysis/application/use-cases/terrain/MatchNamedClimbs';
import {
	NameClimb,
	RemoveClimbName
} from './contexts/analysis/application/use-cases/terrain/NameClimb';
import { withAthleteClimbs } from './contexts/analysis/infrastructure/gateways/athlete-named-catalog';
import { GetTrack } from './contexts/outdoor/application/use-cases/GetTrack';
import { readTrackTotals } from './contexts/outdoor/application/queries/track-totals';
import { defaultSport } from './shared-kernel/sports';
import {
	trackCensusReader,
	trackLinesReader,
	trackRepository
} from './contexts/outdoor/infrastructure/repositories/tracks.idb';
import { routeRepository } from './contexts/outdoor/infrastructure/repositories/routes.idb';
import { routeImporter } from './contexts/outdoor/infrastructure/acl/gpx';
import { stravaImporter } from './contexts/outdoor/infrastructure/acl/strava';
import { encodeTrack } from './contexts/outdoor/infrastructure/acl/polyline';
import { importedActivityStore } from './contexts/persistence/infrastructure/repositories/imported-activity.idb';
import { trackStartReader } from './contexts/persistence/infrastructure/repositories/track-starts.idb';
import { trackProcessor } from './contexts/outdoor/infrastructure/gateways/track-processor';
import type { OutdoorApp } from './contexts/outdoor/module';
import type { IntegrationsApp } from './contexts/integrations/module';
import { err, ok, type ID, type Result } from './shared-kernel/types';
/** Navigation hand-off between cockpit, activity, progress and heatmap, not a saved preference. */
export const selectedSport = { id: defaultSport };
/** One-shot route check; binding the gateway does not request location permission. */
export const locate = CheckLocation(locationGateway);
import type { ClockPort } from './shared-kernel/types';
/** Registration surface for context modules. Pages consume bound operations, not this container. */
export interface Container {
	store: ReturnType<typeof workoutStore>;
	/** Workouts decorates the generic store with its own seeding and append rules. */
	bindWorkouts(repo: WorkoutRepository): void;
	/** The generated, lazily fetched calibrated workout library. */
	bindWorkoutLibrary(library: WorkoutLibrary): void;
	/** Provide the durable plan and audit history used by Coaching. */
	bindPlanRepository(repo: PlanRepository): void;
	/** Supply the use case that combines the persisted plan with today's decision. */
	bindCoachOverview(factory: typeof GetCoachOverview): void;
	/** Supply the explicitly confirmed plan adaptation command. */
	bindAdaptAfterMissedSessions(factory: typeof AdaptAfterMissedSessions): void;
	/** Supply the create-only plan command without starting a worker at startup. */
	bindGeneratePlan(factory: typeof GeneratePlan): void;
	bindResetCoachingPlan(factory: typeof ResetCoachingPlan): void;
	bindPreviewPlan(factory: typeof PreviewPlan): void;
	/** Supply the command that rereads planning history into the saved plan. */
	bindRefreshPlanEvidence(factory: typeof RefreshPlanEvidence): void;
	/** Supply the command that recalculates the saved plan's weeks after today. */
	bindReplanFutureWeeks(factory: typeof ReplanFutureWeeks): void;
	/** Supply warning-only evaluation; it never writes a plan revision. */
	bindEvaluateGoalWarnings(factory: typeof EvaluateGoalWarnings): void;
	/** Expose completed recordings to Analysis without coupling it to a database implementation. */
	bindRecordingRepository(repo: RecordingRepository): void;
	/** Supply athlete-reported wellness, coverage and session effort storage. */
	bindAthleteInputRepositories(repos: AthleteInputRepositories): void;
	/** Supply the terrain rows Analysis detects from saved tracks. */
	bindTerrainRepositories(repos: TerrainRepositories): void;
	/** Supply the background analysis queue and its atomic result writer. */
	bindAnalysisJobRepositories(repos: AnalysisJobRepositories): void;
	/** Define the review and adaptation projections that may cross into Coaching. */
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
	/** Publish the read-only terrain projections for AI and Coaching. */
	bindAnalysisTerrainQueries(queries: AnalysisTerrainQueries): void;
	/** Supply storage for session identities, distinct from the recording reader. */
	bindRideSessionRepository(repo: RideSessionRepository): void;
	/** Register the producer of SessionSaved without subscribing to it. */
	bindSaveSession(factory: typeof SaveSession): void;
	/** Register the post-save consumer; composition attaches it once per application. */
	bindReviewSession(factory: typeof ReviewSession): void;
	bus: EventBus;
	clock: ClockPort;
}
/**
 * The stores behind the athlete's own inputs: wellness, recording coverage, session RPE and
 * dated thresholds.
 */
export type AthleteInputRepositories = Readonly<{
	wellness: WellnessRepository;
	coverage: RecordingCoverageRepository;
	effort: SessionEffortWriter;
	/** Dated threshold calibrations entered on Athlete. */
	thresholds: ThresholdHistoryRepository;
	/** Overnight readings per local day from a connected service. */
	morning: MorningReadingRepository;
}>;
/** Background analysis storage behind Analysis ports, supplied by Persistence. */
export type AnalysisJobRepositories = Readonly<{
	jobs: AnalysisJobRepository;
	writer: RecordingAnalysisWriter;
	/** Samples live apart from recording rows; only analysis reads them. */
	samples: RecordingSamplesReader;
}>;
/** Terrain storage behind Analysis ports, supplied by Persistence. */
export type TerrainRepositories = Readonly<{
	climbs: ClimbRepository;
	namedAttempts: NamedClimbAttemptRepository;
	/** Climbs the athlete named on this device; the named job matches them like the catalog. */
	athleteClimbs: AthleteClimbRepository;
	segments: SegmentRepository;
	heatmapOverviews: HeatmapOverviewRepository;
	/** What earlier versions stored for the heatmap; there is nothing left to do but empty it. */
	oldHeatmaps: Pick<HeatmapOverviewRepository, 'clear'>;
}>;
/** Shared across lazy entry points so cockpit events reach the already registered review listener. */
export const bus = new EventBus();
/** Start the heatmap page's drawing worker; needs no data, so the page opens it first of all. */
export const openHeatmapGrow = openHeatmapGrowInWorker;
/** A background step after a committed change failed; the shell shows it apart from offline support. */
const backgroundFailure = (message: string) => bus.emit('BackgroundTaskFailed', { message });
/** The wall clock every context is given here; it reads `Date.now` on each call, not at import. */
const clock: ClockPort = { now: () => Date.now() };
/** Saved tracks, for Analysis, Integrations and Outdoor; it opens the database only when read. */
const tracks = trackRepository(recordStore('outdoor.tracks'));
/**
 * Run once the page is idle, at the latest after `timeout` ms. Where idle callbacks do not
 * exist, run on the next turn of the event loop instead of never.
 */
function whenIdle(run: () => void, timeout: number) {
	if ('requestIdleCallback' in globalThis) requestIdleCallback(() => run(), { timeout });
	else setTimeout(run, 0);
}
// Another tab on an older build holds the database open: the storage update waits for it.
onUpgradeBlocked(() =>
	backgroundFailure('Updating storage waits for other Too Many Watts tabs. Close them to continue.')
);
/**
 * Discover context entry points, then connect their repositories and use cases. Registration
 * order is not a dependency order: only assemble cross-context flows after every module ran.
 */
async function compose() {
	const modules = import.meta.glob<{ register(c: Container): void }>('./contexts/*/module.ts');
	// Optional only during registration. A missing provider must fail startup, not look like no data.
	const bindings: {
		repo?: WorkoutRepository;
		workoutLibrary?: WorkoutLibrary;
		planRepository?: PlanRepository;
		coachOverview?: typeof GetCoachOverview;
		adaptAfterMissedSessions?: typeof AdaptAfterMissedSessions;
		generatePlan?: typeof GeneratePlan;
		resetCoachingPlan?: typeof ResetCoachingPlan;
		previewPlan?: typeof PreviewPlan;
		refreshPlanEvidence?: typeof RefreshPlanEvidence;
		replanFutureWeeks?: typeof ReplanFutureWeeks;
		evaluateGoalWarnings?: typeof EvaluateGoalWarnings;
		recordingRepository?: RecordingRepository;
		athleteInputs?: AthleteInputRepositories;
		terrain?: TerrainRepositories;
		analysisJobs?: AnalysisJobRepositories;
		analysisRecordingQueries?: AnalysisRecordingQueries;
		analysisTerrainQueries?: AnalysisTerrainQueries;
		rideSessionRepository?: RideSessionRepository;
		saveSession?: typeof SaveSession;
		reviewSession?: typeof ReviewSession;
	} = {};
	const container: Container = {
		bus,
		clock,
		store: workoutStore(),
		/** Share the seeded library between list, detail and editor operations. */
		bindWorkouts(repo) {
			bindings.repo = repo;
		},
		/** One memoized library instance so the index downloads at most once per session. */
		bindWorkoutLibrary(library) {
			bindings.workoutLibrary = library;
		},
		/** Keep the overview and post-session reviews on the same plan history. */
		bindPlanRepository(repo) {
			bindings.planRepository = repo;
		},
		/** Defer today's decision until the plan reader and application clock are available. */
		bindCoachOverview(factory) {
			bindings.coachOverview = factory;
		},
		/** Defer adaptation until the plan, read-only evidence and workout catalog are available. */
		bindAdaptAfterMissedSessions(factory) {
			bindings.adaptAfterMissedSessions = factory;
		},
		/** Bind generation after the catalog and atomic plan repository have registered. */
		bindGeneratePlan(factory) {
			bindings.generatePlan = factory;
		},
		bindResetCoachingPlan(factory) {
			bindings.resetCoachingPlan = factory;
		},
		/** Bind the read-only plan preview beside generation, on the same catalog and clock. */
		bindPreviewPlan(factory) {
			bindings.previewPlan = factory;
		},
		/** Bind the evidence refresh after the planning-history query has registered. */
		bindRefreshPlanEvidence(factory) {
			bindings.refreshPlanEvidence = factory;
		},
		/** Bind replanning after the planning history and workout catalog have registered. */
		bindReplanFutureWeeks(factory) {
			bindings.replanFutureWeeks = factory;
		},
		/** Bind warning evaluation beside legacy adaptation, on the same plan history. */
		bindEvaluateGoalWarnings(factory) {
			bindings.evaluateGoalWarnings = factory;
		},
		/** Supply the stored measurements behind progress and coaching evidence. */
		bindRecordingRepository(repo) {
			bindings.recordingRepository = repo;
		},
		/** Keep athlete-reported inputs in Analysis storage, separate from recordings. */
		bindAthleteInputRepositories(repos) {
			bindings.athleteInputs = repos;
		},
		/** Keep detected climb and segment rows behind Analysis ports. */
		bindTerrainRepositories(repos) {
			bindings.terrain = repos;
		},
		/** Keep background analysis jobs and results behind Analysis ports. */
		bindAnalysisJobRepositories(repos) {
			bindings.analysisJobs = repos;
		},
		/** Let Analysis define what Coaching can read rather than handing it raw recordings. */
		bindAnalysisRecordingQueries(queries) {
			bindings.analysisRecordingQueries = queries;
		},
		/** Publish read-only terrain projections without exposing the repositories behind them. */
		bindAnalysisTerrainQueries(queries) {
			bindings.analysisTerrainQueries = queries;
		},
		/** Provide the immutable session store for the standalone save use case. */
		bindRideSessionRepository(repo) {
			bindings.rideSessionRepository = repo;
		},
		/** Keep save validation and event publication in Riding, independent of IndexedDB. */
		bindSaveSession(factory) {
			bindings.saveSession = factory;
		},
		/** Collect the subscriber factory without attaching it to a partially built application. */
		bindReviewSession(factory) {
			bindings.reviewSession = factory;
		}
	};
	for (const mod of await Promise.all(Object.values(modules).map((load) => load())))
		mod.register(container);
	if (!bindings.repo) throw Error('Missing workout repository');
	if (!bindings.workoutLibrary) throw Error('Missing workout library');
	if (!bindings.planRepository) throw Error('Missing coaching plan repository');
	if (!bindings.coachOverview) throw Error('Missing coaching overview use case');
	if (!bindings.adaptAfterMissedSessions)
		throw Error('Missing coaching missed-session adaptation use case');
	if (!bindings.generatePlan) throw Error('Missing coaching plan generation use case');
	if (!bindings.resetCoachingPlan) throw Error('Missing coaching plan reset use case');
	if (!bindings.previewPlan) throw Error('Missing coaching plan preview use case');
	if (!bindings.refreshPlanEvidence) throw Error('Missing coaching evidence refresh use case');
	if (!bindings.replanFutureWeeks) throw Error('Missing coaching replanning use case');
	if (!bindings.evaluateGoalWarnings) throw Error('Missing goal warning evaluation use case');
	if (!bindings.recordingRepository) throw Error('Missing Analysis recording repository');
	if (!bindings.athleteInputs) throw Error('Missing athlete input repositories');
	if (!bindings.terrain) throw Error('Missing terrain repositories');
	if (!bindings.analysisJobs) throw Error('Missing analysis job repositories');
	if (!bindings.analysisRecordingQueries) throw Error('Missing Analysis recording queries');
	if (!bindings.analysisTerrainQueries) throw Error('Missing Analysis terrain queries');
	if (!bindings.rideSessionRepository) throw Error('Missing ride session repository');
	if (!bindings.saveSession) throw Error('Missing ride session save use case');
	if (!bindings.reviewSession) throw Error('Missing coaching session review use case');
	const planRepository = bindings.planRepository;
	// Coaching receives only Analysis and Workouts application query projections.
	const adaptationEvidenceQuery = bindings.analysisRecordingQueries.readCoachingAdaptationEvidence(
		bindings.recordingRepository,
		bindings.athleteInputs
	);
	const adaptationEvidenceReader = analysisAdaptationEvidenceReader(adaptationEvidenceQuery);
	const planningHistory = analysisPlanningHistoryReader(
		bindings.analysisRecordingQueries.readCoachingPlanningHistory(
			bindings.recordingRepository,
			container.clock,
			undefined,
			// Settings thresholds calibrate pace sports; a cycling FTP never does.
			bindings.athleteInputs.thresholds
		)
	);
	const workoutCatalog = workoutsCatalogReader(
		readWorkoutCatalog(bindings.repo, bindings.workoutLibrary)
	);
	const refreshEvidence = bindings.refreshPlanEvidence(
		bindings.planRepository,
		planningHistory,
		container.clock,
		bus
	);
	// Recalculation runs in the planning worker, never on the UI thread.
	const replan = bindings.replanFutureWeeks(
		bindings.planRepository,
		planningHistory,
		workoutCatalog,
		container.clock,
		bus,
		undefined,
		planInWorker
	);
	// The AI advisor's bound write command: same repository, same audit contract, and the
	// same serialized queue as the automatic coaching writes so revisions never race.
	const revise = RevisePlan(bindings.planRepository, workoutCatalog, container.clock, bus);
	// One change the athlete makes on the calendar, in the same serialized queue as every
	// other coach write, so a change by hand and a recalculation never race for a revision.
	const changeByHand = ChangePlanByHand(
		bindings.planRepository,
		workoutCatalog,
		container.clock,
		bus
	);
	// Automatic coaching writes share one queue, so an evidence refresh, a
	// guardrail check and a replan never compete for the same plan revision.
	const coaching = CoachingAutomation({
		plans: bindings.planRepository,
		report: backgroundFailure
	});
	const doneActivities = analysisActivityReader(
		readActivityCalendar(bindings.recordingRepository),
		localDay
	);
	// The calendar's Move sheet and Add sheet reads.
	const moveDaysQuery = MoveDays(bindings.planRepository, doneActivities, container.clock);
	const quickWorkoutsQuery = QuickWorkouts(workoutCatalog);
	// Imported activities close the planned session of their day and sport.
	const matchActivities = MatchActivitiesToPlan(
		bindings.planRepository,
		doneActivities,
		analysisRecordingReader(
			bindings.analysisRecordingQueries.readRecordingForCoaching(bindings.recordingRepository)
		),
		container.clock,
		bus
	);
	const unlinkMatch = UnlinkSessionMatch(bindings.planRepository, container.clock, bus);
	const adapt = bindings.adaptAfterMissedSessions(
		bindings.planRepository,
		adaptationEvidenceReader,
		workoutCatalog,
		container.clock,
		bus
	);
	const evaluateGoalWarnings = bindings.evaluateGoalWarnings(
		bindings.planRepository,
		adaptationEvidenceReader,
		container.clock
	);
	/** Order manual audits even when several evaluations share one clock millisecond. */
	let goalWarningSequence = 0;
	/** Composition owns notification; the warning use case itself stays event-free. */
	const runGoalWarnings = async (input: Parameters<typeof evaluateGoalWarnings>[0]) => {
		const result = await evaluateGoalWarnings(input);
		if (result.ok && result.value?.recorded)
			bus.emit('GoalWarningsEvaluated', {
				planId: result.value.planId,
				revision: result.value.planRevision,
				auditId: result.value.auditId
			});
		return result;
	};
	// Under the coverage statement, a session with no activity by the end of the next day is missed.
	const inferMisses = InferMissedSessions(
		bindings.planRepository,
		adaptationEvidenceReader,
		adapt,
		container.clock
	);
	const inferLatest = () =>
		coaching.onLatest('Missed-session check failed', {
			legacy: (planId) => inferMisses(planId)
		});
	bus.on('RecordingCoverageDeclared', () => void inferLatest());
	// Review follows a committed save. A failed review is surfaced separately, not a failed save.
	bindings.reviewSession(
		bindings.planRepository,
		analysisRecordingReader(
			bindings.analysisRecordingQueries.readRecordingForCoaching(bindings.recordingRepository)
		),
		container.clock,
		bus,
		(message) => backgroundFailure(`Coaching review failed: ${message}`),
		(review) =>
			coaching.serialize(async () => {
				try {
					const saved = await bindings.planRepository?.get(review.planId);
					if (!saved?.ok || !saved.value) return;
					if (saved.value.planningMode === 'goal-directed') {
						// Goal plans replan their remaining weeks and recheck warnings after a
						// review; legacy adaptation and replanning stay legacy-only.
						const adapted = await goalAdapt(
							{ planId: review.planId },
							{
								id: `review:${review.id}`,
								explanation: `Coach replanned the remaining goal weeks after saved session review ${review.id}.`
							}
						);
						if (!adapted.ok) backgroundFailure(`Goal adaptation failed: ${adapted.error}`);
						const warned = await runGoalWarnings({
							planId: review.planId,
							evaluationId: `review:${review.id}`,
							explanation: `Coach rechecked goal guardrails after saved session review ${review.id}.`
						});
						if (!warned.ok) backgroundFailure(`Goal warning check failed: ${warned.error}`);
						return;
					}
					// Reread history first so today's advice does not age out on generation-time evidence.
					const refreshed = await refreshEvidence(review.planId, {
						id: `review:${review.id}`,
						explanation: `Coach reread training history after saved session review ${review.id}.`
					});
					if (!refreshed.ok)
						backgroundFailure(`Coaching evidence refresh failed: ${refreshed.error}`);
					const result = await adapt({ planId: review.planId, missedSessionIds: [] }, review.id);
					if (!result.ok) backgroundFailure(`Automatic coaching check failed: ${result.error}`);
					// Guardrails first: a replan keeps any week they reduced exactly as saved.
					const replanned = await replan(review.planId, {
						id: `review:${review.id}`,
						explanation: `Coach recalculated the weeks after today after saved session review ${review.id}.`
					});
					if (!replanned.ok) backgroundFailure(`Coaching replan failed: ${replanned.error}`);
				} catch (error) {
					backgroundFailure(`Automatic coaching check failed: ${String(error)}`);
				}
			})
	);
	const generate = bindings.generatePlan(
		bindings.planRepository,
		workoutCatalog,
		container.clock,
		bus,
		undefined,
		planInWorker
	);
	const reset = bindings.resetCoachingPlan(bindings.planRepository, bus);
	// The preview runs the same planner in its worker; it saves nothing and emits nothing.
	const preview = bindings.previewPlan(workoutCatalog, container.clock, undefined, planInWorker);
	// Goal-based coaching (every plan for an event): real 56-day history through the
	// Analysis ACL and the real Workouts catalog through the goal-catalog ACL, so
	// specificity metadata stays authored-only and unmatched slots stay honestly empty.
	// Generation, preview and adaptation run in the goal planning worker, off the main thread.
	const goalHistory = analysisGoalHistoryReader(
		readGoalHistory(bindings.recordingRepository, container.clock)
	);
	const goalCatalog = goalWorkoutCatalogReader(
		readWorkoutCatalog(bindings.repo, bindings.workoutLibrary)
	);
	const goalCoaching = composeGoalCoaching({
		history: goalHistory,
		catalog: goalCatalog,
		plans: bindings.planRepository,
		clock: container.clock,
		bus,
		newId: () => crypto.randomUUID(),
		runPlan: goalPlanInWorker
	});
	// Goal adaptation replans the remaining weeks of a goal-directed plan from the
	// athlete's updated history; past sessions are preserved and every write is audited.
	const goalAdapt = AdaptGoalPlan({
		repo: bindings.planRepository,
		history: goalHistory,
		catalog: goalCatalog,
		clock: container.clock,
		bus,
		runPlan: goalPlanInWorker
	});
	/**
	 * Recheck the newest plan after the athlete adds evidence. A failed check is
	 * reported separately so the saved input is never presented as lost.
	 */
	const recheck = async (evidenceId: ID, explanation: string) =>
		coaching.onLatest('Automatic coaching check failed', {
			legacy: (planId) => adapt({ planId, missedSessionIds: [] }, { evidenceId, explanation }),
			goal: async (planId) => {
				const adapted = await goalAdapt({ planId }, { id: `evidence:${evidenceId}`, explanation });
				// The new evidence still changes the warnings when the weeks cannot be recalculated.
				if (!adapted.ok) backgroundFailure(`Goal adaptation failed: ${adapted.error}`);
				return runGoalWarnings({ planId, evaluationId: evidenceId, explanation });
			}
		});
	/**
	 * Reread the newest plan's planning evidence from Analysis. Unchanged history
	 * writes nothing; a failure is reported without blocking the trigger.
	 */
	const refreshLatestEvidence = (triggerId: ID, explanation: string) =>
		coaching.onLatest('Coaching evidence refresh failed', {
			legacy: (planId) => refreshEvidence(planId, { id: triggerId, explanation })
		});
	/**
	 * Recalculate the newest plan's weeks after today from current history. A skipped
	 * replan (no fresh measured volume) is not an error; failures never block the trigger.
	 * Goal plans are recalculated by "recheck" instead, before their warnings.
	 */
	const replanLatest = (triggerId: ID, explanation: string) =>
		coaching.onLatest('Coaching replan failed', {
			legacy: (planId) => replan(planId, { id: triggerId, explanation })
		});
	/**
	 * Days pass while the app is closed, so a goal plan's 56-day history has moved on by the
	 * time it opens. The audit ID is the local day: one recalculation a day is enough.
	 */
	const adaptOnOpen = () =>
		coaching.onLatest('Goal adaptation failed', {
			goal: (planId) =>
				goalAdapt(
					{ planId },
					{
						id: `opened:${localDay(container.clock.now())}`,
						explanation: 'Coach recalculated the weeks after today when the app opened.'
					}
				)
		});
	// Terrain analysis runs off the ride path, as one kind of background analysis job.
	const terrain = bindings.terrain;
	const readTrack = GetTrack(tracks);
	const analyzeTerrain = AnalyzeTrackTerrain({
		readTrack,
		climbs: terrain.climbs,
		segments: terrain.segments,
		compute: terrainInWorker({ segments: terrain.segments, climbs: terrain.climbs }),
		newId: () => crypto.randomUUID()
	});
	const namedCatalog = withAthleteClimbs(httpNamedClimbCatalog(), terrain.athleteClimbs);
	const matchNamed = MatchNamedClimbs({
		readTrack,
		catalog: namedCatalog,
		attempts: terrain.namedAttempts,
		compute: namedClimbsInWorker()
	});
	const readClimbs = bindings.analysisTerrainQueries.readClimbs(terrain.climbs);
	const getClimbs = bindings.analysisTerrainQueries.getClimbs({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		tracks
	});
	const getClimb = bindings.analysisTerrainQueries.getClimb({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		tracks
	});
	const getClimbRideProfile = bindings.analysisTerrainQueries.getClimbRideProfile({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		tracks
	});
	const getClimbAttempts = bindings.analysisTerrainQueries.getClimbAttempts({
		climbs: terrain.climbs,
		tracks,
		recordings: bindings.recordingRepository,
		samples: bindings.analysisJobs.samples
	});
	// The climbs page reads the climbs once; the tracks only when there is no climb at all.
	const getClimbOverview = bindings.analysisTerrainQueries.getClimbOverview({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		census: trackCensusReader(recordStore('outdoor.tracks'))
	});
	// The activity page's climbs; earlier rides are dated from the tracks' index alone.
	const getRideClimbs = bindings.analysisTerrainQueries.getRideClimbs({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		trackStarts: trackStartReader()
	});
	const readSegments = bindings.analysisTerrainQueries.readSegments(terrain.segments);
	const readSegmentHistory = bindings.analysisTerrainQueries.readSegmentHistory(terrain.segments);
	// Pass dates come from the tracks' index keys; only an unindexed older track is read whole.
	const namedDependencies = {
		catalog: namedCatalog,
		attempts: terrain.namedAttempts,
		trackStarts: trackStartReader(),
		tracks
	};
	const getNamedClimbs = bindings.analysisTerrainQueries.getNamedClimbs(namedDependencies);
	const getNamedClimb = bindings.analysisTerrainQueries.getNamedClimb(namedDependencies);
	// The heatmap reads the saved tracks' stored lines through Outdoor's paged reader, builds
	// each sport's overview and street detail in the heatmap worker and keeps them on this
	// device; a changed track set invalidates through the hash.
	const readTrackLines = trackLinesReader(recordStore('outdoor.tracks')).lines;
	const refreshHeatmapCaches = RefreshHeatmaps({
		readTracks: readTrackLines,
		trackStarts: trackStartReader(),
		overviews: terrain.heatmapOverviews,
		computeOverview: buildHeatmapOverviewInWorker,
		clock: container.clock
	});
	/** One refresh at a time, never during a ride or an import; a page visit waits for it. */
	const heatmapRefresh = ScheduleHeatmapRefresh({
		refresh: refreshHeatmapCaches,
		bus,
		report: backgroundFailure
	});
	/** The page's roads by month: the stored ones at once, never waiting for a refresh. */
	const getHeatmapOverview = GetHeatmapOverview({
		overviews: terrain.heatmapOverviews,
		settled: heatmapRefresh.settled,
		readTracks: readTrackLines,
		trackStarts: trackStartReader(),
		build: BuildHeatmapOverview({
			overviews: terrain.heatmapOverviews,
			compute: buildHeatmapOverviewInWorker,
			clock: container.clock
		})
	});
	const { wellness, coverage, effort, thresholds, morning } = bindings.athleteInputs;
	const recordWellness = RecordWellnessCheckIn(wellness, container.clock, bus);
	const recordMorning = RecordMorningReadings(morning, container.clock, bus);
	const declareCoverage = DeclareRecordingCoverage(coverage, container.clock, bus);
	const rateEffort = RateSessionEffort(bindings.recordingRepository, effort, bus);
	const recordThreshold = RecordThresholdEntry(thresholds, container.clock, bus);
	const recordPastWeights = RecordPastWeights(thresholds, container.clock, bus);
	const recordEstimatedPace = RecordEstimatedPace(thresholds, container.clock, bus);
	const recordEstimatedHr = RecordEstimatedHr(thresholds, container.clock, bus);
	const ftpEstimation = {
		recordings: bindings.recordingRepository,
		thresholds,
		clock: container.clock,
		bus,
		jobs: bindings.analysisJobs.jobs
	};
	const estimateFtp = EstimateFtpHistory(ftpEstimation);
	const raiseFtp = RaiseFtpFromRecording(ftpEstimation);
	// Every stored recording and track is analyzed once in the background, one job at a
	// time, and pages only read the results. Jobs persist, so a closed tab resumes later.
	const analysisQueue = RunAnalysisQueue({
		jobs: bindings.analysisJobs.jobs,
		recordings: bindings.recordingRepository,
		run: {
			performance: AnalyzeRecording({
				recordings: bindings.recordingRepository,
				samples: bindings.analysisJobs.samples,
				thresholds,
				writer: bindings.analysisJobs.writer,
				compute: performanceInWorker,
				clock: container.clock,
				// Reading and summing a long track are separate tasks, each under the 50 ms budget.
				trackTotals: async (trackId) => {
					try {
						const track = await readTrack(trackId);
						if (!track) return ok(null);
						await new Promise((resolve) => setTimeout(resolve, 0));
						return ok(readTrackTotals(track));
					} catch (error) {
						return err(`Cannot read the saved track: ${String(error)}`);
					}
				}
			}),
			terrain: async (id) => {
				let track;
				try {
					track = await readTrack(id);
				} catch (error) {
					return err(`Cannot read the saved track: ${String(error)}`);
				}
				if (!track) return ok('missing');
				// A track still being recorded is analyzed once it is saved.
				if (track.status !== 'saved') return ok('deferred');
				const analyzed = await analyzeTerrain(id);
				return analyzed.ok ? ok('analyzed') : analyzed;
			},
			named: (id) => matchNamed(id)
		},
		clock: container.clock,
		bus,
		pauseBetween: () => new Promise((resolve) => whenIdle(resolve, 1000))
	});
	const kickAnalysis = () => void analysisQueue.kick();
	// A name of the athlete's own reaches every ride through the named job, rerun for all tracks.
	const requeueNamed = () => analysisQueue.requeueAll(['named']);
	const nameClimb = NameClimb({
		climbs: terrain.climbs,
		athleteClimbs: terrain.athleteClimbs,
		namedAttempts: terrain.namedAttempts,
		clock: container.clock,
		requeueNamed
	});
	const removeClimbName = RemoveClimbName({
		climbs: terrain.climbs,
		athleteClimbs: terrain.athleteClimbs,
		namedAttempts: terrain.namedAttempts,
		requeueNamed
	});
	/** Report a rejected background step instead of leaving an unhandled rejection. */
	const reportFailure = (prefix: string) => (error: unknown) =>
		backgroundFailure(`${prefix}: ${error instanceof Error ? error.message : String(error)}`);
	/** Drop everything derived from the tracks for the heatmap, the stores of old versions too. */
	const clearHeatmaps = async (): Promise<Result<void>> => {
		for (const cache of [terrain.oldHeatmaps, terrain.heatmapOverviews]) {
			const cleared = await cache.clear();
			if (!cleared.ok) return cleared;
		}
		return ok(undefined);
	};
	const recalculateAnalysis = RecalculateAnalysis({
		queue: analysisQueue,
		segments: terrain.segments,
		heatmap: {
			async clear() {
				const cleared = await clearHeatmaps();
				// Every sport's map again, not only the one the next visit asks for.
				if (cleared.ok) heatmapRefresh.request();
				return cleared;
			}
		},
		estimateFtp: async () => {
			const estimated = await estimateFtp();
			return estimated.ok
				? { ok: true, value: estimated.value.reduce((sum, sport) => sum + sport.changed, 0) }
				: estimated;
		}
	});
	bus.on('TrackSaved', kickAnalysis);
	// New tracks: prepare the heatmap now, so its page only reads. It needs the stored
	// tracks only, not their terrain analysis, so it does not wait for the queue.
	bus.on('TrackSaved', heatmapRefresh.request);
	// The restore dropped the heatmaps of the replaced tracks. A refresh that was reading those
	// tracks can still store one afterwards, so wait for it and drop them again before starting.
	bus.on('TrainingDataRestored', () => {
		void heatmapRefresh
			.settled()
			.then(clearHeatmaps)
			.then((cleared) => {
				if (!cleared.ok) backgroundFailure(`Cannot refresh the heatmap: ${cleared.error}`);
				heatmapRefresh.request();
			})
			.catch(reportFailure('Cannot refresh the heatmap'));
	});
	// The cockpit analyzed the recording while saving; only its track still needs terrain.
	bus.on('SessionSaved', ({ id }) => {
		void analysisQueue
			.adoptSavedRecording(id)
			.then(async (adopted) => {
				if (!adopted.ok) backgroundFailure(`Background analysis: ${adopted.error}`);
				// A ride beating the FTP in effect raises it before anything else is analyzed.
				const raised = await raiseFtp(id);
				if (!raised.ok) backgroundFailure(`Cannot update the estimated FTP: ${raised.error}`);
			})
			.catch(reportFailure('Background analysis'))
			.finally(kickAnalysis);
	});
	// Never compete with a ride or an import for the main thread or storage.
	bus.on('RideStarted', () => {
		heatmapRefresh.pause('ride');
		analysisQueue.pause('ride');
	});
	bus.on('RideEnded', () => {
		heatmapRefresh.resume('ride');
		analysisQueue.resume('ride');
	});
	bus.on('ImportStarted', () => {
		heatmapRefresh.pause('import');
		analysisQueue.pause('import');
	});
	// The FTP history is estimated from the import before its rides are analyzed, so each
	// ride is scored once, against the FTP of its own date.
	// Every imported track asked for a refresh; one runs now for all of them.
	bus.on('ImportFinished', () => {
		heatmapRefresh.request();
		heatmapRefresh.resume('import');
	});
	bus.on('ImportFinished', ({ efforts }) => {
		void estimateFtp({
			efforts: efforts.map((effort) => ({
				recordingId: effort.recordingId,
				sport: effort.sport,
				at: effort.startedAt,
				watts: effort.twentyMinuteWatts
			}))
		})
			.then((estimated) => {
				if (!estimated.ok) backgroundFailure(`Cannot estimate FTP: ${estimated.error}`);
			})
			.catch(reportFailure('Cannot estimate FTP'))
			// Whatever the estimate did, the import is over: never leave the queue held.
			.finally(() => {
				analysisQueue.resume('import');
				kickAnalysis();
			});
	});
	bus.on('ThresholdsChanged', ({ sport, from }) => {
		void refreshLatestEvidence(
			`thresholds:${sport}:${from}:${container.clock.now()}`,
			`Coach reread training history after ${sport} thresholds changed.`
		);
		void analysisQueue
			.requeueAfterThresholds(sport, from)
			.then((requeued) => {
				if (!requeued.ok) backgroundFailure(`Cannot reanalyze activities: ${requeued.error}`);
				else kickAnalysis();
			})
			.catch(reportFailure('Cannot reanalyze activities'));
	});
	// A new plan picks up what was already done on its first day.
	bus.on('PlanGenerated', ({ id }) => {
		void coaching.serialize(async () => {
			const matched = await matchActivities(id);
			if (!matched.ok) backgroundFailure(`Session matching failed: ${matched.error}`);
		});
	});
	// One coaching recheck per finished run, not one per analyzed activity.
	bus.on('AnalysisQueueDrained', ({ recordings, remaining, error }) => {
		if (error) backgroundFailure(`Background analysis stopped: ${error}`);
		// Rides analyzed before any FTP applied (an older import, a history without a typed
		// FTP) get their estimate once everything is analyzed. The rebuild is idempotent: an
		// unchanged history announces nothing, so this settles after one rescoring pass.
		if (recordings && !remaining && !error)
			void estimateFtp()
				.then((estimated) => {
					if (!estimated.ok) backgroundFailure(`Cannot estimate FTP: ${estimated.error}`);
				})
				.catch(reportFailure('Cannot estimate FTP'));
		if (recordings) {
			// Pair new activities with their sessions first, so the checks below see them done.
			void coaching.onLatest('Session matching failed', {
				legacy: (planId) => matchActivities(planId),
				goal: (planId) => matchActivities(planId)
			});
			void inferLatest();
			// Reanalyzed or new activities can change the dated snapshot and the FTP in use.
			const at = container.clock.now();
			void refreshLatestEvidence(
				`analysis:${at}`,
				`Coach reread training history after ${recordings} newly analyzed ${recordings === 1 ? 'activity' : 'activities'}.`
			);
			void recheck(
				`analysis:${at}`,
				`Coach checked the plan after ${recordings} newly analyzed ${recordings === 1 ? 'activity' : 'activities'}.`
			);
			void replanLatest(
				`analysis:${at}`,
				`Coach recalculated the weeks after today after ${recordings} newly analyzed ${recordings === 1 ? 'activity' : 'activities'}.`
			);
		}
	});
	// New overnight readings can move the HRV check, so the plan is checked again.
	bus.on('MorningReadingsRecorded', ({ days, at }) => {
		void recheck(
			`morning:${days.join(',')}:${at}`,
			`Coach checked the plan after morning readings for ${days.length === 1 ? days[0] : `${days.length} days`}.`
		);
	});
	// Existing history and anything left from a closed tab start once the app is idle.
	// Once the queue settles, a missing heatmap cache (first run after an update, or after a
	// recalculation dropped it) is prepared in the background instead of on the page.
	const startup = () => {
		void analysisQueue
			.kick()
			.then(async () => {
				const maps = await terrain.heatmapOverviews.sports();
				if (maps.ok && !heatmapsPrepared(maps.value)) heatmapRefresh.request();
				// Up to 40 MB of earlier versions that nothing reads any more.
				const emptied = await terrain.oldHeatmaps.clear();
				if (!emptied.ok) backgroundFailure(emptied.error);
			})
			.catch(reportFailure('Cannot prepare the heatmap'));
	};
	whenIdle(startup, 5000);
	// Days pass while the app is closed: check for missed sessions once it is idle.
	whenIdle(() => {
		void inferLatest();
		void adaptOnOpen();
	}, 5000);
	startIntervalsSync();

	// Saved workouts: a simple localStorage-backed list (Phase 7, simplified).
	const SAVED_KEY = 'tmw:saved-workouts';
	const readSaved = (): string[] => {
		try {
			const raw = localStorage.getItem(SAVED_KEY);
			return raw ? (JSON.parse(raw) as string[]) : [];
		} catch {
			return [];
		}
	};
	const writeSaved = (ids: string[]) => {
		try {
			localStorage.setItem(SAVED_KEY, JSON.stringify(ids));
		} catch {
			// Storage unavailable; fail silently.
		}
	};

	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo, undefined, bindings.workoutLibrary),
		listCatalog: ListCatalog(bindings.repo, bindings.workoutLibrary),
		readLibrary: readLibrary(bindings.repo, bindings.workoutLibrary),
		saveWorkout: SaveWorkout(bindings.repo, bus),
		/** Saved workout IDs (Phase 7). */
		readSavedWorkouts: () => ok(readSaved()),
		saveWorkoutForLater: (id: string) => {
			const ids = readSaved();
			if (!ids.includes(id)) writeSaved([...ids, id]);
			return ok(undefined);
		},
		unsaveWorkout: (id: string) => {
			writeSaved(readSaved().filter((saved) => saved !== id));
			return ok(undefined);
		},
		/**
		 * Recent workouts: which workouts were ridden lately, newest first, each once.
		 * Joins ride sessions (which workout) with recordings (when). Imports are ignored.
		 * Phase 6.
		 */
		readRecentWorkouts: async (limit = 5) => {
			const recordings = bindings.recordingRepository;
			if (!recordings) return err('Recording storage is not ready.');
			const sessions = await readWorkoutSessions(rideSessionReader())();
			if (!sessions.ok) return sessions;
			// Read recordedAt for each recording, newest first.
			const withDates: { workoutId: string; recordedAt: number }[] = [];
			for (const { recordingId, workoutId } of sessions.value) {
				try {
					const recording = await recordings.get(recordingId);
					if (recording?.recordedAt) {
						withDates.push({ workoutId, recordedAt: recording.recordedAt });
					}
				} catch {
					// Skip unreadable recordings.
				}
			}
			// Sort newest first, dedupe by workoutId, take the limit.
			withDates.sort((a, b) => b.recordedAt - a.recordedAt);
			const seen = new Set<string>();
			const recent: { workoutId: string; recordedAt: number }[] = [];
			for (const entry of withDates) {
				if (seen.has(entry.workoutId)) continue;
				seen.add(entry.workoutId);
				recent.push(entry);
				if (recent.length >= limit) break;
			}
			return ok(recent);
		},
		progress: readProgress(bindings.recordingRepository, container.clock),
		/** Fitness, fatigue and form from every sport's load added up per day, for the Athlete page. */
		combinedProgress: readCombinedProgress(bindings.recordingRepository, container.clock),
		/** A year of days, bests and thresholds, for the Time machine page. */
		timeMachine: readTimeMachine(bindings.recordingRepository, thresholds, container.clock),
		/** Latest all-sports fitness, fatigue and form for the Coach summary and Home. */
		combinedForm: readCombinedForm(bindings.recordingRepository, container.clock),
		activity: readActivity(bindings.recordingRepository),
		/** One activity with its power bands, calculation notes and neighbours, from summaries only. */
		activityDetail: readActivityDetail(bindings.recordingRepository, thresholds),
		/** Earlier rides of the same workout, among the candidates riding found. */
		earlierRides: readEarlierRides(bindings.recordingRepository),
		/** One activity's samples for its page; laps and later charts compute in a kept worker. */
		openActivityStreams: openActivityStreams(
			bindings.analysisJobs.samples,
			activityStreamsInWorker()
		),
		/** Summaries of every saved activity for the list, week, month and year views. */
		activities: readActivityCalendar(bindings.recordingRepository, { thresholds }),
		/** Today's plan decision, cached briefly: the Train sheet, shelf and start check all read it. */
		coachOverview: cacheTTL(
			bindings.coachOverview(bindings.planRepository, container.clock, bus),
			5_000
		),
		/** Planned sessions and done activities per day and week, shared by Calendar, Coach and Home. */
		planCalendar: GetPlanCalendar(bindings.planRepository, doneActivities, container.clock),
		/** The road, today's card and the activities behind them, for one loaded overview. */
		coachRoad: ReadCoachRoad(
			doneActivities,
			workoutTitleReader(readWorkoutCatalog(bindings.repo, bindings.workoutLibrary))
		),
		/**
		 * Read the athlete's saved history at submit time, so a stale page can never
		 * plant outdated evidence into a plan. An unreadable history blocks generation
		 * rather than silently planning as if none existed.
		 */
		generatePlan: async (input: GeneratePlanInput) => {
			const history = await planningHistory.get();
			if (!history.ok) return err(`Cannot read your saved training history. ${history.error}`);
			return coaching.serialize(() => generate(withPlanningEvidence(input, history.value)));
		},
		resetCoachingPlan: (confirmation: string) => coaching.serialize(() => reset(confirmation)),
		/**
		 * The AI advisor's revision command, serialized with the automatic coaching writes.
		 * Every revision appends an audit entry naming the model and tool call.
		 */
		revisePlanByAi: (input: RevisePlanInput) => coaching.serialize(() => revise(input)),
		/** One change the athlete makes on the calendar: move, swap, skip, put back, add or remove. */
		changePlanByHand: (planId: ID, change: HandChange) =>
			coaching.serialize(() =>
				changeByHand(
					planId,
					change.kind === 'add'
						? { ...change, sessionId: `${planId}:athlete:${crypto.randomUUID()}` }
						: change
				)
			),
		/** The days a workout can move to, with who it would swap with and the rule it would go past. */
		moveDays: (planId: ID, sessionId: ID, elsewhere: readonly ElsewhereItem[] = []) =>
			moveDaysQuery(planId, sessionId, elsewhere),
		/** The workouts the Add sheet offers. */
		quickWorkouts: () => quickWorkoutsQuery(),
		/**
		 * Preview the season a plan request would generate, with the history the page
		 * already read. Generation rereads it at submit, so a stale preview saves nothing.
		 */
		previewPlan: (input: GeneratePlanInput, history: readonly PlanningEvidence[]) =>
			preview(withPlanningEvidence(input, history)),
		/** Goal-based coaching (opt-in): read-only assessment against 56-day history. */
		assessGoal: goalCoaching.assess,
		/** Every owner-approved goal template the goal form offers, in stable order. */
		goalTemplates: () => goalCoaching.templates,
		/** Goal-based read-only preview; saves nothing and emits nothing. */
		previewGoalPlan: (input: GoalPlanFormInput) => goalCoaching.previewGoal(input),
		/** Goal-based plan creation, serialized with the other coaching writes. */
		createGoalPlan: (input: GoalPlanFormInput) =>
			coaching.serialize(() => goalCoaching.createGoal(input)),
		/**
		 * Goal-warnings evaluation from the coach page and Home. The automatic recheck on a
		 * page visit is keyed on the plan revision and local day, so an unchanged
		 * plan on an unchanged day appends no new audit row; only the explicit
		 * recheck button passes `manual` and keeps a fresh random audit id.
		 */
		evaluateGoalWarnings: (planId?: ID, manual = false) =>
			coaching.serialize(() =>
				runGoalWarnings(
					manual
						? {
								planId,
								evaluationId: `coach:${String(++goalWarningSequence).padStart(6, '0')}:${crypto.randomUUID()}`,
								explanation: 'Coach rechecked goal guardrails without changing the plan.'
							}
						: {
								planId,
								automatic: true,
								explanation: 'Coach evaluated goal guardrails for the day.'
							}
				)
			),
		readGoalWarnings: (planId: ID, planRevision: number) =>
			readGoalWarningAudit(planRepository, planId, planRevision),
		readPlanningEvidence: () => planningHistory.get(),
		/** Usual training days from the last eight full weeks, for a first plan's form. */
		suggestAvailability: SuggestAvailability(doneActivities, container.clock, localDay),
		/** Reopen a session the coach paired with an activity by day; the pair is never made again. */
		unlinkSessionMatch: (planId: ID, plannedSessionId: ID) =>
			coaching.serialize(() => unlinkMatch(planId, plannedSessionId)),
		adaptAfterMissedSessions: (input: Parameters<typeof adapt>[0]) =>
			coaching.serialize(() => adapt(input)),
		readRecordingForCoaching: bindings.analysisRecordingQueries.readRecordingForCoaching(
			bindings.recordingRepository
		),
		readCoachingAdaptationEvidence: adaptationEvidenceQuery,
		saveSession: bindings.saveSession(bindings.rideSessionRepository, bus),
		/** Pending work and failures of the background analysis, with their reasons. */
		analysisStatus: () => analysisQueue.status(),
		/** One recording's or track's analysis job, or null before the queue has seen it. */
		analysisJob: analysisQueue.job,
		/** Give failed analyses fresh attempts and start them. */
		retryFailedAnalysis: async () => {
			const retried = await analysisQueue.retryFailed();
			if (retried.ok) kickAnalysis();
			return retried;
		},
		/** Recalculate load, climbs and segments, or the heatmap from stored activities. */
		recalculateAnalysis: (choice: RecalculationChoice) => recalculateAnalysis(choice),
		/** Climbs, recurring segments and their local history, read from stored results. */
		readClimbs,
		getClimbs,
		getClimb,
		/** One of the athlete's own climbs as an indoor course; catalog climbs have no altitude. */
		getClimbRideProfile,
		getClimbAttempts,
		getClimbOverview,
		/** The climbs of one ride, each beside the last ascent on an earlier ride. */
		getRideClimbs,
		readSegments,
		readSegmentHistory,
		getNamedClimbs,
		getNamedClimb,
		/** Name a detected climb's group (or rename it); every ride is matched again. */
		nameClimb,
		/** Forget the athlete's name for a climb's group. */
		removeClimbName,
		exportClimbsCsv: exportClimbsCsv(terrain.climbs, terrain.namedAttempts),
		/** One sport's roads by month, small enough to open the heatmap page with. */
		getHeatmapOverview,
		/** One piece of the street detail that belongs to an overview, for a map zoomed in. */
		getHeatmapDetail: terrain.heatmapOverviews.detail,
		/** The sports that have such an overview, and so a map of their own; also `ALL_SPORTS`. */
		listHeatmapSports: () => terrain.heatmapOverviews.sports(),
		/** One sport's dated thresholds from Settings, newest first. */
		readThresholdHistory: readThresholdHistory(thresholds),
		/** Every dated body weight, whichever sport's entry holds it. */
		readWeightHistory: readWeightHistory(thresholds),
		/** The Athlete thresholds in effect for a sport now, for prefilling the cockpit. */
		readCurrentThresholds: (sport: string) =>
			readThresholdsInEffect(thresholds)(sport, container.clock.now()),
		/** The athlete's body weight in kg now, from the dated threshold entries; null if never entered. */
		readCurrentBodyWeight: () => readBodyWeight(thresholds)(container.clock.now()),
		/** The body weight in effect at one moment, for dating an imported weighing. */
		readBodyWeightAt: (at: number) => readBodyWeight(thresholds)(at),
		/** Heart rate and pace zones from the thresholds in effect now; display only. */
		readCurrentZones: readCurrentZones(thresholds, container.clock),
		/** Today's thresholds of a sport, their age and what the last 90 days support. */
		readThresholdOverview: readThresholdOverview(
			thresholds,
			bindings.recordingRepository,
			container.clock
		),
		/** Heart rate at effort against your usual and long-session decoupling; information only. */
		readAerobicSignals: readAerobicSignals(bindings.recordingRepository, container.clock),
		/** What saving an entry would replace, rescore and change in today's zones. */
		previewThresholdEntry: previewThresholdEntry(
			thresholds,
			bindings.recordingRepository,
			container.clock
		),
		recordThresholdEntry: (input: ThresholdEntryInput) => recordThreshold(input),
		/** Add weights of earlier days from a connected service; a day with a weight keeps it. */
		recordPastWeights: (weights: readonly PastWeight[]) => recordPastWeights(weights),
		/** Set or clear one value on one date; the date's other values stay. */
		editThreshold: EditThreshold(thresholds, container.clock, bus),
		/** Threshold pace from critical speed or a chosen 30-minute test; nothing saved. */
		readPaceEstimates: readPaceEstimates(bindings.recordingRepository, container.clock),
		/** Save the pace estimate the athlete reviewed; a typed pace on that date is kept. */
		recordEstimatedPace: (input: EstimatedPaceInput) => recordEstimatedPace(input),
		/** Threshold heart rate at FTP or from the best 20 minutes; nothing saved. */
		readHrEstimates: readHrEstimates(bindings.recordingRepository, thresholds, container.clock),
		/** Save the heart rate estimate the athlete reviewed; a typed one on that date is kept. */
		recordEstimatedHr: (input: EstimatedHrInput) => recordEstimatedHr(input),
		/** Today's check-in and the coverage declaration, for prefilling the Coach inputs. */
		readAthleteInputs: async () => {
			try {
				const today = localDay(container.clock.now());
				const declared = await coverage.get();
				if (!declared.ok) return declared;
				return ok({ wellness: (await wellness.get(today)) ?? null, coverage: declared.value });
			} catch (error) {
				return err(`Cannot read athlete inputs: ${String(error)}`);
			}
		},
		checkInWellness: async (answers: WellnessAnswers) => {
			const saved = await recordWellness(answers);
			if (saved.ok)
				await recheck(
					`wellness:${saved.value.id}:${saved.value.at}`,
					`Coach checked the plan after the wellness check-in for ${saved.value.id}.`
				);
			return saved;
		},
		declareRecordingCoverage: async (since: string | null) => {
			const saved = await declareCoverage(since);
			if (saved.ok)
				await recheck(
					`coverage:${saved.value?.declaredAt ?? container.clock.now()}`,
					saved.value
						? `Coach checked the plan after you declared complete recording from ${new Date(saved.value.since).toISOString().slice(0, 10)}.`
						: 'Coach checked the plan after you withdrew the complete-recording declaration.'
				);
			return saved;
		},
		/** Store overnight readings from a connected service; changed days announce themselves. */
		recordMorningReadings: (inputs: readonly MorningReadingInput[]) => recordMorning(inputs),
		/** Stored overnight readings, oldest day first. */
		readMorningReadings: readMorningReadings(morning),
		/** The newest day with an overnight reading, where a wellness sync resumes. */
		readNewestMorningDay: readNewestMorningDay(morning),
		rateSessionEffort: async (id: ID, sessionRpe: number | null) => {
			const saved = await rateEffort(id, sessionRpe);
			if (saved.ok)
				await recheck(
					`rpe:${id}:${container.clock.now()}`,
					`Coach checked the plan after you rated session effort for activity ${id}.`
				);
			return saved;
		}
	};
}
/**
 * Cache the in-flight promise, not just its result: parallel route loads must not subscribe
 * twice. A rejection is forgotten, so a failed load (an offline chunk, a storage error) is
 * retried by the next caller instead of failing every page until a reload.
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
	let pending: Promise<T> | undefined;
	return () =>
		(pending ??= load().catch((error: unknown) => {
			pending = undefined;
			throw error;
		}));
}
/**
 * Cache a successful result for `ttlMs` milliseconds. A rejection is never cached, so a
 * transient failure (a storage error) is retried by the next caller. Concurrent callers
 * share the in-flight promise.
 */
export function cacheTTL<T>(load: () => Promise<T>, ttlMs: number): () => Promise<T> {
	let cached: { value: T; at: number } | undefined;
	let pending: Promise<T> | undefined;
	return () => {
		const now = Date.now();
		if (cached && now - cached.at < ttlMs) return Promise.resolve(cached.value);
		pending ??= load()
			.then((value) => {
				cached = { value, at: Date.now() };
				pending = undefined;
				return value;
			})
			.catch((error: unknown) => {
				pending = undefined;
				throw error;
			});
		return pending;
	};
}
/** Resolve the page-facing operations once per loaded SPA. */
export const application = loadOnce(compose);
/** Settings and the cockpit share one set of connections, loaded only when needed. */
export const devices = loadOnce<DevicesApp>(() =>
	import('./contexts/devices/module').then((mod) =>
		mod.devices({ bus, store: recordStore('devices.saved') })
	)
);
/** Set by the ride lifecycle, so integrations never send anything while a ride runs. */
let rideInProgress = false;
bus.on('RideStarted', () => (rideInProgress = true));
bus.on('RideEnded', () => (rideInProgress = false));
/**
 * Advisory text streaming without giving the chat panel any repository writes. The gateway
 * refuses every request during a ride, before any network I/O, and reports when no key is
 * saved; the Mistral transport loads only on the first real request.
 */
const advisorGateway = () =>
	providerGateway({
		fetch: (url, init) => globalThis.fetch(url, init),
		online: () => globalThis.navigator?.onLine !== false,
		riding: () => rideInProgress,
		store: localAiKeyStore()
	});
/** The tool-enabled advisor, loaded only by the chat page; tools read through public queries. */
export const advisor = loadOnce<AdvisorApp>(() =>
	Promise.all([import('./contexts/ai-chat/module'), application()]).then(([mod, app]) =>
		mod.advisor({
			gateway: advisorGateway(),
			riding: () => rideInProgress,
			inspect: {
				planCalendar: (from, to) => app.planCalendar(from, to),
				workoutCatalog: (sport) => app.listCatalog({ sport }),
				activityDetail: (id) => app.activityDetail(id),
				planningHistory: () => app.readPlanningEvidence()
			},
			attachment: {
				getWorkout: (id) => app.get(id),
				activityDetail: (id) => app.activityDetail(id),
				planCalendar: (from, to) => app.planCalendar(from, to),
				today: () => localDay(clock.now())
			},
			commands: {
				/** Creation dispatches on the explicit planning mode and rereads fresh history. */
				createPlan: (command: CreatePlanCommand, toolCallId: string, model: string) =>
					createPlanFromAi(command, toolCallId, model, {
						generatePlan: (input) => app.generatePlan(input),
						createGoalPlan: (input) => app.createGoalPlan(input)
					}),
				revisePlan: (command: RevisePlanCommand, toolCallId: string, model: string) =>
					app.revisePlanByAi({
						planId: command.planId,
						expectedRevision: command.expectedRevision,
						changes: command.changes,
						reason: command.reason,
						source: { kind: 'ai', model, toolCallId }
					})
			},
			model: () => {
				const read = localAiKeyStore().read();
				return read.ok && read.value ? read.value.model : 'unknown';
			}
		})
	)
);
/** One explicit question to the advisor; every request is user-initiated from the chat UI. */
export async function* ask(question: string, options: AskOptions = {}) {
	yield* (await advisor()).ask(question, options);
}
/** AI advisor settings, loaded only by the pages that offer them. */
export const ai = loadOnce<AiChatApp>(() =>
	Promise.all([
		import('./contexts/ai-chat/module'),
		import('./contexts/ai-chat/infrastructure/gateways/mistral')
	]).then(([mod, mistral]) =>
		mod.aiChat({
			store: localAiKeyStore(),
			catalog: mistral.mistralModelCatalog(),
			clock,
			riding: () => rideInProgress,
			bus
		})
	)
);
/** Intervals.icu: loaded only by the pages that offer it, so no other page pulls in its code. */
export const integrations = loadOnce<IntegrationsApp>(() =>
	Promise.all([
		import('./contexts/integrations/module'),
		import('./contexts/integrations/infrastructure/gateways/intervals.http'),
		import('./contexts/integrations/infrastructure/repositories/connection.local'),
		import('./contexts/integrations/infrastructure/acl/upload-source'),
		import('./contexts/integrations/infrastructure/acl/fit-encoder'),
		import('./contexts/integrations/infrastructure/acl/outdoor-importer'),
		import('./contexts/integrations/infrastructure/acl/analysis-thresholds'),
		import('./contexts/integrations/infrastructure/acl/analysis-morning'),
		import('./contexts/persistence/infrastructure/repositories/training'),
		import('./contexts/persistence/infrastructure/repositories/analysis-jobs.idb'),
		import('./contexts/integrations/infrastructure/acl/upload-candidates'),
		import('./contexts/persistence/infrastructure/repositories/ride-session.idb')
	]).then(
		([
			mod,
			http,
			local,
			source,
			fit,
			importer,
			thresholds,
			morning,
			training,
			jobs,
			candidates,
			rides
		]) => {
			const encoder = fit.workerFitEncoder();
			return mod.integrations({
				gateway: http.intervalsGateway(),
				store: local.localConnectionStore(),
				ledger: local.localUploadLedger(),
				sources: source.uploadSourceReader({
					recordings: training.recordingRepository(),
					samples: jobs.recordingSamplesReader(),
					tracks
				}),
				encoder,
				state: local.localImportState(),
				status: local.localSyncStatus(),
				// Through Analysis's own query and command, so its range checks and events apply.
				morning: morning.analysisMorningReadings({
					newestDay: async () => (await application()).readNewestMorningDay(),
					record: async (inputs) => (await application()).recordMorningReadings(inputs)
				}),
				// Only what the cockpit recorded goes back; imports have no ride session.
				candidates: candidates.uploadCandidates({
					recordings: training.recordingRepository(),
					sessions: rides.rideSessionReader(),
					sports: encoder.sports
				}),
				// Composition first, so the background analysis holds during the whole history
				// import and then picks the new activities up once, as it does for a Strava archive.
				importer: importer.outdoorActivityImporter(async () => {
					await application();
					return (await outdoor()).openImportSession();
				}),
				planned: local.localPlannedStore(),
				// Through Analysis's own query and command, so its checks and events apply.
				thresholds: thresholds.analysisRideThresholds({
					readHistory: async (sport) => (await application()).readThresholdHistory(sport),
					readBodyWeight: async (at) => (await application()).readBodyWeightAt(at),
					record: async (input) => (await application()).recordThresholdEntry(input)
				}),
				pastWeights: {
					record: async (weights) => (await application()).recordPastWeights(weights)
				},
				weightImport: local.localWeightImport(),
				bus,
				clock,
				riding: () => rideInProgress
			});
		}
	)
);
/** True while a local import (a Strava archive or an Intervals.icu history run) stores files. */
let importRunning = false;
bus.on('ImportStarted', () => (importRunning = true));
bus.on('ImportFinished', () => (importRunning = false));
/**
 * Background Intervals.icu sync, which a saved key consents to (AGENTS.md rule 3). Loads the
 * integration only when a key is saved; never during a ride or another import, never offline.
 * The use case decides whether a run is due and keeps its outcome for the Settings panel.
 */
async function syncIntervals(force = false) {
	if (rideInProgress || importRunning || globalThis.navigator?.onLine === false) return;
	const local =
		await import('./contexts/integrations/infrastructure/repositories/connection.local');
	const linked = local.localConnectionStore().read();
	if (!linked.ok || !linked.value) return;
	await (await integrations()).sync({ force });
}
let intervalsSyncStarted = false;
/** Start the sync triggers once, in the browser: idle after start, online again, every 15 min. */
export function startIntervalsSync() {
	if (intervalsSyncStarted || typeof globalThis.addEventListener !== 'function') return;
	intervalsSyncStarted = true;
	const quietly = (force = false) =>
		void syncIntervals(force).catch((error: unknown) =>
			backgroundFailure(`Cannot sync with Intervals.icu: ${String(error)}`)
		);
	whenIdle(() => quietly(), 10_000);
	globalThis.addEventListener('online', () => quietly());
	setInterval(() => quietly(), 15 * 60_000);
	bus.on('IntervalsConnected', () => quietly(true));
}
/** Route pages and GPS sessions share one outdoor app and the cockpit's location gateway. */
export const outdoor = loadOnce<OutdoorApp>(() =>
	import('./contexts/outdoor/module').then((mod) =>
		mod.outdoor({
			gateway: locationGateway,
			processor: trackProcessor(),
			tracks,
			routes: routeRepository(recordStore('outdoor.routes')),
			importer: routeImporter(),
			strava: stravaImporter(),
			store: importedActivityStore(encodeTrack),
			newId: () => crypto.randomUUID(),
			bus,
			clock
		})
	)
);
