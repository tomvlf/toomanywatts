// SPDX-License-Identifier: Apache-2.0
/**
 * @file The rules for the list of well-known climbs that ships with the app. The build refuses a climb
 * without a name, a road or a licence that allows us to use it.
 */

import { z } from 'zod';

/** Licences accepted for a shipped climb catalog pack. */
export const CLIMB_CATALOG_LICENSES = ['CC-BY-4.0', 'ODbL-1.0', 'CC0-1.0'] as const;

/** One position on the road. */
const latLng = z.object({
	lat: z.number().finite(),
	lng: z.number().finite()
});

/** One climb as it stands in the source file. */
const entry = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	aliases: z.array(z.string()).default([]),
	variant: z.string().min(1).optional(),
	country: z.string().length(2),
	checkpoints: z.array(latLng).min(2),
	lengthM: z.number().finite().positive(),
	published: z
		.object({
			gainM: z.number().finite().nonnegative().optional(),
			avgGrade: z.number().finite().optional(),
			maxGrade: z.number().finite().optional(),
			category: z.enum(['HC', '1', '2', '3', '4']).optional(),
			surface: z.string().min(1).optional()
		})
		.optional(),
	wikidata: z.string().min(1).optional(),
	source: z.enum(['cycletrip', 'osm', 'manual']),
	licence: z.enum(CLIMB_CATALOG_LICENSES)
});

/** The schema of a climb catalog source file; it also refuses duplicate IDs. */
export const climbCatalogEntriesSchema = z.array(entry).superRefine((entries, context) => {
	const seen = new Set<string>();
	for (const [index, item] of entries.entries()) {
		if (seen.has(item.id))
			context.addIssue({
				code: 'custom',
				message: `Duplicate named-climb ID ${item.id}`,
				path: [index, 'id']
			});
		seen.add(item.id);
	}
});

/** One climb in the shipped catalog, as the schema accepts it. */
export type ClimbCatalogEntry = z.infer<typeof entry>;

/** Validate source entries before a build writes a shipped pack or exposes a name. */
export function parseClimbCatalogEntries(
	value: unknown
): { ok: true; value: readonly ClimbCatalogEntry[] } | { ok: false; error: string } {
	const result = climbCatalogEntriesSchema.safeParse(value);
	return result.success
		? { ok: true, value: result.data }
		: { ok: false, error: result.error.issues.map((issue) => issue.message).join('; ') };
}

/** A box in degrees around a set of climbs. */
export type ClimbCatalogBBox = Readonly<{
	/** The southernmost latitude. */
	south: number;
	/** The westernmost longitude. */
	west: number;
	/** The northernmost latitude. */
	north: number;
	/** The easternmost longitude. */
	east: number;
}>;

/** The catalog index: its version, the climbs page's two files and the per-country packs. */
export type ClimbCatalogManifest = Readonly<{
	/** Which layout the file has, so that an older app can refuse a newer file. */
	format: 1;
	/** Changes whenever the climbs change. */
	version: string;
	/** The number of climbs. */
	count: number;
	/** File names of the climbs page's data (`climb-map.ts`). */
	map: string;
	/** File name of the land, rivers and towns under the climbs. */
	ground: string;
	/** One file per country, so that a phone only downloads the countries someone rides in. */
	packs: readonly Readonly<{
		/** The two-letter country code. */
		country: string;
		file: string;
		/** The checksum of the file, to notice a damaged download. */
		hash: string;
		/** The size of the file. */
		bytes: number;
		/** The number of climbs in the file. */
		count: number;
		/** The area the climbs lie in. */
		bbox: ClimbCatalogBBox;
		licences: readonly (typeof CLIMB_CATALOG_LICENSES)[number][];
	}>[];
}>;

/** Geographic box for a track or catalog pack. */
export function catalogBBox(
	points: readonly { lat: number; lng: number }[]
): ClimbCatalogBBox | null {
	if (!points.length) return null;
	let south = Infinity;
	let west = Infinity;
	let north = -Infinity;
	let east = -Infinity;
	for (const point of points) {
		south = Math.min(south, point.lat);
		west = Math.min(west, point.lng);
		north = Math.max(north, point.lat);
		east = Math.max(east, point.lng);
	}
	return { south, west, north, east };
}

/** Two geographic boxes intersect, with no invented success or fallback match. */
export function catalogBoxesIntersect(
	a: ClimbCatalogBBox,
	b: ClimbCatalogBBox,
	marginLat = 0,
	marginLng = 0
): boolean {
	return (
		a.south - marginLat <= b.north &&
		b.south - marginLat <= a.north &&
		a.west - marginLng <= b.east &&
		b.west - marginLng <= a.east
	);
}
