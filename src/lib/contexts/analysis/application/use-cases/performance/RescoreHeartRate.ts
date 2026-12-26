// SPDX-License-Identifier: Apache-2.0
/**
 * @file Scores activities again when the athlete's lowest or highest heart rate turns out to be
 * different.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { HeartRange } from '$lib/shared-kernel/load-math';
import { heartRange, scoredWithAnotherRange } from '../../../domain/heart-range';
import type { MorningReadingRepository, RecordingRepository } from '../../../domain/ports';
import type { AnalysisQueue } from '../jobs/RunAnalysisQueue';

/** What this needs from the outside. */
type Deps = Readonly<{
	/** Where the activities are kept. */
	recordings: Pick<RecordingRepository, 'summaries'>;
	/** Where the night values are kept. */
	morning: Pick<MorningReadingRepository, 'list'>;
	/** The list of background work. */
	queue: () => Pick<AnalysisQueue, 'requeueRecordings'>;
}>;

/**
 * Resting and maximum heart rate for scoring. `current` is read once and kept, because the queue
 * asks for it before every activity; `rescore` reads it again and queues the activities that
 * were scored by heart rate with a clearly different range. Returns how many were queued.
 */
export function HeartRateScoring(deps: Deps) {
	let known: Promise<Result<HeartRange | null>> | null = null;
	/** Reads the resting and highest heart rate from all activities and mornings. */
	const read = async (): Promise<Result<HeartRange | null>> => {
		try {
			const [rows, mornings] = await Promise.all([
				deps.recordings.summaries(),
				deps.morning.list()
			]);
			return ok(heartRange(rows, mornings));
		} catch (error) {
			return err(`Cannot read your resting and maximum heart rate: ${String(error)}`);
		}
	};
	/** The heart-rate range, read once and then remembered. */
	async function current(): Promise<Result<HeartRange | null>> {
		const reading = (known ??= read());
		const range = await reading;
		// A failed read is not kept: the next activity tries again.
		if (!range.ok && known === reading) known = null;
		return range;
	}
	return {
		current,
		/**
		 * Works out the heart-rate load again when the range has changed; gives how many activities
		 * changed.
		 */
		async rescore(): Promise<Result<number>> {
			known = null;
			const range = await current();
			if (!range.ok) return range;
			let rows;
			try {
				rows = await deps.recordings.summaries();
			} catch (error) {
				return err(`Cannot read your activities: ${String(error)}`);
			}
			const stale = rows.filter((row) => scoredWithAnotherRange(row, range.value));
			return stale.length ? deps.queue().requeueRecordings(stale.map(({ id }) => id)) : ok(0);
		}
	};
}
