// SPDX-License-Identifier: Apache-2.0
import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import { ALL_SPORTS } from './heatmap';
import { OVERVIEW_UNITS, type WorldBox } from './heatmap-overview';
import { mercator, simplifyIndices } from './mercator';

/**
 * Which activities used the road under a finger. The lines are kept thinner than GPS can tell
 * apart, so thousands of activities stay a few megabytes and one tap reads them all at once.
 */

/** A circle on the Web Mercator world square, 0..1 both ways. */
export type RoadSpot = Readonly<{ x: number; y: number; radius: number }>;

/** One activity's stored lines, still encoded. */
export type RoadTrack = Readonly<{ id: ID; sport: string; segments: readonly string[] }>;

/** An activity on the road: its track and its sport. */
export type RoadUse = Readonly<{ id: ID; sport: SportId }>;

/** What the roads worker is told: more tracks, or a question about those it holds. */
export type RoadsMessage =
	/** Here are more tracks. */
	| Readonly<{ kind: 'roads-add'; tracks: readonly RoadTrack[] }>
	/** Which activities used the road at this spot? */
	| Readonly<{ kind: 'roads-near'; sport: SportId; spot: RoadSpot }>;

/** Holds the lines of every activity while the map is open, away from the page. */
export interface RoadSearchPort {
	/** Make it ready; true when it is new and so still needs the tracks. */
	start(): Result<boolean>;
	/** Add tracks. */
	add(tracks: readonly RoadTrack[]): Result<void>;
	/** The activities that used the road at a spot. */
	near(sport: SportId, spot: RoadSpot): Promise<Result<readonly RoadUse[]>>;
	/** Forget everything and stop. */
	close(): void;
}

/** Two rides on one road lie this far apart on GPS, in metres. */
const GPS_METRES = 15;
/** The distance around the world at its widest, in metres. */
const WORLD_METRES = 40_075_016.7;
/** Lines keep their shape to this share of the world: 1.5 m at 51 degrees north. */
const TOLERANCE = 2 ** -24;

/** A finger's width around a point of the map, never narrower than GPS is exact. */
export function spotAt(x: number, y: number, reach: number): RoadSpot {
	// The world square stretches towards the poles: a metre is wider there.
	const metre = Math.cosh(Math.PI * (1 - 2 * y)) / WORLD_METRES;
	return { x, y, radius: Math.max(reach, GPS_METRES * metre) };
}

/** One activity as it is held in memory. */
type Held = Readonly<{ id: ID; sport: SportId; box: WorldBox; lines: readonly Int32Array[] }>;

/** Whether any leg of the line comes within the spot. */
function passes(line: Int32Array, { x, y, radius }: RoadSpot): boolean {
	const [px, py, reach] = [x * OVERVIEW_UNITS, y * OVERVIEW_UNITS, radius * OVERVIEW_UNITS];
	for (let i = 2; i < line.length; i += 2) {
		const [ax, ay] = [line[i - 2], line[i - 1]];
		const [dx, dy] = [line[i] - ax, line[i + 1] - ay];
		const length2 = dx * dx + dy * dy;
		const t = length2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2)) : 0;
		if (Math.hypot(px - ax - t * dx, py - ay - t * dy) <= reach) return true;
	}
	return false;
}

/** Take activities as lat,lng pairs per line and answer which of them pass a spot. */
export function createRoadIndex() {
	const held: Held[] = [];
	return {
		/** Adds the roads of one activity to the search. */
		add(track: Readonly<{ id: ID; sport: string; lines: readonly ArrayLike<number>[] }>): void {
			let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
			const lines: Int32Array[] = [];
			/** Stores one line with fewer points; the shape stays the same. */
			const keep = (xs: number[], ys: number[]) => {
				if (xs.length < 2) return;
				const kept = simplifyIndices(xs, ys, TOLERANCE);
				const line = new Int32Array(kept.length * 2);
				kept.forEach((from, to) => {
					line[to * 2] = Math.round(xs[from] * OVERVIEW_UNITS);
					line[to * 2 + 1] = Math.round(ys[from] * OVERVIEW_UNITS);
					west = Math.min(west, xs[from]);
					east = Math.max(east, xs[from]);
					north = Math.min(north, ys[from]);
					south = Math.max(south, ys[from]);
				});
				lines.push(line);
			};
			for (const line of track.lines) {
				let [xs, ys]: [number[], number[]] = [[], []];
				for (let i = 0; i + 1 < line.length; i += 2) {
					// An unreadable fix ends the line, so a gap is never a road.
					if (!Number.isFinite(line[i]) || !Number.isFinite(line[i + 1])) {
						keep(xs, ys);
						[xs, ys] = [[], []];
						continue;
					}
					const [x, y] = mercator(line[i], line[i + 1]);
					xs.push(x);
					ys.push(y);
				}
				keep(xs, ys);
			}
			if (lines.length)
				held.push({
					id: track.id,
					sport: sportId(track.sport),
					box: { west, north, east, south },
					lines
				});
		},
		near: (sport: SportId, spot: RoadSpot): RoadUse[] =>
			held
				.filter(
					(track) =>
						(sport === ALL_SPORTS || track.sport === sport) &&
						spot.x >= track.box.west - spot.radius &&
						spot.x <= track.box.east + spot.radius &&
						spot.y >= track.box.north - spot.radius &&
						spot.y <= track.box.south + spot.radius &&
						track.lines.some((line) => passes(line, spot))
				)
				.map(({ id, sport }) => ({ id, sport }))
	};
}

/** In-memory search: `lines` gives the already decoded lines of a track. */
export function memoryRoadSearch(
	lines: (track: RoadTrack) => readonly ArrayLike<number>[]
): RoadSearchPort {
	let index: ReturnType<typeof createRoadIndex> | null = null;
	return {
		/** Makes the search ready; true means it is new and still needs all tracks. */
		start() {
			const isNew = index === null;
			index ??= createRoadIndex();
			return ok(isNew);
		},
		/** Adds a group of activities. */
		add(tracks) {
			for (const track of tracks)
				index?.add({ id: track.id, sport: track.sport, lines: lines(track) });
			return ok(undefined);
		},
		near: async (sport, spot) => ok(index?.near(sport, spot) ?? []),
		close: () => (index = null)
	};
}
