// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "how steep was the road at each moment of this ride?".
 */

import type { Track } from '../../domain/model';
import { segmentGrades } from '../../domain/services/track-grade';

/** Road grade by fix time over a stored track; null where its altitude cannot tell. */
export function readTrackGrades(track: Track): ReadonlyMap<number, number | null> {
	const grades = new Map<number, number | null>();
	for (const { points } of track.segments)
		segmentGrades(points).forEach((grade, i) => grades.set(points[i].at, grade));
	return grades;
}
