// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the long rides an athlete did outside, with their FTP and weight on those days. The coach
 * uses them to see how long a big day really takes this athlete.
 */

import { sportId } from '$lib/shared-kernel/sports';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { trainedMinutes } from '../../domain/activity-summary';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import { bodyWeightAt, resolveThresholds } from '../../domain/thresholds';

/** One long ride of the past. */
export type LongRide = Readonly<{
	/** The activity. */
	id: ID;
	/** The time in motion, in minutes. */
	movingMinutes: number;
	/** The FTP in effect that day, in watts. */
	ftpWatts: number;
	/** Body weight on that day, in kilograms; null when none was known yet. */
	riderKg: number | null;
}>;

/**
 * Outside rides of at least this many minutes, newest first. Left out are indoor and simulated rides, rides
 * with a motor, rides without a GPS track or a date, and rides from before any FTP was known: none of them
 * says how fast this athlete rides a road by themselves.
 */
export const readLongRides =
	(
		recordings: Pick<RecordingRepository, 'summaries'>,
		thresholds: Pick<ThresholdHistoryRepository, 'list'>
	) =>
	async (leastMinutes: number): Promise<Result<readonly LongRide[]>> => {
		try {
			const [rows, entries] = await Promise.all([recordings.summaries(), thresholds.list()]);
			const long = rows.flatMap((row) => {
				const at = row.recordedAt;
				const movingMinutes = trainedMinutes(row);
				if (typeof at !== 'number' || movingMinutes === null || movingMinutes < leastMinutes)
					return [];
				if (row.simulated || !row.trackId || sportId(row.sport ?? 'ride') !== 'ride') return [];
				if (row.kind === 'indoor' || row.kind === 'ebike') return [];
				const ftpWatts = resolveThresholds(entries, 'ride', at).thresholds.ftp;
				if (!ftpWatts) return [];
				return [{ at, id: row.id, movingMinutes, ftpWatts, riderKg: bodyWeightAt(entries, at) }];
			});
			return ok(long.sort((a, b) => b.at - a.at).map(({ at: _at, ...ride }) => ride));
		} catch (error) {
			return err(`Cannot read your long rides: ${String(error)}`);
		}
	};
