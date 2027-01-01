// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the activities that are stored more than once, for Settings.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { trainedMinutes } from '../../domain/activity-summary';
import { findDoubles } from '../../domain/doubles';
import type { RecordingRepository } from '../../domain/ports';

/** One of the copies, with what tells it apart from the others. */
export type DoubleActivity = Readonly<{
	/** The unique name of the activity. */
	id: ID;
	/** Its title; null without one. */
	name: string | null;
	/** Its start, in Unix milliseconds. */
	startedAt: number;
	/** How long, in minutes; null when unknown. */
	minutes: number | null;
	/** The training load; null when unknown. */
	load: number | null;
	/** Whether it has a GPS track. */
	gps: boolean;
}>;

/** Every group of copies of one activity, newest first. */
export const readDoubles =
	(recordings: Pick<RecordingRepository, 'summaries'>) =>
	async (): Promise<Result<readonly (readonly DoubleActivity[])[]>> => {
		try {
			return ok(
				findDoubles(await recordings.summaries()).map((group) =>
					group.map((row) => ({
						id: row.id,
						name: row.name ?? null,
						startedAt: row.recordedAt!,
						minutes: trainedMinutes(row),
						load: row.tss ?? null,
						gps: row.trackId !== undefined
					}))
				)
			);
		} catch (cause) {
			return err(`Cannot read the activities: ${String(cause)}`);
		}
	};
