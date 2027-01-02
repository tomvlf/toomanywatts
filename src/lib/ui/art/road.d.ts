// SPDX-License-Identifier: Apache-2.0
/** Where a place on the road is for a bike at `at`: `spot` of road.ts, for one size. */
export type SpotAt = (
	place: number,
	at: number
) => Readonly<{ d: number; s: number; x: number; y: number }>;
/** What the road over land and the road over water share. */
export const ROAD: {
	/** The stone of one week: its middle, its foot and its height, in pixels. */
	stone(
		input: Readonly<{
			/** Its planned minutes. */
			minutes: number;
			/** The minutes of the largest week. */
			most: number;
			/** Its place on the road. */
			place: number;
			/** The place of the bike. */
			at: number;
			/** Where a place is on the page. */
			spot: SpotAt;
			/** How large things are drawn: 1.3 on a wide page, else 1. */
			u?: number;
			/** How much wider than a road the lane on water is. */
			lane?: number;
		}>
	): Readonly<{ side: 1 | -1; x: number; foot: number; high: number }>;
	/** A color between two colors, such as '#1b2430'; `t` runs from 0 to 1. */
	blend(a: string, b: string, t: number): string;
};
