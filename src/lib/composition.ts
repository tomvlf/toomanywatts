import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import type { RecordingRepository } from './contexts/analysis/domain/ports';
import type { AnalysisRecordingQueries } from './contexts/analysis/module';
import type { DevicesApp } from './contexts/devices/module';
import type { GetCoachOverview } from './contexts/coaching/application/use-cases/GetCoachOverview';
import type { ReviewSession } from './contexts/coaching/application/use-cases/ReviewSession';
import { AdaptAfterMissedSessions } from './contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
import type { GeneratePlan } from './contexts/coaching/application/use-cases/GeneratePlan';
import { planInWorker } from './contexts/coaching/infrastructure/plan-in-worker';
import type { PlanRepository } from './contexts/coaching/domain/ports';
import type { RideSessionRepository } from './contexts/riding/domain/ports';
import type { SaveSession } from './contexts/riding/application/use-cases/SaveSession';
import { ListWorkouts } from './contexts/workouts/application/use-cases/ListWorkouts';
import { GetWorkout } from './contexts/workouts/application/use-cases/GetWorkout';
import { SaveWorkout } from './contexts/workouts/application/use-cases/SaveWorkout';
import type { WorkoutRepository } from './contexts/workouts/domain/ports';
import { EventBus } from './shared-kernel/events';
import { CheckLocation } from './contexts/outdoor/application/use-cases/CheckLocation';
import { locationGateway } from './contexts/devices/infrastructure/gateways/location';
import { gateway } from './contexts/ai-chat/infrastructure/gateways/llm-gateway';
import { SendMessage } from './contexts/ai-chat/application/use-cases/SendMessage';
import { analysisRecordingReader } from './contexts/coaching/infrastructure/acl/analysis-recording-reader';
import { analysisAdaptationEvidenceReader } from './contexts/coaching/infrastructure/acl/analysis-adaptation-evidence-reader';
import { workoutsCatalogReader } from './contexts/coaching/infrastructure/acl/workout-catalog-reader';
import { readWorkoutCatalog } from './contexts/workouts/application/queries/workout-catalog';
import { readActivity, readProgress } from './contexts/analysis/application/queries/progress';
import { defaultSport } from './shared-kernel/sports';
import { trackRepository } from './contexts/persistence/infrastructure/repositories/training';
import { sportId } from './shared-kernel/sports';
import { err, type Result } from './shared-kernel/types';
import type { Heatmap } from './contexts/analysis/application/dto';
/** Navigation hand-off between cockpit, activity, progress and heatmap, not a saved preference. */
export const selectedSport = { id: defaultSport };
/**
 * Project local tracks for one sport on demand. The page receives a bounded density grid,
 * not the individual routes; the worker belongs to this request even when decoding fails.
 */
export async function readHeatmap(sport: string): Promise<Result<Heatmap>> {
	try {
		const tracks = (await trackRepository().list()).filter(
			(track) => sportId(track.sport) === sport
		);
		const worker = new Worker(
			new URL('./contexts/analysis/infrastructure/workers/terrain.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		try {
			return await new Promise<Result<Heatmap>>((resolve) => {
				worker.onmessage = ({ data }: MessageEvent<Result<Heatmap>>) => resolve(data);
				worker.onerror = worker.onmessageerror = () => resolve(err('The terrain worker failed.'));
				// A gap prevents the terrain scan from inventing a climb between separate outings.
				worker.postMessage({ sport, points: tracks.flatMap((track) => [...track.points, null]) });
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
	/** Define the review and adaptation projections that may cross into Coaching. */
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
	/** Supply storage for session identities, distinct from the recording reader. */
	bindRideSessionRepository(repo: RideSessionRepository): void;
	/** Register the producer of SessionSaved without subscribing to it. */
	bindSaveSession(factory: typeof SaveSession): void;
	/** Register the post-save consumer; composition attaches it once per application. */
	bindReviewSession(factory: typeof ReviewSession): void;
	bus: EventBus;
	clock: ClockPort;
}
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
		planRepository?: PlanRepository;
		coachOverview?: typeof GetCoachOverview;
		adaptAfterMissedSessions?: typeof AdaptAfterMissedSessions;
		generatePlan?: typeof GeneratePlan;
		recordingRepository?: RecordingRepository;
		analysisRecordingQueries?: AnalysisRecordingQueries;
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
		/** Let Analysis define what Coaching can read rather than handing it raw recordings. */
		bindAnalysisRecordingQueries(queries) {
			bindings.analysisRecordingQueries = queries;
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
	if (!bindings.planRepository) throw Error('Missing coaching plan repository');
	if (!bindings.coachOverview) throw Error('Missing coaching overview use case');
	if (!bindings.adaptAfterMissedSessions)
		throw Error('Missing coaching missed-session adaptation use case');
	if (!bindings.generatePlan) throw Error('Missing coaching plan generation use case');
	if (!bindings.recordingRepository) throw Error('Missing Analysis recording repository');
	if (!bindings.analysisRecordingQueries) throw Error('Missing Analysis recording queries');
	if (!bindings.rideSessionRepository) throw Error('Missing ride session repository');
	if (!bindings.saveSession) throw Error('Missing ride session save use case');
	if (!bindings.reviewSession) throw Error('Missing coaching session review use case');
	// Coaching receives only Analysis and Workouts application query projections.
	const adaptationEvidenceQuery =
		bindings.analysisRecordingQueries.readCoachingAdaptationEvidence(bindings.recordingRepository);
	const adaptationEvidenceReader = analysisAdaptationEvidenceReader(adaptationEvidenceQuery);
	const workoutCatalog = workoutsCatalogReader(readWorkoutCatalog(bindings.repo));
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
	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo),
		saveWorkout: SaveWorkout(bindings.repo, bus),
		progress: readProgress(bindings.recordingRepository),
		activity: readActivity(bindings.recordingRepository),
		coachOverview: bindings.coachOverview(bindings.planRepository, container.clock, bus),
		generatePlan: bindings.generatePlan(
			bindings.planRepository,
			workoutCatalog,
			container.clock,
			bus,
			undefined,
			planInWorker
		),
		adaptAfterMissedSessions: (input: Parameters<typeof adapt>[0]) => adapt(input),
		readRecordingForCoaching: bindings.analysisRecordingQueries.readRecordingForCoaching(
			bindings.recordingRepository
		),
		readCoachingAdaptationEvidence: adaptationEvidenceQuery,
		saveSession: bindings.saveSession(bindings.rideSessionRepository, bus)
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
