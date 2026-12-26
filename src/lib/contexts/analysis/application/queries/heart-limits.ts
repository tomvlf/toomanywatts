// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the athlete's lowest and highest heart rate.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { highestHeartRate, restingHeartRate } from '../../domain/heart-range';
import type { MorningReadingRepository, RecordingRepository } from '../../domain/ports';

/**
 * The Athlete page's heart labels: the measured resting and highest heart rate. Each is null on
 * its own, so a page can show one and `--` the other. When the two contradict each other one of
 * them is wrong and both are hidden.
 */
export type HeartLimits = Readonly<{
	/** Heartbeats per minute at rest; null when unknown. */
	resting: number | null;
	/** The highest measured heart rate; null when unknown. */
	highest: number | null;
}>;

/** Read both measured heart limits from the overnight readings and the activities' peaks. */
export const readHeartLimits =
	(
		recordings: Pick<RecordingRepository, 'summaries'>,
		mornings: Pick<MorningReadingRepository, 'list'>
	) =>
	async (): Promise<Result<HeartLimits>> => {
		try {
			const [rows, nights] = await Promise.all([recordings.summaries(), mornings.list()]);
			let resting = restingHeartRate(nights);
			let highest = highestHeartRate(rows);
			if (resting !== null && highest !== null && resting >= highest) {
				resting = null;
				highest = null;
			}
			return ok({ resting, highest });
		} catch (error) {
			return err(`Cannot read your heart limits: ${String(error)}`);
		}
	};
