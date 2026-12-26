// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads only the activities that are needed, so a long history stays fast.
 */

import type { SportId } from '$lib/shared-kernel/sports';
import type { Recording } from '../../domain/model';
import type { RecordingRepository } from '../../domain/ports';
import { recordedBetween } from '../../domain/recording-summary';

/**
 * The curves of one sport's real activities in a period: the summaries say which, then only
 * those are read in full. An estimate looks back 90 days, never at the whole history.
 */
export async function fullBetween(
	recordings: RecordingRepository,
	sport: SportId,
	from: number,
	to: number
): Promise<Recording[]> {
	const rows = recordedBetween(await recordings.summaries(), sport, from, to);
	return recordings.many(rows.map((row) => row.id));
}
