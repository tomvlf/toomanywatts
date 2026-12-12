// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
import { planRepository } from './repositories/plan.idb';
import { recordingRepository } from './repositories/training';
import { rideSessionRepository } from './repositories/ride-session.idb';

/** Supply composition with the IndexedDB adapters used by coaching, analysis and riding. */
export function register(container: Container): void {
	container.bindPlanRepository(planRepository());
	container.bindRecordingRepository(recordingRepository());
	container.bindRideSessionRepository(rideSessionRepository());
}
