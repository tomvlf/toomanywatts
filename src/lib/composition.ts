import { recordStore, workoutStore } from './contexts/persistence/infrastructure/database';
import type { DevicesApp } from './contexts/devices/module';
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
	bus: EventBus;
	clock: ClockPort;
}
export const bus = new EventBus();
async function compose() {
	const modules = import.meta.glob<{ register(c: Container): void }>('./contexts/*/module.ts');
	const bindings: { repo?: WorkoutRepository } = {};
	const container: Container = {
		bus,
		clock: { now: Date.now },
		store: workoutStore(),
		bindWorkouts(repo) {
			bindings.repo = repo;
		}
	};
	for (const mod of await Promise.all(Object.values(modules).map((load) => load())))
		mod.register(container);
	if (!bindings.repo) throw Error('Missing workout repository');
	return { list: ListWorkouts(bindings.repo), get: GetWorkout(bindings.repo) };
}
let ready: ReturnType<typeof compose> | undefined;
export const application = () => (ready ??= compose());
let deviceApp: Promise<DevicesApp> | undefined;
export const devices = () =>
	(deviceApp ??= import('./contexts/devices/module').then((mod) =>
		mod.devices({ bus, store: recordStore('devices.saved') })
	));
