import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import type { RecordingRepository } from './contexts/analysis/domain/ports';
import type { AnalysisRecordingQueries } from './contexts/analysis/module';
import type { DevicesApp } from './contexts/devices/module';
import type { GetCoachOverview } from './contexts/coaching/application/use-cases/GetCoachOverview';
import type { ReviewSession } from './contexts/coaching/application/use-cases/ReviewSession';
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
import { readActivity, readProgress } from './contexts/analysis/application/queries/progress';
import { defaultSport } from './shared-kernel/sports';
import { trackRepository } from './contexts/persistence/infrastructure/repositories/training';
import { sportId } from './shared-kernel/sports';
import { err, type Result } from './shared-kernel/types';
import type { Heatmap } from './contexts/analysis/application/dto';
export const selectedSport = { id: defaultSport };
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
				worker.postMessage({ sport, points: tracks.flatMap((track) => [...track.points, null]) });
			});
		} finally {
			worker.terminate();
		}
	} catch (reason) {
		return err(`Cannot load tracks: ${String(reason)}`);
	}
}
export const locate = CheckLocation(locationGateway);
export const send = SendMessage(gateway);
import type { ClockPort } from './shared-kernel/types';
export interface Container {
	store: ReturnType<typeof workoutStore>;
	bindWorkouts(repo: WorkoutRepository): void;
	bindPlanRepository(repo: PlanRepository): void;
	bindCoachOverview(factory: typeof GetCoachOverview): void;
	bindRecordingRepository(repo: RecordingRepository): void;
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
	bindRideSessionRepository(repo: RideSessionRepository): void;
	bindSaveSession(factory: typeof SaveSession): void;
	bindReviewSession(factory: typeof ReviewSession): void;
	bus: EventBus;
	clock: ClockPort;
}
export const bus = new EventBus();
async function compose() {
	const modules = import.meta.glob<{ register(c: Container): void }>('./contexts/*/module.ts');
	const bindings: {
		repo?: WorkoutRepository;
		planRepository?: PlanRepository;
		coachOverview?: typeof GetCoachOverview;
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
		bindWorkouts(repo) {
			bindings.repo = repo;
		},
		bindPlanRepository(repo) {
			bindings.planRepository = repo;
		},
		bindCoachOverview(factory) {
			bindings.coachOverview = factory;
		},
		bindRecordingRepository(repo) {
			bindings.recordingRepository = repo;
		},
		bindAnalysisRecordingQueries(queries) {
			bindings.analysisRecordingQueries = queries;
		},
		bindRideSessionRepository(repo) {
			bindings.rideSessionRepository = repo;
		},
		bindSaveSession(factory) {
			bindings.saveSession = factory;
		},
		bindReviewSession(factory) {
			bindings.reviewSession = factory;
		}
	};
	for (const mod of await Promise.all(Object.values(modules).map((load) => load())))
		mod.register(container);
	if (!bindings.repo) throw Error('Missing workout repository');
	if (!bindings.planRepository) throw Error('Missing coaching plan repository');
	if (!bindings.coachOverview) throw Error('Missing coaching overview use case');
	if (!bindings.recordingRepository) throw Error('Missing Analysis recording repository');
	if (!bindings.analysisRecordingQueries) throw Error('Missing Analysis recording queries');
	if (!bindings.rideSessionRepository) throw Error('Missing ride session repository');
	if (!bindings.saveSession) throw Error('Missing ride session save use case');
	if (!bindings.reviewSession) throw Error('Missing coaching session review use case');
	bindings.reviewSession(
		bindings.planRepository,
		analysisRecordingReader(
			bindings.analysisRecordingQueries.readRecordingForCoaching(bindings.recordingRepository)
		),
		container.clock,
		bus,
		(message) => bus.emit('pwa:error', `Coaching review failed: ${message}`)
	);
	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo),
		saveWorkout: SaveWorkout(bindings.repo, bus),
		progress: readProgress(bindings.recordingRepository),
		activity: readActivity(bindings.recordingRepository),
		coachOverview: bindings.coachOverview(bindings.planRepository, container.clock, bus),
		readRecordingForCoaching: bindings.analysisRecordingQueries.readRecordingForCoaching(
			bindings.recordingRepository
		),
		readCoachingAdaptationEvidence:
			bindings.analysisRecordingQueries.readCoachingAdaptationEvidence(
				bindings.recordingRepository
			),
		saveSession: bindings.saveSession(bindings.rideSessionRepository, bus)
	};
}
let ready: ReturnType<typeof compose> | undefined;
export const application = () => (ready ??= compose());
let deviceApp: Promise<DevicesApp> | undefined;
export const devices = () =>
	(deviceApp ??= import('./contexts/devices/module').then((mod) =>
		mod.devices({ bus, store: recordStore('devices.saved') })
	));
