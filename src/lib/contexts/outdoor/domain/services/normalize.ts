// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings tracks and routes of older versions of the app into today's form.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type {
	LegacyRouteRow,
	LegacyTrackRow,
	Route,
	Track,
	TrackPoint,
	TrackSegment,
	TrackStatus
} from '../model';

/** Historical rows are immutable once saved; an unknown start time reads as epoch zero. */
const SAVED: TrackStatus = 'saved';

/**
 * Upgrade a stored track row from any app generation. A missing legacy sport means ride;
 * null separators in legacy flat points become segment boundaries, and plain coordinate
 * points are preserved as-is rather than decorated with fabricated measurements.
 */
export function normalizeTrackRow(row: Track | LegacyTrackRow): Track {
	if ('segments' in row) return { ...row, sport: sportId(row.sport) };
	const legacy = row as LegacyTrackRow;
	const segments: TrackSegment[] = [];
	let current: TrackPoint[] = [];
	for (const point of legacy.points) {
		if (point === null) {
			if (current.length) segments.push({ points: current });
			current = [];
			continue;
		}
		current.push(point as TrackPoint);
	}
	if (current.length) segments.push({ points: current });
	const first = segments[0]?.points[0];
	return {
		id: legacy.id,
		sport: sportId(legacy.sport),
		startedAt: first !== undefined && 'at' in first ? first.at : 0,
		status: SAVED,
		segments
	};
}

/** Upgrade a stored route row from any app generation; a legacy path is one nameless segment. */
export function normalizeRouteRow(row: Route | LegacyRouteRow): Route {
	if ('segments' in row) return { ...row, sport: sportId(row.sport) };
	const legacy = row as LegacyRouteRow;
	return {
		id: legacy.id,
		name: null,
		sport: sportId(legacy.sport),
		segments: legacy.path.length
			? [legacy.path.map((point) => ({ lat: point.lat, lng: point.lng, alt: null, time: null }))]
			: []
	};
}
