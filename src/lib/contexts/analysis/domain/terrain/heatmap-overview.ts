// SPDX-License-Identifier: Apache-2.0
import { getSport, type SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { createDetailPieces, DETAIL_ZOOM, type HeatmapDetail } from './heatmap-detail';
import { ALL_SPORTS } from './heatmap';
import { mercator, simplifyIndices, TILE_SIZE } from './mercator';
import { createRoadGrid } from './new-road';

/**
 * The small file the heatmap page opens with: every road of one sport in month order, thin
 * enough to read and draw at once, with the kilometres of new road per month. The same runs
 * come out a second time as street detail, in pieces of their own. Pure and structured-clonable, so the heatmap worker builds it and
 * the cache stores it. Sizes and timings: proposals/heatmap-watch-it-grow, section 3.
 */

/** Bump when the stored shape or the rules for new road change, so old rows miss. */
export const HEATMAP_OVERVIEW_VERSION = 2;
/** Coordinates are whole steps of this share of the world: under 4 cm. */
export const OVERVIEW_UNITS = 2 ** 30;
/** The deepest zoom the lines are exact for, to one pixel. */
export const OVERVIEW_ZOOM = 12;
/** Points one overview may hold, about 8 MB; nine years of rides use a tenth of it. */
export const MAX_OVERVIEW_POINTS = 1_000_000;

/** Edges on the Web Mercator world square, 0..1 both ways; y grows to the south. */
export type WorldBox = Readonly<{ west: number; north: number; east: number; south: number }>;

/** Every road of one sport by month, new road marked. */
export type HeatmapOverview = Readonly<{
	/** The sport. */
	sport: SportId;
	/** Year * 12 + month (0 to 11) of the first month; null without any dated activity. */
	firstMonth: number | null;
	/** Months from the first to the last with an activity, both included. */
	months: number;
	/** x,y pairs of every run, in `OVERVIEW_UNITS`. */
	coords: Int32Array<ArrayBuffer>;
	/** First point of each run; a run ends where the next starts. In month order, undated last. */
	starts: Uint32Array<ArrayBuffer>;
	/** 1 where the run was new road when it was ridden. Undated runs are 0: nobody knows. */
	fresh: Uint8Array<ArrayBuffer>;
	/** Per month, the number of runs up to and including it. */
	ends: Uint32Array<ArrayBuffer>;
	/** Per month, the kilometres never ridden before. */
	gainKm: Float32Array<ArrayBuffer>;
	/** Activities without a usable date, and the kilometres only they cover. */
	undated: Readonly<{ activities: number; km: number }>;
	/** Where most activities start and go; null when nothing is drawn. */
	home: WorldBox | null;
	/** Everything drawn; null when nothing is. */
	all: WorldBox | null;
	/** The pieces that have street detail, by `pieceKey`; elsewhere there is no road. */
	pieces: Uint32Array<ArrayBuffer>;
	/** True when the point budget left the newest lines out. */
	capped: boolean;
}>;

/** One stored overview; `builtAt` is the caller's clock reading. */
export type StoredHeatmapOverview = HeatmapOverview &
	Readonly<{
		/** `overview:v<version>:<sport>:<inputHash>`; one live row per sport. */
		id: string;
		/** When it was made, in Unix milliseconds. */
		builtAt: number;
	}>;

/** The row id of one sport's overview for one input; a new version or input misses. */
export function heatmapOverviewId(sport: SportId, inputHash: string): string {
	return `overview:v${HEATMAP_OVERVIEW_VERSION}:${sport}:${inputHash}`;
}

/** One stored piece of street detail; it lives and goes with its overview. */
export type StoredHeatmapDetail = HeatmapDetail & Readonly<{ id: string }>;

/** `detail:v<version>:<sport>:<inputHash>:<piece>`, from the id of the overview it belongs to. */
export function heatmapDetailId(overviewId: string, piece: number): string {
	return `${overviewId.replace(/^overview/, 'detail')}:${piece}`;
}

/** What one build makes of a sport's tracks: the overview and its street detail. */
export type HeatmapMaps = Readonly<{
	/** The map of all roads. */
	overview: HeatmapOverview;
	/** The same roads in detail, piece by piece. */
	details: readonly HeatmapDetail[];
}>;

/** One activity's GPS lines as lat,lng pairs, with its month or null when it has no date. */
export type OverviewActivity = Readonly<{
	/** The month; null without a date. */
	month: number | null;
	/** The lines on the map. */
	lines: readonly ArrayLike<number>[];
}>;

/** Takes activities oldest first, undated ones last. */
export type HeatmapOverviewBuilder = Readonly<{
	/** Add one activity. */
	add(activity: OverviewActivity): Result<void>;
	/** Finish the map. */
	finish(): HeatmapMaps;
}>;

/** Home is looked for in tiles of this zoom, about 50 km wide at 51 degrees north. */
const HOME_TILES = 2 ** 9;
/** A place on a ride every this many world widths, roughly 250 to 500 m. */
const SAMPLE_STEP = 2 ** -17;
/** Rides reach further now and then; home is the middle of where they go. */
const HOME_SHARE = 0.96;

/** One activity: where it began, and points along the way. */
type Outing = { start: readonly [number, number]; xs: number[]; ys: number[] };

/**
 * The box around most of the riding: the three by three tiles where most activities start,
 * the newest one deciding a tie, and the middle `HOME_SHARE` of where those activities went.
 */
function homeBox(outings: readonly Outing[]): WorldBox | null {
	if (!outings.length) return null;
	/** The column or row of the square in which a start lies. */
	const tile = (v: number) => Math.floor(v * HOME_TILES);
	const counts = new Map<number, number>();
	for (const { start } of outings) {
		const key = tile(start[0]) * HOME_TILES + tile(start[1]);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	let best = { count: 0, x: 0, y: 0 };
	// Newest first, so a tie keeps the newest.
	for (const { start } of [...outings].reverse()) {
		const [x, y] = [tile(start[0]), tile(start[1])];
		let count = 0;
		for (let dx = -1; dx <= 1; dx++)
			for (let dy = -1; dy <= 1; dy++) count += counts.get((x + dx) * HOME_TILES + y + dy) ?? 0;
		if (count > best.count) best = { count, x, y };
	}
	const near = outings.filter(
		({ start }) => Math.abs(tile(start[0]) - best.x) <= 1 && Math.abs(tile(start[1]) - best.y) <= 1
	);
	/** The lowest and highest value after leaving out the outliers at both ends. */
	const middle = (values: number[]): [number, number] => {
		values.sort((a, b) => a - b);
		const cut = Math.floor((values.length * (1 - HOME_SHARE)) / 2);
		return [values[cut], values[values.length - 1 - cut]];
	};
	const [west, east] = middle(near.flatMap((outing) => outing.xs));
	const [north, south] = middle(near.flatMap((outing) => outing.ys));
	return { west, north, east, south };
}

/** Start one sport's overview, or every sport's under `ALL_SPORTS`. */
export function createHeatmapOverviewBuilder(input: {
	/** The sport. */
	sport: SportId;
	/** The most points the map may hold. */
	maxPoints?: number;
	/** The most points the detail may hold. */
	maxDetailPoints?: number;
}): Result<HeatmapOverviewBuilder> {
	if (input.sport !== ALL_SPORTS) {
		const found = getSport(input.sport);
		if (!found.ok) return found;
		if (!found.value.outdoorSensors.includes('gps')) return err('This sport does not support GPS.');
	}
	const budget = input.maxPoints ?? MAX_OVERVIEW_POINTS;
	const tolerance = 1 / (TILE_SIZE * 2 ** OVERVIEW_ZOOM);
	const detailTolerance = 1 / (TILE_SIZE * 2 ** DETAIL_ZOOM);
	const detail = createDetailPieces(input.maxDetailPoints);
	const grid = createRoadGrid();
	const coords: number[] = [];
	const starts: number[] = [];
	const fresh: number[] = [];
	const ends: number[] = [];
	const gainKm: number[] = [];
	const outings: Outing[] = [];
	let firstMonth: number | null = null;
	let undated = { activities: 0, km: 0 };
	let capped = false;
	let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];

	/** Project one line, ending it at every unreadable fix so gaps are never drawn. */
	const project = (line: ArrayLike<number>) => {
		const parts: { xs: number[]; ys: number[] }[] = [{ xs: [], ys: [] }];
		for (let i = 0; i + 1 < line.length; i += 2) {
			if (!Number.isFinite(line[i]) || !Number.isFinite(line[i + 1])) {
				parts.push({ xs: [], ys: [] });
				continue;
			}
			const [x, y] = mercator(line[i], line[i + 1]);
			const part = parts[parts.length - 1];
			part.xs.push(x);
			part.ys.push(y);
		}
		return parts.filter((part) => part.xs.length > 1);
	};

	/** Adds one activity to the map; they must come oldest first. */
	const add = ({ month, lines }: OverviewActivity): Result<void> => {
		const last = firstMonth === null ? null : firstMonth + ends.length - 1;
		if (month === null ? false : undated.activities > 0 || (last !== null && month < last))
			return err('Heatmap activities must come oldest first.');
		const projected = lines.flatMap(project);
		if (month === null) undated = { ...undated, activities: undated.activities + 1 };
		if (!projected.length) return ok(undefined);
		if (month !== null) {
			firstMonth ??= month;
			while (ends.length <= month - firstMonth) {
				ends.push(starts.length);
				gainKm.push(0);
			}
		}
		const { stretches, newKm } = grid.ride(projected);
		if (month === null) undated = { ...undated, km: undated.km + newKm };
		else gainKm[gainKm.length - 1] += newKm;
		const outing: Outing = { start: [projected[0].xs[0], projected[0].ys[0]], xs: [], ys: [] };
		let [px, py] = [Infinity, Infinity];
		for (const stretch of stretches) {
			for (let i = 0; i < stretch.xs.length; i++) {
				const [dx, dy] = [stretch.xs[i] - px, stretch.ys[i] - py];
				if (dx * dx + dy * dy < SAMPLE_STEP * SAMPLE_STEP) continue;
				[px, py] = [stretch.xs[i], stretch.ys[i]];
				outing.xs.push(px);
				outing.ys.push(py);
			}
			const kept = simplifyIndices(stretch.xs, stretch.ys, tolerance);
			if (coords.length / 2 + kept.length > budget) {
				capped = true;
				continue;
			}
			starts.push(coords.length / 2);
			const isFresh = month !== null && stretch.fresh;
			fresh.push(isFresh ? 1 : 0);
			// Out of exact points, a street gets the line of the overview: less exact, not missing.
			const exact = detail.isFull()
				? kept
				: simplifyIndices(stretch.xs, stretch.ys, detailTolerance);
			detail.add(
				exact.map((i) => stretch.xs[i]),
				exact.map((i) => stretch.ys[i]),
				month === null ? ends.length : ends.length - 1,
				isFresh
			);
			for (const i of kept) {
				const [x, y] = [stretch.xs[i], stretch.ys[i]];
				coords.push(Math.round(x * OVERVIEW_UNITS), Math.round(y * OVERVIEW_UNITS));
				west = Math.min(west, x);
				east = Math.max(east, x);
				north = Math.min(north, y);
				south = Math.max(south, y);
			}
		}
		if (outing.xs.length) outings.push(outing);
		if (month !== null) ends[ends.length - 1] = starts.length;
		return ok(undefined);
	};

	return ok({
		add,
		finish: () => {
			const details = detail.finish(ends.length);
			return {
				overview: {
					sport: input.sport,
					firstMonth,
					months: ends.length,
					coords: Int32Array.from(coords),
					starts: Uint32Array.from(starts),
					fresh: Uint8Array.from(fresh),
					ends: Uint32Array.from(ends),
					gainKm: Float32Array.from(gainKm),
					undated,
					home: starts.length ? homeBox(outings) : null,
					all: starts.length ? { west, north, east, south } : null,
					pieces: Uint32Array.from(details, ({ piece }) => piece),
					capped
				},
				details
			};
		}
	});
}

/** The buffers of a build, to transfer instead of copy between threads. */
export function heatmapMapsTransfers({ overview, details }: HeatmapMaps): ArrayBuffer[] {
	const { coords, starts, fresh, ends, gainKm, pieces } = overview;
	return [
		...[coords, starts, fresh, ends, gainKm, pieces],
		...details.flatMap((d) => [d.coords, d.starts, d.fresh, d.ends])
	].map((values) => values.buffer);
}

/**
 * Messages that build one overview in the heatmap worker. Each track carries its month and
 * its GPS segments as stored encoded polylines; `overview-end` gets the one reply.
 */
export type HeatmapOverviewRequest =
	/** Begin a map for this sport. */
	| Readonly<{ kind: 'overview-begin'; sport: SportId }>
	| Readonly<{
			/** Add these tracks. */
			kind: 'overview-add';
			/** The tracks with their months. */
			tracks: readonly Readonly<{ month: number | null; segments: readonly string[] }>[];
	  }>
	/** That was all; send the map. */
	| Readonly<{ kind: 'overview-end' }>;
