import type { Container } from '$lib/composition';
import { planRepository } from './repositories/plan.idb';

export function register(container: Container): void {
	container.bindPlanRepository(planRepository());
}
