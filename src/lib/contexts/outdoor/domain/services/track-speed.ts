// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out how fast somebody went at each position, for files that hold places and times
 * but no speed.
 */

import type { SportId } from '$lib/shared-kernel/sports';
import { haversineMetres } from '$lib/shared-kernel/distance';
import type { TrackPoint } from '../model';
import { MAX_GAP_MS, believableStep } from '../tracking';

/**
 * Milliseconds on each side of a point that its speed is measured over. A GPS position is a few
 * metres off, which from one second to the next would look like sprinting and standing still in turn.
 */
const REACH_MS = 5000;

/**
 * Speed in m/s at every point of one unbroken piece: the metres covered from about 5 seconds
 * before to 5 seconds after, divided by the time that took. With fewer points than that, the
 * nearest neighbour on each side is used. Null where nothing usable is near, because nobody can
 * tell how fast somebody went across a long silence or a jump of the GPS.
 */
export function segmentSpeeds(
	sport: SportId,
	points: readonly Pick<TrackPoint, 'at' | 'lat' | 'lng'>[]
): (number | null)[] {
	/** Metres along the path up to each point. */
	const along: number[] = [];
	/** The number of the unbroken stretch each point belongs to. */
	const stretch: number[] = [];
	points.forEach((point, i) => {
		const previous = points[i - 1];
		if (!previous) {
			along.push(0);
			stretch.push(0);
			return;
		}
		const metres = haversineMetres(previous, point);
		const ms = point.at - previous.at;
		const joined = ms > 0 && ms <= MAX_GAP_MS && believableStep(sport, metres, ms / 1000);
		along.push(along[i - 1] + (joined ? metres : 0));
		stretch.push(stretch[i - 1] + (joined ? 0 : 1));
	});
	/** First and last point of the window; both only ever move forward. */
	let from = 0;
	let to = 0;
	return points.map((point, i) => {
		while (from < i && (stretch[from] !== stretch[i] || point.at - points[from].at > REACH_MS))
			from++;
		to = Math.max(to, i);
		while (stretch[to + 1] === stretch[i] && points[to + 1].at - point.at <= REACH_MS) to++;
		const first = from === i && stretch[i - 1] === stretch[i] ? i - 1 : from;
		const last = to === i && stretch[i + 1] === stretch[i] ? i + 1 : to;
		const seconds = (points[last].at - points[first].at) / 1000;
		return seconds > 0 ? (along[last] - along[first]) / seconds : null;
	});
}
