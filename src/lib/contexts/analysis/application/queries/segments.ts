// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { SegmentRepository } from '../../domain/ports';
import {
	MAX_SEGMENT_EFFORTS,
	type SegmentRide,
	type StoredSegment
} from '../../domain/terrain/rows';

/** Read model of one recurring segment: its geometry plus derived ridden counts. */
export type SegmentSummary = Readonly<{
	id: ID;
	points: StoredSegment['points'];
	lengthM: number;
	/** Distinct rides that covered the segment, one ledger entry each. */
	timesRidden: number;
	/** Fastest completions, best first; rides without a measured time never appear here. */
	bestEfforts: readonly SegmentRide[];
}>;

const fastest = (rides: readonly SegmentRide[]) =>
	rides
		.filter((ride) => ride.elapsedMs != null)
		.sort((a, b) => (a.elapsedMs ?? 0) - (b.elapsedMs ?? 0))
		.slice(0, MAX_SEGMENT_EFFORTS);

/** Summarize every known segment, most-ridden first. */
export const readSegments =
	(segments: SegmentRepository) => async (): Promise<Result<SegmentSummary[]>> => {
		try {
			const rows = await segments.list();
			return ok(
				rows
					.map((row) => ({
						id: row.id,
						points: row.points,
						lengthM: row.lengthM,
						timesRidden: row.rides.length,
						bestEfforts: fastest(row.rides)
					}))
					.sort((a, b) => b.timesRidden - a.timesRidden)
			);
		} catch (error) {
			return err(`Cannot read segments: ${String(error)}`);
		}
	};

/** One segment's full local history, newest ride first. */
export const readSegmentHistory =
	(segments: SegmentRepository) =>
	async (id: ID): Promise<Result<StoredSegment>> => {
		try {
			const row = await segments.get(id);
			if (!row) return err('No segment with this ID.');
			return ok(row);
		} catch (error) {
			return err(`Cannot read the segment history: ${String(error)}`);
		}
	};
