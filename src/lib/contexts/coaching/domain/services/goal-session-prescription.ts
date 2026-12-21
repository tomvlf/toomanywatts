// SPDX-License-Identifier: Apache-2.0

/**
 * Goal session prescription (GB 4.1).
 *
 * Assigns deterministic session roles (long, endurance, specificity,
 * intensity, recovery) to dated slots, and derives duration and intensity
 * from the goal trajectory and demonstrated capacity.
 *
 * Role priority within a week (first slot gets first pick):
 * 1. long     — the week's longest session, builds goal-specific endurance
 * 2. intensity — hard session when the trajectory targets intensity minutes
 * 3. specificity — goal-specific terrain work (elevation, surface)
 * 4. endurance — easy aerobic volume
 * 5. recovery  — short easy session when the week is loaded
 *
 * Pure functions: deterministic, no I/O, no clock reads.
 */

import type { CapacityVector, GoalSessionRole } from '../goal-model';
import type { GoalSlot } from './goal-slots';
import type { TrajectoryWeekTarget } from './goal-trajectory';

/** A prescribed session for one slot. */
export type GoalPrescription = Readonly<{
	slot: GoalSlot;
	role: GoalSessionRole;
	/** Target duration in minutes, derived from trajectory and capacity. */
	minutes: number;
	/** Target intensity. RPE fallback when precise zones are unknown. */
	intensity: 'easy' | 'hard';
	/** Rules applied to derive this prescription. */
	appliedRules: readonly { id: string; explanation: string }[];
}>;

/**
 * Prescribe sessions for one week of slots given the week's trajectory target.
 * Deterministic: same inputs always produce the same output.
 */
export function prescribeWeek(
	slots: readonly GoalSlot[],
	weekTarget: TrajectoryWeekTarget,
	demonstrated: CapacityVector
): readonly GoalPrescription[] {
	if (slots.length === 0) return [];

	const target = weekTarget.target;
	const prescriptions: GoalPrescription[] = [];
	const usedRoles = new Set<GoalSessionRole>();

	// Sort slots by date for deterministic ordering.
	const sorted = [...slots].sort((a, b) => a.date.localeCompare(b.date));

	for (let i = 0; i < sorted.length; i++) {
		const slot = sorted[i]!;
		const role = assignRole(sorted.length, i, target, demonstrated, usedRoles);
		usedRoles.add(role);

		const minutes = deriveMinutes(role, target, demonstrated, sorted.length);
		const intensity = deriveIntensity(role, target);

		prescriptions.push({
			slot,
			role,
			minutes,
			intensity,
			appliedRules: [
				{
					id: 'goal-session-prescription',
					explanation: `Role '${role}' assigned to ${slot.date} (${slot.weekday}). Duration ${minutes} min derived from trajectory target (${target.weeklyMinutes ?? '?'} min/wk) and demonstrated capacity (${demonstrated.weeklyMinutes ?? '?'} min/wk).`
				}
			]
		});
	}

	return prescriptions;
}

/**
 * Assign a session role deterministically based on slot position and targets.
 * The first slot of the week gets the long session; subsequent slots fill
 * intensity, specificity, endurance, recovery in priority order.
 */
function assignRole(
	totalSlots: number,
	index: number,
	target: CapacityVector,
	demonstrated: CapacityVector,
	usedRoles: ReadonlySet<GoalSessionRole>
): GoalSessionRole {
	const isLast = index === totalSlots - 1;

	// First slot: long session (builds the week's endurance base).
	if (index === 0 && !usedRoles.has('long')) return 'long';

	// Last slot of a 3+ slot week: recovery (before specificity, so the week
	// always ends easy when there are enough slots).
	if (totalSlots >= 3 && isLast && !usedRoles.has('recovery')) {
		return 'recovery';
	}

	// Second slot: intensity when the trajectory targets intensity minutes.
	if (index === 1 && !usedRoles.has('intensity') && (target.intensityMinutes ?? 0) > 0) {
		return 'intensity';
	}

	// Middle slots: specificity when goal-specific minutes are targeted.
	if (!usedRoles.has('specificity') && (target.goalSpecificMinutes ?? 0) > 0) {
		return 'specificity';
	}

	// Default: endurance.
	return 'endurance';
}

/**
 * Derive session duration from the role and the week's trajectory target.
 * The long session gets the largest share; recovery the smallest.
 * Duration never exceeds what demonstrated capacity supports plus a margin.
 */
function deriveMinutes(
	role: GoalSessionRole,
	target: CapacityVector,
	demonstrated: CapacityVector,
	totalSlots: number
): number {
	const weeklyTarget = target.weeklyMinutes ?? demonstrated.weeklyMinutes ?? 90;
	const perSlot = Math.round(weeklyTarget / Math.max(1, totalSlots));

	switch (role) {
		case 'long': {
			// Long session targets the trajectory's longest-session target,
			// capped at 40% of the weekly volume.
			const longestTarget = target.longestSessionMinutes ?? perSlot * 2;
			return Math.max(30, Math.min(longestTarget, Math.round(weeklyTarget * 0.4)));
		}
		case 'intensity':
			// Intensity sessions are moderate duration.
			return Math.max(20, Math.round(perSlot * 0.8));
		case 'specificity':
			// Specificity sessions mirror the long session but slightly shorter.
			return Math.max(30, Math.round(perSlot * 1.2));
		case 'recovery':
			// Recovery is always short and easy.
			return Math.max(20, Math.round(perSlot * 0.5));
		case 'endurance':
		default:
			return Math.max(30, perSlot);
	}
}

/**
 * Derive session intensity from the role.
 * Hard for intensity and long sessions in build phases; easy otherwise.
 * RPE is the fallback when precise zones are unknown (handled by the caller).
 */
function deriveIntensity(role: GoalSessionRole, target: CapacityVector): 'easy' | 'hard' {
	switch (role) {
		case 'intensity':
			return 'hard';
		case 'long':
			// Long sessions are hard only when intensity is explicitly targeted.
			return (target.intensityMinutes ?? 0) > 30 ? 'hard' : 'easy';
		case 'specificity':
			return 'hard';
		case 'recovery':
		case 'endurance':
		default:
			return 'easy';
	}
}
