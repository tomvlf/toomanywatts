// SPDX-License-Identifier: Apache-2.0
/**
 * The shared rule for which steps of a workout are intervals and what each is called, published
 * so the activity page and the ride cockpit name a step the same way. Pure: no ports.
 */
export { stepRoles } from '../../domain/workout-steps';
export type { StepKind, StepRole } from '../../domain/workout-steps';
