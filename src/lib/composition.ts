// SPDX-License-Identifier: Apache-2.0
import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import type {
	RecordingCoverageRepository,
	RecordingRepository,
	SessionEffortWriter,
	WellnessRepository,
	ClimbRepository,
	SegmentRepository,
	HeatmapRepository
} from './contexts/analysis/domain/ports';
import {
	RecordWellnessCheckIn,
	type WellnessAnswers
} from './contexts/analysis/application/use-cases/monitoring/RecordWellnessCheckIn';
import { DeclareRecordingCoverage } from './contexts/analysis/application/use-cases/monitoring/DeclareRecordingCoverage';
import { RateSessionEffort } from './contexts/analysis/application/use-cases/monitoring/RateSessionEffort';
import type { AnalysisRecordingQueries, AnalysisTerrainQueries } from './contexts/analysis/module';
import type { DevicesApp } from './contexts/devices/module';
import type { GetCoachOverview } from './contexts/coaching/application/use-cases/GetCoachOverview';
import type { ReviewSession } from './contexts/coaching/application/use-cases/ReviewSession';
import { AdaptAfterMissedSessions } from './contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
import type { GeneratePlan } from './contexts/coaching/application/use-cases/GeneratePlan';
import type { GeneratePlanInput } from './contexts/coaching/application/dto';
import { planInWorker } from './contexts/coaching/infrastructure/plan-in-worker';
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
import { gateway } from './contexts/ai-chat/infrastructure/gateways/llm-gateway';
import { SendMessage } from './contexts/ai-chat/application/use-cases/SendMessage';
import { analysisRecordingReader } from './contexts/coaching/infrastructure/acl/analysis-recording-reader';
import { analysisAdaptationEvidenceReader } from './contexts/coaching/infrastructure/acl/analysis-adaptation-evidence-reader';
import { analysisPlanningHistoryReader } from './contexts/coaching/infrastructure/acl/analysis-planning-history-reader';
import { withPlanningEvidence } from './contexts/coaching/application/queries/planning-history';
import { workoutsCatalogReader } from './contexts/coaching/infrastructure/acl/workout-catalog-reader';
import { readWorkoutCatalog } from './contexts/workouts/application/queries/workout-catalog';
import { readActivity, readProgress } from './contexts/analysis/application/queries/progress';
import { exportClimbsCsv } from './contexts/analysis/application/queries/export-climbs-csv';
import { AnalyzeTrackTerrain } from './contexts/analysis/application/use-cases/terrain/AnalyzeTrackTerrain';
import { GetHeatmap, RebuildHeatmap } from './contexts/analysis/application/use-cases/terrain/GetHeatmap';
import { terrainInWorker } from './contexts/analysis/infrastructure/terrain-in-worker';
import { buildHeatmapInWorker } from './contexts/analysis/infrastructure/heatmap-in-worker';
import { GetTrack } from './contexts/outdoor/application/use-cases/GetTrack';
import { defaultSport } from './shared-kernel/sports';
import { trackRepository } from './contexts/outdoor/infrastructure/repositories/tracks.idb';
import { routeRepository } from './contexts/outdoor/infrastructure/repositories/routes.idb';
import { routeImporter } from './contexts/outdoor/infrastructure/acl/gpx';
import { trackProcessor } from './contexts/outdoor/infrastructure/gateways/track-processor';
import type { OutdoorApp } from './contexts/outdoor/module';
import { sportId } from './shared-kernel/sports';
import { err, ok, type ID, type Result } from './shared-kernel/types';
import type { Heatmap } from './contexts/analysis/application/dto';
/** Navigation hand-off between cockpit, activity, progress and heatmap, not a saved preference. */
export const selectedSport = { id: defaultSport };
/**
 * Project local tracks for one sport on demand. The page receives a bounded density grid,
 * not the individual routes; the worker belongs to this request even when decoding fails.
 */
export async function readHeatmap(sport: string): Promise<Result<Heatmap>> {
	try {
		const tracks = (await trackRepository(recordStore('outdoor.tracks')).list()).filter(
			(track) => sportId(track.sport) === sport
		);
		// Flatten segments per track; a null keeps the terrain scan from inventing a climb
		// between separate outings. Reads upgrade legacy rows, so segments always exist.
		const points = tracks.flatMap((track) => [
			...track.segments.flatMap((segment) => segment.points),
			null
		]);
		const worker = new Worker(
			new URL('./contexts/analysis/infrastructure/workers/terrain.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		try {
			return await new Promise<Result<Heatmap>>((resolve) => {
				worker.onmessage = ({ data }: MessageEvent<Result<Heatmap>>) => resolve(data);
				worker.onerror = worker.onmessageerror = () => resolve(err('The terrain worker failed.'));
				// A gap prevents the terrain scan from inventing a climb between separate outings.
				worker.postMessage({ kind: 'heatmap', sport, points });
			});
		} finally {
			worker.terminate();
		}
	} catch (reason) {
		return err(`Cannot load tracks: ${String(reason)}`);
	}
}
/** One-shot route check; binding the gateway does not request location permission. */
export const locate = CheckLocation(locationGateway);
/** Expose advisory text streaming without giving the chat panel any repository writes. */
export const send = SendMessage(gateway);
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
	/** Expose completed recordings to Analysis without coupling it to a database implementation. */
	bindRecordingRepository(repo: RecordingRepository): void;
	/** Supply athlete-reported wellness, coverage and session effort storage. */
	bindAthleteInputRepositories(repos: AthleteInputRepositories): void;
	/** Supply the terrain rows Analysis detects from saved tracks. */
	bindTerrainRepositories(repos: TerrainRepositories): void;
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
export type AthleteInputRepositories = Readonly<{
	wellness: WellnessRepository;
	coverage: RecordingCoverageRepository;
	effort: SessionEffortWriter;
}>;
/** Terrain storage behind Analysis ports, supplied by Persistence. */
export type TerrainRepositories = Readonly<{
	climbs: ClimbRepository;
	segments: SegmentRepository;
	heatmap: HeatmapRepository;
}>;
/** Shared across lazy entry points so cockpit events reach the already registered review listener. */
export const bus = new EventBus();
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
		recordingRepository?: RecordingRepository;
		athleteInputs?: AthleteInputRepositories;
		terrain?: TerrainRepositories;
		analysisRecordingQueries?: AnalysisRecordingQueries;
		analysisTerrainQueries?: AnalysisTerrainQueries;
		rideSessionRepository?: RideSessionRepository;
		saveSession?: typeof SaveSession;
		reviewSession?: typeof ReviewSession;
	} = {};
	const container: Container = {
		bus,
		clock: { now: Date.now },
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
	if (!bindings.recordingRepository) throw Error('Missing Analysis recording repository');
	if (!bindings.athleteInputs) throw Error('Missing athlete input repositories');
	if (!bindings.terrain) throw Error('Missing terrain repositories');
	if (!bindings.analysisRecordingQueries) throw Error('Missing Analysis recording queries');
	if (!bindings.analysisTerrainQueries) throw Error('Missing Analysis terrain queries');
	if (!bindings.rideSessionRepository) throw Error('Missing ride session repository');
	if (!bindings.saveSession) throw Error('Missing ride session save use case');
	if (!bindings.reviewSession) throw Error('Missing coaching session review use case');
	// Coaching receives only Analysis and Workouts application query projections.
	const adaptationEvidenceQuery = bindings.analysisRecordingQueries.readCoachingAdaptationEvidence(
		bindings.recordingRepository,
		bindings.athleteInputs
	);
	const adaptationEvidenceReader = analysisAdaptationEvidenceReader(adaptationEvidenceQuery);
	const planningHistory = analysisPlanningHistoryReader(
		bindings.analysisRecordingQueries.readCoachingPlanningHistory(bindings.recordingRepository)
	);
	const workoutCatalog = workoutsCatalogReader(
		readWorkoutCatalog(bindings.repo, bindings.workoutLibrary)
	);
	const adapt = bindings.adaptAfterMissedSessions(
		bindings.planRepository,
		adaptationEvidenceReader,
		workoutCatalog,
		container.clock,
		bus
	);
	// Review follows a committed save. A failed review is surfaced separately, not a failed save.
	bindings.reviewSession(
		bindings.planRepository,
		analysisRecordingReader(
			bindings.analysisRecordingQueries.readRecordingForCoaching(bindings.recordingRepository)
		),
		container.clock,
		bus,
		(message) => bus.emit('pwa:error', `Coaching review failed: ${message}`),
		async (review) => {
			try {
				const result = await adapt({ planId: review.planId, missedSessionIds: [] }, review.id);
				if (!result.ok) bus.emit('pwa:error', `Automatic coaching check failed: ${result.error}`);
			} catch (error) {
				bus.emit('pwa:error', `Automatic coaching check failed: ${String(error)}`);
			}
		}
	);
	const planRepository = bindings.planRepository;
	const generate = bindings.generatePlan(
		bindings.planRepository,
		workoutCatalog,
		container.clock,
		bus,
		undefined,
		planInWorker
	);
	/**
	 * Recheck the newest plan after the athlete adds evidence. A failed check is
	 * reported separately so the saved input is never presented as lost.
	 */
	const recheck = async (evidenceId: ID, explanation: string) => {
		try {
			const latest = await planRepository.getLatest();
			if (!latest.ok) throw Error(latest.error);
			if (!latest.value) return;
			const result = await adapt(
				{ planId: latest.value.id, missedSessionIds: [] },
				{ evidenceId, explanation }
			);
			if (!result.ok) throw Error(result.error);
		} catch (error) {
			bus.emit(
				'pwa:error',
				`Automatic coaching check failed: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	};
	// Terrain analysis runs off the ride path: TrackSaved schedules it, pages can request it.
	const terrain = bindings.terrain;
	const analyzeTerrain = AnalyzeTrackTerrain({
		readTrack: GetTrack(trackRepository(recordStore('outdoor.tracks'))),
		climbs: terrain.climbs,
		segments: terrain.segments,
		compute: terrainInWorker
	});
	// A failed analysis is reported, never presented as stored climbs.
	bus.on('TrackSaved', ({ id }) => {
		void analyzeTerrain(id).then((result) => {
			if (!result.ok) bus.emit('pwa:error', `Terrain analysis failed: ${result.error}`);
		});
	});
	const readClimbs = bindings.analysisTerrainQueries.readClimbs(terrain.climbs);
	const readSegments = bindings.analysisTerrainQueries.readSegments(terrain.segments);
	const readSegmentHistory = bindings.analysisTerrainQueries.readSegmentHistory(terrain.segments);
	// Heat cells read saved tracks through Outdoor's reader, stream to the worker and
	// cache locally; a changed track set invalidates through the input hash alone.
	const getHeatmap = GetHeatmap({
		readTracks: async () => trackRepository(recordStore('outdoor.tracks')).list(),
		cache: terrain.heatmap,
		compute: buildHeatmapInWorker,
		clock: container.clock
	});
	const rebuildHeatmap = RebuildHeatmap({ cache: terrain.heatmap, build: getHeatmap });
	const { wellness, coverage, effort } = bindings.athleteInputs;
	const recordWellness = RecordWellnessCheckIn(wellness, container.clock, bus);
	const declareCoverage = DeclareRecordingCoverage(coverage, container.clock, bus);
	const rateEffort = RateSessionEffort(bindings.recordingRepository, effort, bus);
	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo, undefined, bindings.workoutLibrary),
		listCatalog: ListCatalog(bindings.repo, bindings.workoutLibrary),
		saveWorkout: SaveWorkout(bindings.repo, bus),
		progress: readProgress(bindings.recordingRepository),
		activity: readActivity(bindings.recordingRepository),
		coachOverview: bindings.coachOverview(bindings.planRepository, container.clock, bus),
		/**
		 * Read the athlete's saved history at submit time, so a stale page can never
		 * plant outdated evidence into a plan. An unreadable history blocks generation
		 * rather than silently planning as if none existed.
		 */
		generatePlan: async (input: GeneratePlanInput) => {
			const history = await planningHistory.get();
			if (!history.ok) return err(`Cannot read your saved training history. ${history.error}`);
			return generate(withPlanningEvidence(input, history.value));
		},
		readPlanningEvidence: () => planningHistory.get(),
		adaptAfterMissedSessions: (input: Parameters<typeof adapt>[0]) => adapt(input),
		readRecordingForCoaching: bindings.analysisRecordingQueries.readRecordingForCoaching(
			bindings.recordingRepository
		),
		readCoachingAdaptationEvidence: adaptationEvidenceQuery,
		saveSession: bindings.saveSession(bindings.rideSessionRepository, bus),
		/** One track's terrain: climbs, recurring segments and their local history. */
		analyzeTerrain,
		readClimbs,
		readSegments,
		readSegmentHistory,
		exportClimbsCsv: exportClimbsCsv(terrain.climbs),
		/** All saved tracks of one sport as heat cells, computed off the main thread. */
		getHeatmap,
		rebuildHeatmap,
		/** Today's check-in and the coverage declaration, for prefilling the Coach inputs. */
		readAthleteInputs: async () => {
			try {
				const today = new Date(container.clock.now()).toISOString().slice(0, 10);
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
// Cache the in-flight promise, not just its result: parallel route loads must not subscribe twice.
let ready: ReturnType<typeof compose> | undefined;
/** Resolve the page-facing operations once per loaded SPA. */
export const application = () => (ready ??= compose());
let deviceApp: Promise<DevicesApp> | undefined;
/** Settings and the cockpit share one set of connections, loaded only when needed. */
export const devices = () =>
	(deviceApp ??= import('./contexts/devices/module').then((mod) =>
		mod.devices({ bus, store: recordStore('devices.saved') })
	));
let outdoorApp: Promise<OutdoorApp> | undefined;
/** Route pages and GPS sessions share one outdoor app and the cockpit's location gateway. */
export const outdoor = () =>
	(outdoorApp ??= import('./contexts/outdoor/module').then((mod) =>
		mod.outdoor({
			gateway: locationGateway,
			processor: trackProcessor(),
			tracks: trackRepository(recordStore('outdoor.tracks')),
			routes: routeRepository(recordStore('outdoor.routes')),
			importer: routeImporter(),
			bus,
			clock: { now: Date.now }
		})
	));
