// SPDX-License-Identifier: Apache-2.0
import type { AtlasArea, AtlasClimb } from '../../../application/dto';
import type { MapSize, MapView } from '../../map/viewport';

/**
 * What the climbs map draws where, in CSS pixels of the drawn picture. Pure rules, so 2,400
 * climbs can be thinned out and tested without a canvas: every climb always has a mark, and
 * only the ones with room around them get a full dot, their road and their name.
 */

/** From here on climbs have names; farther away, areas do. */
export const NAMES_SCALE = 26_000;
/** Farther away than this, a climb never ridden is only a speck. */
export const FAR_SCALE = 12_000;
/** The side of the cells of which a neighbour's dot keeps a climb a speck. */
const CELL = 20;
/** Shorter than this on screen, a road is hidden by its own dot. */
const ROAD_PX = 14;
/** How close to a dot or road a finger lands on it. */
export const FINGER_PX = 24;

/** One climb in the picture. */
export type Mark = Readonly<{
	/** The climb. */
	climb: AtlasClimb;
	/** Its top. */
	x: number;
	/** The same, from the top. */
	y: number;
	/** A dot with room for its road and name; otherwise a speck. */
	full: boolean;
	/** Whether the road is long enough here to see. */
	road: boolean;
}>;

/** Which climbs get their dot first: the most ridden, then the most metres up. */
export const byWeight = (climbs: readonly AtlasClimb[]): AtlasClimb[] =>
	[...climbs].sort((a, b) => b.rides - a.rides || (b.gainM ?? -1) - (a.gainM ?? -1));

/** From the world square to the picture. */
export function onScreen(view: MapView, size: MapSize) {
	return {
		x: (world: number) => (world - view.x) * view.scale + size.width / 2,
		y: (world: number) => (world - view.y) * view.scale + size.height / 2
	};
}

/** The marks of every climb that reaches into the picture, in the order of `climbs`. */
export function placeMarks(
	climbs: readonly AtlasClimb[],
	view: MapView,
	size: MapSize,
	chosen: string | null
): Mark[] {
	const west = view.x - size.width / 2 / view.scale;
	const east = view.x + size.width / 2 / view.scale;
	const north = view.y - size.height / 2 / view.scale;
	const south = view.y + size.height / 2 / view.scale;
	const at = onScreen(view, size);
	const taken = new Set<number>();
	/** One number for a square of the screen, to find marks that lie on top of each other. */
	const cell = (column: number, row: number) => column * 100_000 + row;
	const marks: Mark[] = [];
	for (const climb of climbs) {
		const { box, road } = climb;
		if (box.west > east || box.east < west || box.north > south || box.south < north) continue;
		const [x, y] = [at.x(road[road.length - 2]), at.y(road[road.length - 1])];
		const [column, row] = [Math.floor(x / CELL), Math.floor(y / CELL)];
		const always = climb.rides > 0 || climb.id === chosen;
		let full = always;
		if (!always && view.scale >= FAR_SCALE) {
			full = true;
			for (let c = column - 1; full && c <= column + 1; c++)
				for (let r = row - 1; full && r <= row + 1; r++) full = !taken.has(cell(c, r));
		}
		if (full) taken.add(cell(column, row));
		const long = Math.max(box.east - box.west, box.south - box.north) * view.scale > ROAD_PX;
		marks.push({ climb, x, y, full, road: full && long });
	}
	return marks;
}

/** Where a climb's top must lie to be in the list: what the panel and the buttons leave free. */
export type Free = Readonly<{ left: number; top: number; right: number; bottom: number }>;

/** The climbs whose top lies in the free part of the map. */
export function climbsIn(
	climbs: readonly AtlasClimb[],
	view: MapView,
	size: MapSize,
	free: Free
): AtlasClimb[] {
	const at = onScreen(view, size);
	return climbs.filter(({ road }) => {
		const [x, y] = [at.x(road[road.length - 2]), at.y(road[road.length - 1])];
		return x > free.left && x < free.right && y > free.top && y < free.bottom;
	});
}

/** How far a point lies from a line between two others. */
function beside(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
	const [dx, dy] = [bx - ax, by - ay];
	const along = dx * dx + dy * dy;
	const t = along ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / along)) : 0;
	return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** The climbs under a finger by their dot or road, nearest first; one ridden wins a tie. */
export function climbsAt(
	climbs: readonly AtlasClimb[],
	view: MapView,
	size: MapSize,
	/** The place of the finger. */
	point: Readonly<{ x: number; y: number }>
): AtlasClimb[] {
	// Measured on the world square, so only the finger is converted and not every road.
	const x = view.x + (point.x - size.width / 2) / view.scale;
	const y = view.y + (point.y - size.height / 2) / view.scale;
	const reach = FINGER_PX / view.scale;
	const found: { climb: AtlasClimb; away: number }[] = [];
	for (const climb of climbs) {
		const { box, road } = climb;
		if (x < box.west - reach || x > box.east + reach) continue;
		if (y < box.north - reach || y > box.south + reach) continue;
		// The dot lies on top of the roads, so its middle counts before any road does.
		let away = Math.hypot(x - road[road.length - 2], y - road[road.length - 1]) * 0.6;
		for (let i = 2; i < road.length; i += 2)
			away = Math.min(away, beside(x, y, road[i - 2], road[i - 1], road[i], road[i + 1]));
		if (away <= reach) found.push({ climb, away });
	}
	return found
		.sort((a, b) => a.away - b.away || b.climb.rides - a.climb.rides)
		.map(({ climb }) => climb);
}

/** A word on the map: its left edge and its middle. */
export type Label = Readonly<{ text: string; x: number; y: number }>;

/** Keeps words off each other; `put` returns where a word went, or null without room. */
export function labelRoom(measure: (text: string) => number, picture: MapSize) {
	const taken: [left: number, top: number, right: number, bottom: number][] = [];
	/** True when no other label is in the way. */
	const free = (left: number, y: number, width: number) =>
		!taken.some(([l, t, r, b]) => left < r + 4 && left + width > l - 4 && y - 9 < b && y + 9 > t);
	return {
		/** Beside a point: right of it, or left when it would leave the picture there. */
		beside(text: string, x: number, y: number, gap: number, edge = picture.width): Label | null {
			const width = measure(text);
			const left = x + gap + width > edge ? x - gap - width : x + gap;
			if (!free(left, y, width)) return null;
			taken.push([left, y - 9, left + width, y + 9]);
			return { text, x: left, y };
		}
	};
}

/** How many areas not ridden in get their name on the map from far away. */
const OTHER_AREAS = 5;

/** Where the areas' names go: above the middle of their climbs, the ridden ones first. */
export function areaNames(
	areas: readonly AtlasArea[],
	climbs: readonly AtlasClimb[]
): readonly Readonly<{ name: string; x: number; y: number }>[] {
	const others = areas.filter((area) => !area.rides).slice(0, OTHER_AREAS);
	return [...areas.filter((area) => area.rides), ...others].map(({ id, name }) => {
		const tops = climbs
			.filter(({ area }) => area?.id === id)
			.map(({ road }) => [road[road.length - 2], road[road.length - 1]]);
		return {
			name,
			x: tops.reduce((sum, [x]) => sum + x, 0) / tops.length,
			y: tops.reduce((least, [, y]) => Math.min(least, y), Infinity)
		};
	});
}
