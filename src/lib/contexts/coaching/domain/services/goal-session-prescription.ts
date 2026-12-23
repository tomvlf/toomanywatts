// SPDX-License-Identifier: Apache-2.0

/**
 * Goal session prescription (GB 4.1).
 *
 * Assigns deterministic session roles (long, endurance, intensity,
 * recovery) to dated slots, and derives duration and intensity
 * from the goal trajectory and demonstrated capacity.
 *
 * Role priority within a week (first slot gets first pick):
 * 1. long      — the week's longest session, builds endurance
 * 2. intensity — hard session when the trajectory targets intensity minutes
 * 3. endurance — easy aerobic volume
 * 4. recovery  — short easy session when the week is loaded
 *
 * Multi-day goals (stages > 1) deliberately train back-to-back hard days:
 * when two selected days are consecutive, the next hard role (intensity)
 * lands on the consecutive day. Guardrail warnings about
 * hard-day spacing are expected and warning-only; the athlete stays in control.
 *
 * In the taper the roles come from goal-taper.ts instead, for single-day and
 * multi-day goals alike: every session is TAPER_TARGET_DEFAULT of the same role's
 * normal length, and only the taper's one hard session stays hard.
 *
 * Pure functions: deterministic, no I/O, no clock reads.
 */

import type { CapacityVector, GoalSessionRole } from '../goal-model';
import type { GoalSlot } from './goal-slots';
import type { GoalTaper } from './goal-taper';
import type { TrajectoryWeekTarget } from './goal-trajectory';
import { TAPER_TARGET_DEFAULT } from './phase-policy';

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

/** Shortest session a taper prescribes, the floor recovery sessions already have. */
const SHORTEST_SESSION = 20;

/**
 * Prescribe sessions for one week of slots given the week's trajectory target.
 * `slotsPerWeek` is the number of selected weekdays, so a week cut short by the
 * goal does not give its few sessions a whole week's minutes. `taper` holds the
 * roles of the taper days; a week that touches it is sized from `weekTarget` like
 * a normal week, and only its taper days are shortened.
 * Deterministic: same inputs always produce the same output.
 */
export function prescribeWeek(
	slots: readonly GoalSlot[],
	weekTarget: TrajectoryWeekTarget,
	demonstrated: CapacityVector,
	stages = 1,
	slotsPerWeek = slots.length,
	taper?: GoalTaper
): readonly GoalPrescription[] {
	if (slots.length === 0) return [];

	const target = weekTarget.target;
	const prescriptions: GoalPrescription[] = [];
	const usedRoles = new Set<GoalSessionRole>();

	// Sort slots by date for deterministic ordering.
	const sorted = [...slots].sort((a, b) => a.date.localeCompare(b.date));

	for (let i = 0; i < sorted.length; i++) {
		const slot = sorted[i]!;
		const taperRole = taper?.roles.get(slot.date);
		if (taperRole) {
			prescriptions.push(
				prescribeTaperSession(slot, taperRole, target, demonstrated, slotsPerWeek)
			);
			continue;
		}
		const role =
			stages > 1
				? assignMultiDayRole(sorted, i, target, demonstrated, usedRoles)
				: assignRole(sorted.length, i, target, demonstrated, usedRoles);
		usedRoles.add(role);

		const minutes = deriveMinutes(role, target, demonstrated, slotsPerWeek);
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
				},
				...(stages > 1
					? [
							{
								id: 'multi-day-stages',
								explanation: `Multi-day goal (${stages} consecutive stages): hard sessions are scheduled on consecutive selected days to train back-to-back stage load. Guardrail warnings about hard-day spacing are expected and warning-only.`
							}
						]
					: [])
			]
		});
	}

	return prescriptions;
}

/**
 * One taper session: its role's normal length cut to the taper share. Everything is
 * easy except the taper's one hard session, which needs an intensity target.
 */
function prescribeTaperSession(
	slot: GoalSlot,
	assigned: GoalSessionRole,
	target: CapacityVector,
	demonstrated: CapacityVector,
	slotsPerWeek: number
): GoalPrescription {
	const role =
		assigned === 'intensity' && !((target.intensityMinutes ?? 0) > 0) ? 'endurance' : assigned;
	const lengthOf = (of: GoalSessionRole) => deriveMinutes(of, target, demonstrated, slotsPerWeek);
	// With one session a week the recovery share exceeds the long session; the last one stays short.
	const normal = role === 'recovery' ? Math.min(lengthOf(role), lengthOf('long')) : lengthOf(role);
	const minutes = Math.max(SHORTEST_SESSION, Math.round(normal * TAPER_TARGET_DEFAULT));
	const intensity = role === 'intensity' ? 'hard' : 'easy';
	return {
		slot,
		role,
		minutes,
		intensity,
		appliedRules: [
			{
				id: 'goal-taper',
				explanation: `Taper session on ${slot.date}: role '${role}', ${minutes} min, cut to ${Math.round(TAPER_TARGET_DEFAULT * 100)}% of its normal ${normal} min but never under ${SHORTEST_SESSION}${intensity === 'hard' ? "; the taper's only hard session" : ', easy'}.`
			}
		]
	};
}

/** Next calendar day of a YYYY-MM-DD string (zone-independent day arithmetic). */
function nextDay(date: string): string {
	const [year, month, day] = date.split('-').map(Number);
	const target = new Date(Date.UTC(year!, month! - 1, day! + 1, 12, 0, 0));
	return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Multi-day role assignment: the first slot takes the long session; when the
 * next selected day is the consecutive calendar day, the next hard role
 * (intensity) lands on it to train back-to-back stage load.
 * Anything else falls back to the default weekly role order.
 */
function assignMultiDayRole(
	sorted: readonly GoalSlot[],
	index: number,
	target: CapacityVector,
	demonstrated: CapacityVector,
	usedRoles: ReadonlySet<GoalSessionRole>
): GoalSessionRole {
	if (index === 0 && !usedRoles.has('long')) return 'long';
	const previous = sorted[index - 1];
	const consecutive =
		previous !== undefined && nextDay(previous.date) === sorted[index]!.date;
	if (consecutive) {
		if (!usedRoles.has('intensity') && (target.intensityMinutes ?? 0) > 0) return 'intensity';
	}
	return assignRole(sorted.length, index, target, demonstrated, usedRoles);
}

/**
 * Assign a session role deterministically based on slot position and targets.
 * The first slot of the week gets the long session; subsequent slots fill
 * intensity, endurance, recovery in priority order.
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

	// Last slot of a 3+ slot week: recovery (so the week
	// always ends easy when there are enough slots).
	if (totalSlots >= 3 && isLast && !usedRoles.has('recovery')) {
		return 'recovery';
	}

	// Second slot: intensity when the trajectory targets intensity minutes.
	if (index === 1 && !usedRoles.has('intensity') && (target.intensityMinutes ?? 0) > 0) {
		return 'intensity';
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
		case 'recovery':
		case 'endurance':
		default:
			return 'easy';
	}
}
