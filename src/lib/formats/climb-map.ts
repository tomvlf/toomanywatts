// SPDX-License-Identifier: Apache-2.0
import { z } from 'zod';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/**
 * The climbs page's two small files: every catalog climb with its thinned road and what is known
 * of its heights, and the ground under them (land, rivers, towns). The build encodes them, the
 * page's worker decodes them. Positions are whole numbers of 0.00001 degree, each as the step
 * from the one before, which gzip shrinks far better than plain degrees.
 */

/** Points in a height profile, at equal distances from foot to top. */
export const HEIGHT_POINTS = 61;

/** One catalog climb as the climbs page draws and lists it. */
export type MapClimb = Readonly<{
	/** The unique name of the climb, never shown. */
	id: string;
	name: string;
	/** "from Bédoin", "north side", or null. */
	side: string | null;
	/** Other names of the same climb, for searching. */
	aliases: readonly string[];
	/** Length in metres. */
	lengthM: number;
	/** Metres climbed; null when unknown. */
	gainM: number | null;
	/** True when the gain comes from sampled heights, not from a publisher. */
	gainSampled: boolean;
	/** The steepest part in %; null when unknown. */
	maxGrade: number | null;
	/** How heavy the climb is, from 4 (light) to 1 and HC (the heaviest). */
	category: 'HC' | '1' | '2' | '3' | '4' | null;
	/** `HEIGHT_POINTS` heights in whole decimetres, foot to top; null when unknown. */
	heights: readonly number[] | null;
	/** Foot to top. */
	road: readonly LatLng[];
}>;

/** A town to find your way by; a `big` one shows from farther away. */
export type Town = Readonly<{ name: string; lat: number; lng: number; big: boolean }>;

/** Land outlines and rivers as longitude and latitude in turn, and the towns. */
export type ClimbGround = Readonly<{
	/** The outlines of the land. */
	land: readonly (readonly number[])[];
	rivers: readonly (readonly number[])[];
	/** The towns that are drawn. */
	towns: readonly Town[];
}>;

/** One degree in the file's steps of 0.00001 degree. */
const SCALE = 1e5;
/** A whole number. */
const whole = z.number().int();
/** A line in the file: at least two points, each as two numbers. */
const line = z
	.array(whole)
	.min(4)
	.refine((list) => list.length % 2 === 0, 'A line needs whole points.');
/** One climb in the file. The values have no names there, only a fixed order, to keep it small. */
const climbRow = z.tuple([
	z.string().min(1),
	z.string().min(1),
	z.string().min(1).nullable(),
	z.array(z.string()),
	z.number().finite().positive(),
	z.number().finite().nonnegative().nullable(),
	z.union([z.literal(0), z.literal(1)]),
	z.number().finite().nullable(),
	z.enum(['HC', '1', '2', '3', '4']).nullable(),
	z.array(whole).length(HEIGHT_POINTS).nullable(),
	line
]);
/** The file of climbs. */
const mapFile = z.object({ format: z.literal(1), climbs: z.array(climbRow) });
/** The file with the land, rivers and towns. */
const groundFile = z.object({
	format: z.literal(1),
	land: z.array(line),
	rivers: z.array(line),
	towns: z.array(z.tuple([z.string().min(1), z.number(), z.number(), z.boolean()]))
});

/** Replace each number by the difference from the one before it, `stride` places back. */
const steps = (values: readonly number[], stride: number) =>
	values.map((value, i) => (i < stride ? value : value - values[i - stride]));
/** The reverse of `steps`: add the differences up again. */
function sums(values: readonly number[], stride: number): number[] {
	const out = [...values];
	for (let i = stride; i < out.length; i++) out[i] += out[i - stride];
	return out;
}
/** Degrees to the file's whole-number steps. */
const packLine = (degrees: readonly number[]) =>
	steps(
		degrees.map((value) => Math.round(value * SCALE)),
		2
	);
/** The file's steps back to degrees. */
const unpackLine = (packed: readonly number[]) => sums(packed, 2).map((value) => value / SCALE);

/** The first three problems of a refused file, in one line. */
const explain = (error: z.ZodError) =>
	error.issues
		.slice(0, 3)
		.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
		.join('; ');

/** Encode the climbs for `map-<hash>.json.gz`. */
export const encodeClimbMap = (climbs: readonly MapClimb[]) => ({
	format: 1 as const,
	climbs: climbs.map((climb) => [
		climb.id,
		climb.name,
		climb.side,
		climb.aliases,
		climb.lengthM,
		climb.gainM,
		climb.gainSampled ? 1 : 0,
		climb.maxGrade,
		climb.category,
		climb.heights && steps(climb.heights, 1),
		packLine(climb.road.flatMap(({ lat, lng }) => [lat, lng]))
	])
});

/** Decode `map-<hash>.json`; one row of the wrong shape refuses the whole file. */
export function decodeClimbMap(value: unknown): Result<readonly MapClimb[]> {
	const file = mapFile.safeParse(value);
	if (!file.success) return err(`The climb map is invalid: ${explain(file.error)}`);
	return ok(
		file.data.climbs.map(
			([id, name, side, aliases, lengthM, gainM, sampled, maxGrade, category, heights, packed]) => {
				const flat = unpackLine(packed);
				return {
					id,
					name,
					side,
					aliases,
					lengthM,
					gainM,
					gainSampled: sampled === 1,
					maxGrade,
					category,
					heights: heights && sums(heights, 1),
					road: Array.from({ length: flat.length / 2 }, (_, i) => ({
						lat: flat[2 * i],
						lng: flat[2 * i + 1]
					}))
				};
			}
		)
	);
}

/** Encode the ground for `ground-<hash>.json.gz`. */
export const encodeClimbGround = ({ land, rivers, towns }: ClimbGround) => ({
	format: 1 as const,
	land: land.map(packLine),
	rivers: rivers.map(packLine),
	towns: towns.map(({ name, lat, lng, big }) => [name, lat, lng, big])
});

/** Decode `ground-<hash>.json`. */
export function decodeClimbGround(value: unknown): Result<ClimbGround> {
	const file = groundFile.safeParse(value);
	if (!file.success) return err(`The climb ground is invalid: ${explain(file.error)}`);
	return ok({
		land: file.data.land.map(unpackLine),
		rivers: file.data.rivers.map(unpackLine),
		towns: file.data.towns.map(([name, lat, lng, big]) => ({ name, lat, lng, big }))
	});
}

/** Words for a side of a climb, in English and Dutch, and the English word for each. */
const DIRECTION: Readonly<Record<string, string>> = {
	north: 'north',
	south: 'south',
	east: 'east',
	west: 'west',
	noord: 'north',
	zuid: 'south',
	oost: 'east'
};
/** Those words, to search for. */
const words = Object.keys(DIRECTION).join('|');
/** Finds a side at the end of a name, such as "-north" or "-north-west". */
const SIDE = new RegExp(`^(.+?)-(${words})(?:-(${words}))?$`, 'i');

/** "Rosier-north" as "Rosier" and "north side"; other names stay whole. */
export function splitSide(name: string): Readonly<{ name: string; side: string | null }> {
	const found = SIDE.exec(name);
	if (!found) return { name, side: null };
	const [, base, first, second] = found;
	const parts = [first, second].filter(Boolean).map((word) => DIRECTION[word.toLowerCase()]);
	return { name: base.trim(), side: `${parts.join('-')} side` };
}

/** Keep the points that lie more than `metres` off the line (Douglas-Peucker). */
export function thinRoad(points: readonly LatLng[], metres: number): LatLng[] {
	if (points.length < 3) return [...points];
	const across = Math.cos((points[0].lat * Math.PI) / 180) * 111_320;
	const flat = points.map(({ lat, lng }) => [lng * across, lat * 111_320] as const);
	const keep = new Set([0, flat.length - 1]);
	const stack: [number, number][] = [[0, flat.length - 1]];
	for (let span = stack.pop(); span; span = stack.pop()) {
		const [a, b] = span;
		const [dx, dy] = [flat[b][0] - flat[a][0], flat[b][1] - flat[a][1]];
		const long = dx * dx + dy * dy || 1e-9;
		let [most, at] = [metres, -1];
		for (let i = a + 1; i < b; i++) {
			const [x, y] = [flat[i][0] - flat[a][0], flat[i][1] - flat[a][1]];
			const t = Math.max(0, Math.min(1, (x * dx + y * dy) / long));
			const off = Math.hypot(x - t * dx, y - t * dy);
			if (off > most) [most, at] = [off, i];
		}
		if (at > 0) {
			keep.add(at);
			stack.push([a, at], [at, b]);
		}
	}
	return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}
