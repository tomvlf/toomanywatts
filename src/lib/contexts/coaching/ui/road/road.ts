// SPDX-License-Identifier: Apache-2.0

/**
 * The Coach page's road, seen from the bike: weeks shrink towards the goal. Pure geometry for one
 * frame: where the weeks, the goal and the bike are. The land itself is drawn by `ROAD` in
 * `$lib/ui/art/road.js`, which asks `spot` where each place lies.
 * Places are counted in weeks: 1 is the first week, `goalPlace` the goal.
 */
export type RoadSeason = Readonly<{
	/** Scheduled minutes per week, first week first. */
	minutes: readonly number[];
	/** Index of the week holding today; null before the start and after the end. */
	current: number | null;
	/** Where today is on the road. */
	now: number;
	/** False until the plan starts: then nothing is ridden and the whole road is dotted. */
	started: boolean;
}>;

/** The sizes the road is drawn with, in pixels. */
export type RoadSize = Readonly<{
	/** The width of the road's picture. */
	w: number;
	/** Its height. */
	h: number;
	/** Where the road ends in the distance, and where the bike stands, from the top. */
	top: number;
	/** Where the bike stands, from the top. */
	me: number;
	/** The height between the bike and the far end. */
	rise: number;
	/** How many weeks ahead still get a name. */
	near: number;
	/** Below this a stop has gone under the card. */
	end: number;
	/** Pixels of pulling per week. */
	step: number;
	/** The middle of the road, from the left. */
	mid: number;
	/** How far the bends swing to each side. */
	reach: number;
	/** The far landscape's own box: it reaches past the edges, so it can shift. */
	view: Readonly<{ w: number; h: number; u: number; far: number }>;
}>;

/** One place on the road: how far away, how large, and where on the screen. */
export type Spot = Readonly<{ d: number; s: number; x: number; y: number }>;

/** One week as a stop beside the road. */
export type RoadStop = Readonly<{
	/** Index of the week. */
	index: number;
	/** Offset from the left edge, or from the right edge when `left`. */
	x: number;
	/** How far from the top, in pixels. */
	y: number;
	/** Diameter of the bead, and the scale of its ring and number. */
	size: number;
	/** How large it is drawn; 1 is normal. */
	scale: number;
	/** The label stands to the left of the bead. */
	left: boolean;
	/** The bike is at this week. */
	here: boolean;
	/** How clear it is: 1 is fully visible, 0 is invisible. */
	opacity: number;
}>;

/** Everything to draw for one moment. */
export type RoadFrame = Readonly<{
	/** Index of the week under the bike; `minutes.length` is the goal. */
	under: number;
	/** The weeks with a name beside them. */
	stops: readonly RoadStop[];
	/** The goal's name beside the bike, once it is there. */
	end: Readonly<{ x: number; y: number }> | null;
	/** The bike. */
	rider: Readonly<{ x: number; y: number; turn: number }>;
}>;

/** Weeks between the bike and where the road has shrunk to half. */
const FAR = 2.4;

/** Keeps a number between two limits. */
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The place of the goal, counted in weeks. */
export const goalPlace = (season: RoadSeason) => season.minutes.length + 1;

/** Every place the bike can rest: today, the other weeks, and the goal. */
export const roadRests = (season: RoadSeason): number[] => [
	...season.minutes.map((_, index) => (index === season.current ? season.now : index + 1)),
	goalPlace(season)
];

/** The week under the bike. Around today that is the current week, wherever in it today is. */
export function weekUnder(season: RoadSeason, at: number): number {
	if (at > goalPlace(season) - 0.5) return season.minutes.length;
	if (season.current !== null && Math.abs(at - season.now) < 0.5) return season.current;
	return clamp(Math.round(at), 1, season.minutes.length) - 1;
}

/** `card` and `head` are the heights of today's card and of the heading, in px. */
export function measureRoad(
	w: number,
	h: number,
	card: number,
	head: number,
	wide: boolean
): RoadSize {
	const floor = wide ? h : h - card - 12;
	const me = wide ? floor * 0.72 : Math.min(floor * 0.8, floor - 62);
	// A tall card on a short screen can leave no room between the heading and the
	// bike; keep a minimum rise so the step stays positive and the road scrollable.
	const top = Math.min(Math.max(head + 42, floor * 0.3), me - 48);
	const rise = me - top;
	return {
		w,
		h,
		top,
		me,
		rise,
		near: rise < 130 ? 0.9 : rise < 190 ? 1.6 : 2.55,
		end: wide ? h + 40 : floor - 4,
		step: rise / FAR,
		mid: w / 2,
		reach: Math.min(wide ? 210 : 104, w * 0.26),
		view: { w: w + 80, h: h + 120, u: clamp(floor / 520, 0.8, 1.35), far: top + 58 }
	};
}

/** Where place `u` is on the screen: ahead it shrinks towards the goal, behind it grows. */
export function spot(size: RoadSize, u: number, at: number): Spot {
	const d = u - at;
	const s = d >= 0 ? FAR / (d + FAR) : Math.min(1.5, 1 - d * 0.18);
	return {
		d,
		s,
		x: size.mid + size.reach * Math.sin(u * 0.75) * Math.min(1, s),
		y: d >= 0 ? size.me - (size.rise * d) / (d + FAR) : size.me - size.step * d
	};
}

/** Everything to draw with the bike at place `at`. */
export function roadFrame(size: RoadSize, season: RoadSeason, at: number): RoadFrame {
	const { w, me, mid } = size;
	const { minutes, current, now } = season;
	/** Where a week lies on the road; this week lies where the bike is. */
	const place = (index: number) => (index === current ? now : index + 1);
	const crest = spot(size, goalPlace(season), at);

	const under = weekUnder(season, at);
	const peak = Math.max(1, ...minutes);
	const stops: RoadStop[] = [];
	minutes.forEach((value, index) => {
		const p = spot(size, place(index), at);
		const across = (26 + 28 * (value / peak)) * p.s;
		const here = index === under;
		const near = p.d < size.near && p.y < size.end && (here || p.d > 0 || p.y - me > 46);
		if (!near) return;
		const left = p.x > mid;
		const half = Math.max(across, here ? 60 : 0) / 2;
		stops.push({
			index,
			x: left ? p.x + half - w : p.x - half,
			y: p.y - 24,
			size: here ? 60 : across,
			scale: Math.min(1, p.s + 0.12),
			left,
			here,
			opacity: clamp(Math.min((size.near - p.d) / 0.4, (size.end - p.y) / 24), 0, 1)
		});
	});

	return {
		under,
		stops,
		end: under === minutes.length ? { x: crest.x - 44 - w, y: crest.y - 24 } : null,
		rider: { x: spot(size, at, at).x, y: me, turn: Math.cos(at * 0.75) * 9 }
	};
}
