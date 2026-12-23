// SPDX-License-Identifier: Apache-2.0
import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { MAX_HEATMAP_POINTS } from './heatmap';

/**
 * Line heatmap index: every saved track as simplified polylines in Web Mercator, per zoom
 * band, bucketed on a tile grid so a tile renderer reads only the buckets around it.
 * Pure and structured-clonable, so the heatmap worker builds it and the cache stores it.
 *
 * Sizes come from the step 8.1 prototype (plans/pending/december-backlog.md, decision
 * log): 256 px tiles, 1 px Douglas-Peucker tolerance at each band's deepest zoom, and a
 * per-band point budget that keeps a 5 million fix history near 15 MB.
 */

/** Tile edge in pixels; tolerances are measured in these pixels. */
export const HEATMAP_TILE_SIZE = 256;

/** Bump when the stored shape or the simplification changes, so old caches miss. */
export const HEATMAP_LINES_VERSION = 1;

/** Points one band may store; past it the band stops taking lines and says so. */
export const MAX_LINE_POINTS_PER_BAND = 2_000_000;

/** One zoom band: which zooms draw from it, its bucket grid and its tolerance. */
export type LineBandSpec = Readonly<{
	minZoom: number;
	maxZoom: number;
	/** Buckets are the tiles of this zoom. */
	bucketZoom: number;
	/** Douglas-Peucker tolerance in pixels at `maxZoom`. */
	tolerancePx: number;
}>;

/** Coarsest first. The last band also serves every zoom past its `maxZoom`. */
export const HEATMAP_LINE_BANDS: readonly LineBandSpec[] = [
	{ minZoom: 0, maxZoom: 9, bucketZoom: 6, tolerancePx: 1 },
	{ minZoom: 10, maxZoom: 12, bucketZoom: 10, tolerancePx: 1 },
	{ minZoom: 13, maxZoom: 14, bucketZoom: 13, tolerancePx: 1 },
	{ minZoom: 15, maxZoom: 18, bucketZoom: 15, tolerancePx: 1 }
];

/**
 * The lines of one bucket. `coords` holds x,y pairs relative to the bucket's top-left
 * corner in bucket widths (0..1 inside, a little outside where a line leaves), which keeps
 * Float32 exact to far below a pixel at every zoom. `runs` holds the first point index of
 * each connected run; a run ends where the next starts, the last at the end of `coords`.
 */
export type LineBucket = Readonly<{
	x: number;
	y: number;
	coords: Float32Array;
	runs: Uint32Array;
}>;

/** One zoom band of the line heatmap: its buckets of line points. */
export type LineBand = LineBandSpec &
	Readonly<{
		buckets: readonly LineBucket[];
		/** Points stored in this band. */
		points: number;
		/** True when the point budget stopped this band: later lines are missing from it. */
		capped: boolean;
	}>;

/** The cached line heatmap for one sport: every band, and whether caps left lines out. */
export type HeatmapLineIndex = Readonly<{
	sport: SportId;
	bands: readonly LineBand[];
	/** Finite fixes read; gaps and fixes past the cap are not counted. */
	fixes: number;
	/** True when the fix cap or a band budget left lines out. */
	capped: boolean;
}>;

const MAX_LAT = 85.05112878;

/** Web Mercator normalised to the unit square: x east from -180°, y south from the top. */
export function mercator(lat: number, lng: number): [number, number] {
	const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
	const sin = Math.sin((clamped * Math.PI) / 180);
	return [lng / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
}

/**
 * Douglas-Peucker without recursion: the indices of the points to keep, first and last
 * always included. Distances are to the segment, not the infinite line.
 */
export function simplifyIndices(
	xs: ArrayLike<number>,
	ys: ArrayLike<number>,
	tolerance: number
): number[] {
	const n = xs.length;
	if (n <= 2) return Array.from({ length: n }, (_, i) => i);
	const keep = new Uint8Array(n);
	keep[0] = keep[n - 1] = 1;
	const tolerance2 = tolerance * tolerance;
	const stack = [0, n - 1];
	while (stack.length) {
		const last = stack.pop()!;
		const first = stack.pop()!;
		const ax = xs[first];
		const ay = ys[first];
		const dx = xs[last] - ax;
		const dy = ys[last] - ay;
		const length2 = dx * dx + dy * dy;
		let worst = -1;
		let worstAt = -1;
		for (let i = first + 1; i < last; i++) {
			let px = xs[i] - ax;
			let py = ys[i] - ay;
			if (length2 > 0) {
				const t = Math.max(0, Math.min(1, (px * dx + py * dy) / length2));
				px -= t * dx;
				py -= t * dy;
			}
			const distance2 = px * px + py * py;
			if (distance2 > worst) {
				worst = distance2;
				worstAt = i;
			}
		}
		if (worst > tolerance2) {
			keep[worstAt] = 1;
			stack.push(first, worstAt, worstAt, last);
		}
	}
	const kept: number[] = [];
	for (let i = 0; i < n; i++) if (keep[i]) kept.push(i);
	return kept;
}

/** Numeric bucket key, unique per bucket zoom (x and y stay below 2^bucketZoom). */
export function lineBucketKey(bucketZoom: number, x: number, y: number): number {
	return x * 2 ** bucketZoom + y;
}

/** The band that draws zoom `z`: the last band serves deeper zooms too. */
export function lineBandForZoom<T extends LineBandSpec>(bands: readonly T[], z: number): T {
	return bands.find((band) => z >= band.minZoom && z <= band.maxZoom) ?? bands[bands.length - 1];
}

/**
 * Bucket coordinates a tile must read: the buckets under it plus one ring around, since
 * a line is filed under the bucket of its segments' midpoints and can reach half a
 * bucket beyond it.
 */
export function lineBucketsForTile(
	band: LineBandSpec,
	z: number,
	x: number,
	y: number
): Array<[number, number]> {
	const scale = 2 ** (band.bucketZoom - z);
	const limit = 2 ** band.bucketZoom;
	const span = (tile: number): [number, number] => [
		Math.floor(tile * scale) - 1,
		Math.ceil((tile + 1) * scale)
	];
	const [x0, x1] = span(x);
	const [y0, y1] = span(y);
	const out: Array<[number, number]> = [];
	for (let bx = Math.max(0, x0); bx <= Math.min(limit - 1, x1); bx++) {
		for (let by = Math.max(0, y0); by <= Math.min(limit - 1, y1); by++) out.push([bx, by]);
	}
	return out;
}

type BucketDraft = { x: number; y: number; coords: number[]; runs: number[] };
type BandDraft = {
	spec: LineBandSpec;
	tolerance: number;
	cells: number;
	buckets: Map<number, BucketDraft>;
	points: number;
	capped: boolean;
};

/**
 * Incremental builder: the worker feeds lat,lng batches, and a polyline starts at each
 * index in `starts` and after every non-finite fix, so gaps are never bridged. Only the
 * open polyline and the simplified output are held, never the whole point stream.
 */
export type HeatmapLineBuilder = {
	add(coords: ArrayLike<number>, starts: readonly number[]): void;
	finish(): Result<HeatmapLineIndex>;
};

/**
 * The heatmap key that draws every sport's tracks in one index, the same `all` the
 * Activities filter uses. Its cache entry sits beside the per-sport ones.
 */
export const ALL_SPORTS = 'all';

/** Whether a sport has a heatmap: known to the registry and recording GPS. */
export function isHeatmapSport(sport: SportId, registry?: SportRegistry): boolean {
	const found = getSport(sport, registry);
	return found.ok && found.value.outdoorSensors.includes('gps');
}

/**
 * Start a line index for one sport, or for every sport under `ALL_SPORTS`. Sports without
 * GPS have no heatmap.
 */
export function createHeatmapLineBuilder(input: {
	sport: SportId;
	registry?: SportRegistry;
	bands?: readonly LineBandSpec[];
	maxBandPoints?: number;
}): Result<HeatmapLineBuilder> {
	if (input.sport !== ALL_SPORTS) {
		const found = getSport(input.sport, input.registry);
		if (!found.ok) return found;
		if (!found.value.outdoorSensors.includes('gps')) {
			return err('This sport does not support GPS.');
		}
	}
	const budget = input.maxBandPoints ?? MAX_LINE_POINTS_PER_BAND;
	const bands: BandDraft[] = (input.bands ?? HEATMAP_LINE_BANDS).map((spec) => ({
		spec,
		tolerance: spec.tolerancePx / (HEATMAP_TILE_SIZE * 2 ** spec.maxZoom),
		cells: 2 ** spec.bucketZoom,
		buckets: new Map(),
		points: 0,
		capped: false
	}));
	let xs: number[] = [];
	let ys: number[] = [];
	let fixes = 0;
	let fixCapped = false;

	/** File one simplified polyline into a band, splitting runs at bucket changes. */
	const fileLine = (band: BandDraft, lx: number[], ly: number[]) => {
		if (band.capped) return;
		// Pieces no longer than half a bucket, so the one-bucket ring around a tile
		// always reaches every piece that crosses it.
		const maxPiece = 0.5 / band.cells;
		let open: BucketDraft | null = null;
		for (let i = 1; i < lx.length; i++) {
			const ax = lx[i - 1];
			const ay = ly[i - 1];
			const bx = lx[i];
			const by = ly[i];
			const pieces = Math.max(
				1,
				Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / maxPiece)
			);
			for (let p = 0; p < pieces; p++) {
				// Charge the budget for the points actually emitted, never an estimate: one
				// long leg emits far more pieces than the simplified polyline has vertices.
				if (band.points + 2 > budget) {
					band.capped = true;
					return;
				}
				const sx = ax + ((bx - ax) * p) / pieces;
				const sy = ay + ((by - ay) * p) / pieces;
				const ex = ax + ((bx - ax) * (p + 1)) / pieces;
				const ey = ay + ((by - ay) * (p + 1)) / pieces;
				const cx = Math.floor(((sx + ex) / 2) * band.cells);
				const cy = Math.floor(((sy + ey) / 2) * band.cells);
				const key = lineBucketKey(band.spec.bucketZoom, cx, cy);
				let bucket = band.buckets.get(key);
				if (!bucket) {
					bucket = { x: cx, y: cy, coords: [], runs: [] };
					band.buckets.set(key, bucket);
				}
				if (bucket !== open) {
					bucket.runs.push(bucket.coords.length / 2);
					bucket.coords.push(sx * band.cells - cx, sy * band.cells - cy);
					band.points += 1;
					open = bucket;
				}
				bucket.coords.push(ex * band.cells - cx, ey * band.cells - cy);
				band.points += 1;
			}
		}
	};

	/** Simplify the open polyline into every band, then start a new one. */
	const flush = () => {
		if (xs.length >= 2) {
			for (const band of bands) {
				const kept = simplifyIndices(xs, ys, band.tolerance);
				fileLine(
					band,
					kept.map((i) => xs[i]),
					kept.map((i) => ys[i])
				);
			}
		}
		xs = [];
		ys = [];
	};

	const add = (coords: ArrayLike<number>, starts: readonly number[]) => {
		const breaks = new Set(starts);
		for (let i = 0; i * 2 + 1 < coords.length; i++) {
			if (breaks.has(i)) flush();
			if (fixCapped) return;
			const lat = coords[i * 2];
			const lng = coords[i * 2 + 1];
			if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
				flush();
				continue;
			}
			if (fixes >= MAX_HEATMAP_POINTS) {
				fixCapped = true;
				return;
			}
			const [x, y] = mercator(lat, lng);
			xs.push(x);
			ys.push(y);
			fixes += 1;
		}
	};

	const finish = (): Result<HeatmapLineIndex> => {
		flush();
		return ok({
			sport: input.sport,
			fixes,
			capped: fixCapped || bands.some((band) => band.capped),
			bands: bands.map((band) => ({
				...band.spec,
				points: band.points,
				capped: band.capped,
				buckets: [...band.buckets.values()]
					.sort((a, b) => a.x - b.x || a.y - b.y)
					.map((bucket) => ({
						x: bucket.x,
						y: bucket.y,
						coords: Float32Array.from(bucket.coords),
						runs: Uint32Array.from(bucket.runs)
					}))
			}))
		});
	};

	return ok({ add, finish });
}

/** One-shot build from whole polylines (lat,lng pairs each); the worker uses the builder. */
export function buildHeatmapLineIndex(
	input: Parameters<typeof createHeatmapLineBuilder>[0],
	lines: readonly (readonly number[])[]
): Result<HeatmapLineIndex> {
	const builder = createHeatmapLineBuilder(input);
	if (!builder.ok) return builder;
	for (const line of lines) builder.value.add(line, [0]);
	return builder.value.finish();
}

/** The buffers of an index, to transfer instead of copy between threads. */
export function heatmapLineTransfers(index: HeatmapLineIndex): ArrayBuffer[] {
	return index.bands.flatMap((band) =>
		band.buckets.flatMap((bucket) => [
			bucket.coords.buffer as ArrayBuffer,
			bucket.runs.buffer as ArrayBuffer
		])
	);
}

/**
 * Messages that build one line index in the heatmap worker. Each `tracks` entry is one
 * track's GPS segments as stored encoded polylines, decoded in the worker, each its own
 * polyline; `lines-end` gets the one reply, a Result whose buffers are transferred.
 */
export type HeatmapLinesRequest =
	| Readonly<{ kind: 'lines-begin'; sport: SportId }>
	| Readonly<{ kind: 'lines-add'; tracks: readonly (readonly string[])[] }>
	| Readonly<{ kind: 'lines-end' }>;

/** One cached line index; `builtAt` is the caller's clock reading. */
export type StoredHeatmapLines = HeatmapLineIndex &
	Readonly<{
		/** `lines:v<version>:<sport>:<inputHash>`; one live entry per sport. */
		id: string;
		version: number;
		inputHash: string;
		builtAt: number;
	}>;

/** The cache id of one sport's index for one input; a new version or input misses. */
export function heatmapLinesCacheId(sport: SportId, inputHash: string): string {
	return `lines:v${HEATMAP_LINES_VERSION}:${sport}:${inputHash}`;
}

/** Geographic edges of everything an index draws, or null when it draws nothing. */
export function lineIndexBounds(
	index: Pick<HeatmapLineIndex, 'bands'>
): { south: number; west: number; north: number; east: number } | null {
	const band = index.bands[0];
	if (!band) return null;
	const cells = 2 ** band.bucketZoom;
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const bucket of band.buckets) {
		for (let i = 0; i < bucket.coords.length; i += 2) {
			const x = (bucket.x + bucket.coords[i]) / cells;
			const y = (bucket.y + bucket.coords[i + 1]) / cells;
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
	}
	if (minX === Infinity) return null;
	const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
	return { south: lat(maxY), north: lat(minY), west: minX * 360 - 180, east: maxX * 360 - 180 };
}
