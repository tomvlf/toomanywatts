// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the button of each week on its stone beside the road, with the words on the side where
 * the rider's head is not.
 */
import { ROAD } from '$lib/ui/art/road.js';
import { spot, type RoadSeason, type RoadSize, type RoadStop } from './road';

/** How tall the rider is on a phone, in pixels, with a little air above the head. */
const RIDER = 104;
/** Half the width of the words of a week, in pixels. */
const WORDS = 50;

/** Where a button is drawn, in the terms of `RoadStop`. */
export type StoneStop = Readonly<Pick<RoadStop, 'x' | 'y' | 'size' | 'left'>>;

/** The place of a week's button; the week under the bike keeps its own. */
export function stoneStop(
	stop: RoadStop,
	size: RoadSize,
	season: RoadSeason,
	at: number,
	wide: boolean,
	lane = 1
): StoneStop {
	if (stop.here) return stop;
	const u = wide ? 1.3 : 1;
	const place = stop.index === season.current ? season.now : stop.index + 1;
	const stone = ROAD.stone({
		minutes: season.minutes[stop.index]!,
		most: Math.max(1, ...season.minutes),
		place,
		at,
		spot: (week, bike) => spot(size, week, bike),
		u,
		lane
	});
	const [week, bike] = [spot(size, place, at), spot(size, at, at)];
	const across = Math.max(24, stone.high);
	const inner = week.x > size.mid;
	const words = stone.x + (inner ? -1 : 1) * (stone.high / 2 + WORDS);
	const covered =
		week.d > 0 && bike.y - week.y < RIDER * u && Math.abs(words - bike.x) < WORDS + 12 * u;
	const left = covered ? !inner : inner;
	return {
		x: left ? stone.x + across / 2 - size.w : stone.x - across / 2,
		y: stone.foot - stone.high * 0.42 - 24,
		size: across,
		left
	};
}
