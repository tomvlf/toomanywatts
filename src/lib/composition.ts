import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import type { DevicesApp } from './contexts/devices/module';
import type { GetCoachOverview } from './contexts/coaching/application/use-cases/GetCoachOverview';
import type { PlanRepository } from './contexts/coaching/domain/ports';
import type { RideSessionRepository } from './contexts/riding/domain/ports';
import type { SaveSession } from './contexts/riding/application/use-cases/SaveSession';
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
	bindRideSessionRepository(repo: RideSessionRepository): void;
	bindSaveSession(factory: typeof SaveSession): void;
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
		rideSessionRepository?: RideSessionRepository;
		saveSession?: typeof SaveSession;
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
		bindRideSessionRepository(repo) {
			bindings.rideSessionRepository = repo;
		},
		bindSaveSession(factory) {
			bindings.saveSession = factory;
		}
	};
	for (const mod of await Promise.all(Object.values(modules).map((load) => load())))
		mod.register(container);
	if (!bindings.repo) throw Error('Missing workout repository');
	if (!bindings.planRepository) throw Error('Missing coaching plan repository');
	if (!bindings.coachOverview) throw Error('Missing coaching overview use case');
	if (!bindings.rideSessionRepository) throw Error('Missing ride session repository');
	if (!bindings.saveSession) throw Error('Missing ride session save use case');
	return {
		list: ListWorkouts(bindings.repo),
		get: GetWorkout(bindings.repo),
		coachOverview: bindings.coachOverview(bindings.planRepository, container.clock, bus),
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
