// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings the sensors and the route together, so that every drawing shows the same moment.
 */

import { formatClock } from '$lib/shared-kernel/units';
import type { Timeline, TimeSpan } from '../../application/queries/activity-streams';
import {
	climbedBetween,
	metresAt,
	secondAtMetres,
	type TrackOnTimeline
} from '../../application/queries/track-timeline';
import { bucketKilometres } from '../../application/queries/route-spans';
import { tenths, type SheetChannel } from './sheet-format';

/** One value for each moment; null marks a gap. */
type Values = readonly (number | null)[];

/** Everything the map, the chart and the readout draw from, one value per timeline bucket. */
export type SheetSeries = Readonly<{
	/** Bucket starts in seconds and their length. */
	starts: readonly number[];
	/** How many seconds one value stands for. */
	step: number;
	/** How long the activity is, in seconds. */
	duration: number;
	/** Watts. */
	power: Values;
	/** The watts the workout asked for. */
	target: Values;
	/** Beats per minute. */
	hr: Values;
	/** Kilometres per hour. */
	speed: Values;
	/** Turns per minute. */
	cadence: Values;
	/** Metres above the sea. */
	elevation: Values;
	/** How steep the road is, in percent. */
	grade: Values;
	/** Kilometres at each bucket's start; null without a usable GPS track. */
	km: readonly number[] | null;
	/** The whole distance, in kilometres. */
	totalKm: number;
	/** The route; null when there is none. */
	route: TrackOnTimeline | null;
}>;

/** Whether anything was measured. */
const read = (values: Values) => values.some((value) => value !== null);

/** Join the sensors and the GPS. A route counts only when it places the activity somewhere. */
export function sheetSeries(line: Timeline, joined: TrackOnTimeline | null): SheetSeries {
	const last = (joined?.progress.metres.length ?? 0) - 1;
	const metres = last < 0 ? 0 : joined!.progress.metres[last];
	const route =
		joined && metres > 0 && read(joined.positions.map((p) => p && p.lat)) ? joined : null;
	const none = line.x.map(() => null);
	return {
		starts: line.x,
		step: line.bucketSeconds,
		duration: line.duration,
		power: line.series.power,
		target: line.series.target,
		hr: line.series.hr,
		// A speed sensor or the recorder's own speed first; else the distance the GPS covered.
		speed: read(line.series.speed) ? line.series.speed : (route?.speed ?? none),
		cadence: line.series.cadence,
		elevation: route?.elevation ?? none,
		grade: route?.grade ?? none,
		km: route ? bucketKilometres(route.progress, line.x) : null,
		totalKm: metres / 1000,
		route
	};
}

/** Whether a channel has anything to show. */
export const has = (series: SheetSeries, channel: SheetChannel) => read(series[channel]);

/** The channel that leads the page: power, else speed, else heart rate. */
export function mainChannel(series: SheetSeries): SheetChannel {
	if (has(series, 'power')) return 'power';
	if (has(series, 'speed')) return 'speed';
	return 'hr';
}

/** The bucket a moment falls in. */
export const bucketAt = (series: SheetSeries, second: number) =>
	Math.min(series.starts.length - 1, Math.max(0, Math.floor(second / series.step)));

/** Kilometres at a moment, exact between buckets. */
export const kmAt = (series: SheetSeries, second: number) =>
	series.route ? metresAt(series.route.progress, second) / 1000 : 0;

/** The moment a distance was reached. */
export const secondAt = (series: SheetSeries, km: number) =>
	series.route ? secondAtMetres(series.route.progress, km * 1000) : 0;

/** Where a moment is, as riders say it: kilometres on a route, minutes without one. */
export const placeOf = (series: SheetSeries, second: number) =>
	series.route ? `${tenths(kmAt(series, second))} km` : formatClock(second);

/** Metres covered and climbed in a span; null where the GPS or its altitude says nothing. */
export const covered = (series: SheetSeries, { from, to }: TimeSpan) =>
	series.route
		? {
				metres: metresAt(series.route.progress, to) - metresAt(series.route.progress, from),
				climbed: climbedBetween(series.route.progress, from, to)
			}
		: { metres: null, climbed: null };
