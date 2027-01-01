// SPDX-License-Identifier: Apache-2.0
/**
 * @file The list of parts that must be present before the app can start. Each context hands in its parts
 * here; if one is missing, the app says which, instead of failing later on some page.
 */

import type {
	AnalysisJobRepository,
	AnalysisSettled,
	AthleteClimbRepository,
	ClimbRepository,
	ClimbWishRepository,
	HeatmapOverviewRepository,
	MorningReadingRepository,
	NamedClimbAttemptRepository,
	RecordingAnalysisWriter,
	RecordingCoverageRepository,
	RecordingRepository,
	RecordingSamplesReader,
	SessionEffortWriter,
	ThresholdHistoryRepository,
	TypedSwimWriter,
	WellnessRepository
} from '../contexts/analysis/domain/ports';
import type { AnalysisRecordingQueries, AnalysisTerrainQueries } from '../contexts/analysis/module';
import { AdaptAfterMissedSessions } from '../contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
import type { EvaluateGoalWarnings } from '../contexts/coaching/application/use-cases/EvaluateGoalWarnings';
import type { GeneratePlan } from '../contexts/coaching/application/use-cases/GeneratePlan';
import type { GetCoachOverview } from '../contexts/coaching/application/use-cases/GetCoachOverview';
import type { PreviewPlan } from '../contexts/coaching/application/use-cases/PreviewPlan';
import type { RefreshPlanEvidence } from '../contexts/coaching/application/use-cases/RefreshPlanEvidence';
import type { ReplanFutureWeeks } from '../contexts/coaching/application/use-cases/ReplanFutureWeeks';
import type { ResetCoachingPlan } from '../contexts/coaching/application/use-cases/ResetCoachingPlan';
import type { ReviewSession } from '../contexts/coaching/application/use-cases/ReviewSession';
import type { PlanRepository } from '../contexts/coaching/domain/ports';
import { workoutStore } from '../contexts/persistence/infrastructure/database';
import type { SaveSession } from '../contexts/riding/application/use-cases/SaveSession';
import type { RideSessionRepository } from '../contexts/riding/domain/ports';
import type { WorkoutLibrary, WorkoutRepository } from '../contexts/workouts/domain/ports';
import { EventBus } from '../shared-kernel/events';
import type { ClockPort } from '../shared-kernel/types';
import { bus, clock } from './shared';

/** Registration surface for context modules. Pages consume bound operations, not this container. */
export interface Container {
	/** Storage for the athlete's workouts. */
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
	/** Supply the command that throws the plan away, so that a new one can be made. */
	bindResetCoachingPlan(factory: typeof ResetCoachingPlan): void;
	/** Supply the command that shows a plan before it is saved. */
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
	/** The message board on which parts announce what happened. */
	bus: EventBus;
	/** The current time. */
	clock: ClockPort;
}
/**
 * The stores behind the athlete's own inputs: wellness, recording coverage, session RPE and
 * dated thresholds.
 */
export type AthleteInputRepositories = Readonly<{
	/** Morning answers on sleep, fatigue, stress and soreness. */
	wellness: WellnessRepository;
	/** From which day on all activities are on this device. */
	coverage: RecordingCoverageRepository;
	/** How heavy the athlete says an activity felt. */
	effort: SessionEffortWriter;
	typedSwims: TypedSwimWriter;
	/** Dated threshold calibrations entered on Athlete. */
	thresholds: ThresholdHistoryRepository;
	/** Overnight readings per local day from a connected service. */
	morning: MorningReadingRepository;
}>;
/** Background analysis storage behind Analysis ports, supplied by Persistence. */
export type AnalysisJobRepositories = Readonly<{
	/** What still has to be analysed. */
	jobs: AnalysisJobRepository;
	/** Saves the result of an analysis in one go, or not at all. */
	writer: RecordingAnalysisWriter;
	/** Samples live apart from recording rows; only analysis reads them. */
	samples: RecordingSamplesReader;
	/** Lets a start with nothing new skip comparing every activity with its jobs. */
	settled?: AnalysisSettled;
}>;
/** Terrain storage behind Analysis ports, supplied by Persistence. */
export type TerrainRepositories = Readonly<{
	/** The climbs found in the athlete's own rides. */
	climbs: ClimbRepository;
	/** The athlete's rides over well-known climbs. */
	namedAttempts: NamedClimbAttemptRepository;
	/** Climbs the athlete named on this device; the named job matches them like the catalog. */
	athleteClimbs: AthleteClimbRepository;
	/** The climbs marked "Want to ride". */
	climbWishes: ClimbWishRepository;
	/** The drawn heatmap of all rides. */
	heatmapOverviews: HeatmapOverviewRepository;
	/** What earlier versions stored for the heatmap; there is nothing left to do but empty it. */
	oldHeatmaps: Pick<HeatmapOverviewRepository, 'clear'>;
}>;
/** What every context registered: the factories and repositories the application is built from. */
export type Bindings = Readonly<{
	/** The athlete's workouts. */
	repo: WorkoutRepository;
	/** The workouts that ship with the app. */
	workoutLibrary: WorkoutLibrary;
	/** The training plan and its history. */
	planRepository: PlanRepository;
	/** Reads the plan together with the coach's decision for today. */
	coachOverview: typeof GetCoachOverview;
	/** Changes the plan after missed sessions, once the athlete agrees. */
	adaptAfterMissedSessions: typeof AdaptAfterMissedSessions;
	/** Makes a plan without an event. */
	generatePlan: typeof GeneratePlan;
	/** Throws the plan away. */
	resetCoachingPlan: typeof ResetCoachingPlan;
	/** Shows a plan before it is saved. */
	previewPlan: typeof PreviewPlan;
	/** Reads the training history again into the plan. */
	refreshPlanEvidence: typeof RefreshPlanEvidence;
	/** Recalculates the weeks to come. */
	replanFutureWeeks: typeof ReplanFutureWeeks;
	/** Checks a goal plan and only warns; it changes nothing. */
	evaluateGoalWarnings: typeof EvaluateGoalWarnings;
	/** The analysed activities. */
	recordingRepository: RecordingRepository;
	/** What the athlete filled in about themselves. */
	athleteInputs: AthleteInputRepositories;
	/** Climbs and the heatmap. */
	terrain: TerrainRepositories;
	/** The background analysis. */
	analysisJobs: AnalysisJobRepositories;
	/** What the coach may read of activities. */
	analysisRecordingQueries: AnalysisRecordingQueries;
	/** What the coach and the AI may read of climbs. */
	analysisTerrainQueries: AnalysisTerrainQueries;
	/** The rides recorded with this app. */
	rideSessionRepository: RideSessionRepository;
	/** Saves a recorded ride. */
	saveSession: typeof SaveSession;
	/** Compares a finished ride with what was planned. */
	reviewSession: typeof ReviewSession;
}>;
/** What to report when a context registered nothing under a name. */
const MISSING: Readonly<Record<keyof Bindings, string>> = {
	repo: 'Missing workout repository',
	workoutLibrary: 'Missing workout library',
	planRepository: 'Missing coaching plan repository',
	coachOverview: 'Missing coaching overview use case',
	adaptAfterMissedSessions: 'Missing coaching missed-session adaptation use case',
	generatePlan: 'Missing coaching plan generation use case',
	resetCoachingPlan: 'Missing coaching plan reset use case',
	previewPlan: 'Missing coaching plan preview use case',
	refreshPlanEvidence: 'Missing coaching evidence refresh use case',
	replanFutureWeeks: 'Missing coaching replanning use case',
	evaluateGoalWarnings: 'Missing goal warning evaluation use case',
	recordingRepository: 'Missing Analysis recording repository',
	athleteInputs: 'Missing athlete input repositories',
	terrain: 'Missing terrain repositories',
	analysisJobs: 'Missing analysis job repositories',
	analysisRecordingQueries: 'Missing Analysis recording queries',
	analysisTerrainQueries: 'Missing Analysis terrain queries',
	rideSessionRepository: 'Missing ride session repository',
	saveSession: 'Missing ride session save use case',
	reviewSession: 'Missing coaching session review use case'
};

/**
 * Discover the context entry points and collect what they register. Registration order is not
 * a dependency order: only assemble cross-context flows after every module ran.
 */
export async function registerContexts(): Promise<Bindings> {
	const modules = import.meta.glob<{ register(c: Container): void }>('../contexts/*/module.ts');
	const bindings: { -readonly [K in keyof Bindings]?: Bindings[K] } = {};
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
		/** Connects the action that removes the plan and starts over. */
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
		/** Keep detected climb rows behind Analysis ports. */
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
	// A missing provider must fail startup, not look like no data.
	for (const [name, message] of Object.entries(MISSING))
		if (!bindings[name as keyof Bindings]) throw Error(message);
	return bindings as Bindings;
}
