// SPDX-License-Identifier: Apache-2.0
/** @file Typed swims: how they are named, and how a later watch swim takes the place of one. */

import { sportId } from './sports';

/** How far the distances may differ, as a share of the typed one. */
export const TYPED_SWIM_REPLACEMENT_TOLERANCE = 0.2;
/** Every typed swim's ID starts with this, so storage finds the few there are without reading all activities. */
export const TYPED_SWIM_PREFIX = 'typed-swim-';

/** The recording fields needed to recognize a typed swim and its distance. */
type SwimRecord = Readonly<{
	typed?: true;
	sport?: string;
	recordedAt?: number | null;
	summary?: Readonly<{ distanceM: number | null }> | null;
	swim?: Readonly<{ distanceM: number | null }>;
}>;

/** Reads distance from either the summary or the swim details. */
export function typedSwimDistance(recording: SwimRecord): number | null {
	return recording.summary?.distanceM ?? recording.swim?.distanceM ?? null;
}

/** Whether two timestamps fall on the same calendar day here. */
export function sameLocalDay(a: number, b: number): boolean {
	const left = new Date(a);
	const right = new Date(b);
	return (
		left.getFullYear() === right.getFullYear() &&
		left.getMonth() === right.getMonth() &&
		left.getDate() === right.getDate()
	);
}

/** Whether a watch swim is the same day and close enough in distance to replace a typed swim. */
export function isTypedSwimReplacement(typed: SwimRecord, candidate: SwimRecord): boolean {
	if (typed.typed !== true || candidate.typed === true) return false;
	if (sportId(typed.sport) !== 'swim' || sportId(candidate.sport) !== 'swim') return false;
	if (typeof typed.recordedAt !== 'number' || typeof candidate.recordedAt !== 'number')
		return false;
	if (!sameLocalDay(typed.recordedAt, candidate.recordedAt)) return false;
	const before = typedSwimDistance(typed);
	const after = typedSwimDistance(candidate);
	if (before === null || after === null || before <= 0 || after <= 0) return false;
	return Math.abs(after - before) <= before * TYPED_SWIM_REPLACEMENT_TOLERANCE;
}

/**
 * Which typed swim each watch swim takes the place of. One watch swim replaces at most one typed
 * swim, and the other way round; the pair closest in distance wins.
 */
export function typedSwimReplacements<Typed extends SwimRecord, Watch extends SwimRecord>(
	typed: readonly Typed[],
	arrived: readonly Watch[]
): Map<Watch, Typed> {
	const pairs = arrived.flatMap((watch) =>
		typed
			.filter((row) => isTypedSwimReplacement(row, watch))
			.map((row) => ({
				watch,
				row,
				apart: Math.abs(typedSwimDistance(row)! - typedSwimDistance(watch)!)
			}))
	);
	const found = new Map<Watch, Typed>();
	const used = new Set<Typed>();
	for (const { watch, row } of pairs.sort((a, b) => a.apart - b.apart)) {
		if (found.has(watch) || used.has(row)) continue;
		found.set(watch, row);
		used.add(row);
	}
	return found;
}

/** What only the athlete could tell about a swim: which planned day it was and how hard it felt. */
type Answers = Readonly<{
	planId?: string | null;
	plannedSessionId?: string | null;
	sessionRpe?: number | null;
}>;

/** The watch swim with the answers of the typed swim it replaces, where it has none itself. */
export function withTypedAnswers<Watch extends Answers>(watch: Watch, typed: Answers): Watch {
	const planned = watch.plannedSessionId == null && typed.planId && typed.plannedSessionId;
	return {
		...watch,
		...(planned ? { planId: typed.planId, plannedSessionId: typed.plannedSessionId } : {}),
		...(watch.sessionRpe == null && typed.sessionRpe != null
			? { sessionRpe: typed.sessionRpe }
			: {})
	};
}
