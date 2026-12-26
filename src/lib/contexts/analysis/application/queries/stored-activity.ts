// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks whether a stored activity can be used in calculations.
 */

import type { RecordingSummary } from '../../domain/ports';

/** Simulations and undated activities prove nothing about a dated training history. */
export const dated = (recording: RecordingSummary): boolean =>
	!recording.simulated &&
	typeof recording.recordedAt === 'number' &&
	Number.isFinite(recording.recordedAt);

/** Allow what a sparse older row lacks, but no invalid magnitude before it affects a plan. */
export const valid = (...values: readonly (number | null | undefined)[]): boolean =>
	values.every((value) => value == null || (Number.isFinite(value) && value >= 0));

/** Keep the storage failure's explanation, also for a rejection that is not an Error. */
export const describeError = (error: unknown): string =>
	error instanceof Error && error.message ? error.message : String(error);
