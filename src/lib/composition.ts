import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import type { RecordingRepository } from './contexts/analysis/domain/ports';
import type { AnalysisRecordingQueries } from './contexts/analysis/module';
import type { DevicesApp } from './contexts/devices/module';
import type { GetCoachOverview } from './contexts/coaching/application/use-cases/GetCoachOverview';
import type { PlanRepository } from './contexts/coaching/domain/ports';
import { ListWorkouts } from './contexts/workouts/application/use-cases/ListWorkouts';
import { GetWorkout } from './contexts/workouts/application/use-cases/GetWorkout';
import type { WorkoutRepository } from './contexts/workouts/domain/ports';
import { EventBus } from './shared-kernel/events';
import { CheckLocation } from './contexts/outdoor/application/use-cases/CheckLocation';
import { locationGateway } from './contexts/devices/infrastructure/gateways/location';
import { gateway } from './contexts/ai-chat/infrastructure/gateways/llm-gateway';
import { SendMessage } from './contexts/ai-chat/application/use-cases/SendMessage';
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
		}
	};
	for (const mod of await Promise.all(Object.values(modules).map((load) => load())))
		mod.register(container);
	if (!bindings.repo) throw Error('Missing workout repository');
	if (!bindings.planRepository) throw Error('Missing coaching plan repository');
	if (!bindings.coachOverview) throw Error('Missing coaching overview use case');
	if (!bindings.recordingRepository) throw Error('Missing Analysis recording repository');
	if (!bindings.analysisRecordingQueries) throw Error('Missing Analysis recording queries');
	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo),
		coachOverview: bindings.coachOverview(bindings.planRepository, container.clock, bus),
		readRecordingForCoaching: bindings.analysisRecordingQueries.readRecordingForCoaching(
			bindings.recordingRepository
		),
		readCoachingAdaptationEvidence:
			bindings.analysisRecordingQueries.readCoachingAdaptationEvidence(
				bindings.recordingRepository
			)
	};
}
let ready: ReturnType<typeof compose> | undefined;
export const application = () => (ready ??= compose());
let deviceApp: Promise<DevicesApp> | undefined;
export const devices = () =>
	(deviceApp ??= import('./contexts/devices/module').then((mod) =>
		mod.devices({ bus, store: recordStore('devices.saved') })
	));
