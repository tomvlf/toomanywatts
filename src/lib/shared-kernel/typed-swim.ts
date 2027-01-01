// SPDX-License-Identifier: Apache-2.0
/** @file The rule that lets a later watch swim replace a typed one. */

import { sportId } from './sports';

export const TYPED_SWIM_REPLACEMENT_TOLERANCE = 0.2;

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
function sameLocalDay(a: number, b: number): boolean {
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
