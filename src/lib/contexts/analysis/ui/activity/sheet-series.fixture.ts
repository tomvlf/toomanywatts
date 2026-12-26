// SPDX-License-Identifier: Apache-2.0
/**
 * @file Made-up activities for the tests of the activity page.
 */

import type { Timeline } from '../../application/queries/activity-streams';
import type { TrackOnTimeline } from '../../application/queries/track-timeline';

/** Test data: a timeline of ten-second buckets with only the given channels measured. */
export function timeline(
	buckets: number,
	series: Partial<Record<keyof Timeline['series'], readonly (number | null)[]>> = {}
): Timeline {
	const none = Array.from({ length: buckets }, () => null);
	return {
		x: none.map((_, i) => i * 10),
		startAt: 0,
		bucketSeconds: 10,
		duration: buckets * 10,
		series: {
			power: none,
			target: none,
			hr: none,
			cadence: none,
			speed: none,
			grade: none,
			elevation: none,
			...series
		},
		channels: [],
		laps: []
	};
}

/** Test data: a straight route north at 10 m/s that climbs 1 m every second. */
export function route(buckets: number): TrackOnTimeline {
	/** Makes one value for every part of the chart. */
	const each = <T>(make: (i: number) => T) => Array.from({ length: buckets }, (_, i) => make(i));
	const seconds = Float64Array.from({ length: buckets * 10 + 1 }, (_, i) => i);
	return {
		positions: each((i) => ({ lat: 50 + i / 1000, lng: 4 })),
		elevation: each((i) => 100 + i * 10),
		grade: each(() => 10),
		speed: each(() => 36),
		progress: {
			seconds,
			metres: seconds.map((second) => second * 10),
			climbed: seconds.map((second) => second),
			measuredClimb: true
		}
	};
}

/** Test double: a canvas context that only writes down what it is told. */
export function recorder() {
	const calls: string[] = [];
	const ctx = new Proxy({} as Record<string, unknown>, {
		get: (kept, name: string) =>
			name === 'measureText'
				? () => ({ width: 20 })
				: name in kept
					? kept[name]
					: (...values: unknown[]) => void calls.push([name, ...values].join(' ')),
		set: (kept, name: string, value) => {
			kept[name] = value;
			calls.push(`${name}=${String(value)}`);
			return true;
		}
	});
	return { calls, ctx: ctx as unknown as CanvasRenderingContext2D };
}
