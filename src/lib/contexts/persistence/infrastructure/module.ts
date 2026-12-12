import type { Container } from '$lib/composition';
import { planRepository } from './repositories/plan.idb';
import { rideSessionRepository } from './repositories/ride-session.idb';

export function register(container: Container): void {
	container.bindPlanRepository(planRepository());
	container.bindRideSessionRepository(rideSessionRepository());
}
