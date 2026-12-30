// SPDX-License-Identifier: Apache-2.0

/**
 * Goal session prescription (GB 4.1).
 *
 * Assigns deterministic session roles (long, endurance, intensity,
 * recovery) to dated slots, and derives duration and intensity
 * from the goal trajectory and demonstrated capacity.
 *
 * Role priority within a week (first slot gets first pick, unless the athlete marked a day
 * as the one that can be the longest — that day takes the long role):
 * 1. long      — the week's longest session, always easy, builds endurance
 * 2. intensity — hard session when the trajectory targets intensity minutes
 * 3. endurance — easy aerobic volume
 * 4. recovery  — short easy session when the week is loaded
 *
 * Multi-day goals (stages > 1) deliberately train back-to-back load: when two
 * selected days are consecutive, the hard session lands on the day after the long one. Hard-day
 * spacing warnings are expected and warning-only; measured daily load can still ease a later session.
 *
 * In the taper the roles come from goal-taper.ts instead, for single-day and
 * multi-day goals alike: every session is TAPER_TARGET_DEFAULT of the same role's
 * normal length, and only the taper's one hard session stays hard.
 *
 * Pure functions: deterministic, no I/O, no clock reads.
 */

import type { CapacityVector, GoalSessionRole } from '../goal-model';
import { addDays } from './dates';
import type { GoalSlot } from './goal-slots';
import type { GoalTaper } from './goal-taper';
import type { TrajectoryWeekTarget } from './goal-trajectory';
import { TAPER_TARGET_DEFAULT } from './phase-policy';

/** A prescribed session for one slot. */
export type GoalPrescription = Readonly<{
	/** The day it is for. */
	slot: GoalSlot;
	/** What the session is for. */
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
	const sorted = [...slots].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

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
				? assignMultiDayRole(sorted, i, target, usedRoles)
				: assignRole(sorted, i, target, usedRoles);
		usedRoles.add(role);

		const minutes = deriveMinutes(role, target, demonstrated, slotsPerWeek);
		const intensity = role === 'intensity' ? 'hard' : 'easy';

		prescriptions.push({
			slot,
			role,
			minutes,
			intensity,
			appliedRules: [
				{
					id: 'goal-session-prescription',
					explanation: `Role '${role}' assigned to ${slot.date} (${slot.weekday})${role === 'long' && slot.longest ? ', the day the athlete marked as the one that can be the longest' : ''}. Duration ${minutes} min derived from trajectory target (${target.weeklyMinutes ?? '?'} min/wk) and demonstrated capacity (${demonstrated.weeklyMinutes ?? '?'} min/wk).`
				},
				...(stages > 1
					? [
							{
								id: 'multi-day-stages',
								explanation: `Multi-day goal (${stages} consecutive stages): the hard session follows the long one on consecutive selected days to train back-to-back stage load.`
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
	/** The normal length in minutes of a session with this role. */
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

/**
 * Multi-day role assignment: the long session goes to the athlete's marked day (the first
 * slot without a mark); when the next selected day is the consecutive calendar day, the next
 * hard role (intensity) lands on it to train back-to-back stage load.
 * Anything else falls back to the default weekly role order.
 */
function assignMultiDayRole(
	sorted: readonly GoalSlot[],
	index: number,
	target: CapacityVector,
	usedRoles: ReadonlySet<GoalSessionRole>
): GoalSessionRole {
	const longSlot = longOf(sorted);
	if (sorted[index] === longSlot && !usedRoles.has('long')) return 'long';
	const previous = sorted[index - 1];
	const consecutive = previous !== undefined && addDays(previous.date, 1) === sorted[index]!.date;
	if (consecutive) {
		if (!usedRoles.has('intensity') && (target.intensityMinutes ?? 0) > 0) return 'intensity';
	}
	return assignRole(sorted, index, target, usedRoles);
}

/** The slot the athlete marked as the one that can be the longest; the first slot by default. */
const longOf = (sorted: readonly GoalSlot[]): GoalSlot =>
	sorted.find((slot) => slot.longest) ?? sorted[0]!;

/**
 * Assign a session role deterministically based on the athlete's marked long day, slot
 * position and targets. The long session — the week's longest, always easy — goes to the
 * marked day; without one the first slot builds the week's endurance base. Subsequent slots
 * fill intensity (the first one that is not the long day), recovery at the end of a 3+ slot
 * week the long day does not end, and endurance.
 */
function assignRole(
	sorted: readonly GoalSlot[],
	index: number,
	target: CapacityVector,
	usedRoles: ReadonlySet<GoalSessionRole>
): GoalSessionRole {
	const longSlot = longOf(sorted);

	// The marked long day, or the first slot, takes the long session (builds endurance).
	if (sorted[index] === longSlot && !usedRoles.has('long')) return 'long';

	// Last slot of a 3+ slot week: recovery (so the week ends easy when there are enough
	// slots), unless the marked long day ends the week instead.
	if (
		sorted.length >= 3 &&
		index === sorted.length - 1 &&
		sorted[index] !== longSlot &&
		!usedRoles.has('recovery')
	) {
		return 'recovery';
	}

	// The first slot that is not the long one: intensity when the trajectory targets it.
	if (
		index === sorted.findIndex((slot) => slot !== longSlot) &&
		!usedRoles.has('intensity') &&
		(target.intensityMinutes ?? 0) > 0
	) {
		return 'intensity';
	}

	// Default: endurance.
	return 'endurance';
}

/**
 * Derive session duration from the role and the week's trajectory target.
 * The long session gets the largest share; recovery the smallest.
 * Demonstrated capacity only stands in when the trajectory names no weekly minutes.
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
