// SPDX-License-Identifier: Apache-2.0
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** The licences named-climb catalog data is published under. */
export type NamedClimbLicense = 'CC-BY-4.0' | 'ODbL-1.0' | 'CC0-1.0';

/** Catalog metadata shared by ports and projections without exposing the file parser. */
export type NamedClimbCatalogEntry = Readonly<{
	id: string;
	name: string;
	aliases: readonly string[];
	variant?: string;
	country: string;
	checkpoints: readonly LatLng[];
	lengthM: number;
	published?: Readonly<{
		gainM?: number;
		avgGrade?: number;
		maxGrade?: number;
		category?: 'HC' | '1' | '2' | '3' | '4';
		surface?: string;
	}>;
	wikidata?: string;
	/** `athlete`: named on this device from one of the athlete's own ascents (plan step 6.1). */
	source: 'cycletrip' | 'osm' | 'manual' | 'athlete';
	/** Null only for athlete-named climbs: their name and path are the athlete's own data. */
	licence: NamedClimbLicense | null;
}>;

/** A box in degrees, used to fetch only the climbs near a track. */
export type NamedClimbCatalogBBox = Readonly<{
	south: number;
	west: number;
	north: number;
	east: number;
}>;

/** The catalog index: its version and the per-country packs fetched on demand. */
export type NamedClimbCatalogManifest = Readonly<{
	format: 1;
	version: string;
	count: number;
	packs: readonly Readonly<{
		country: string;
		file: string;
		hash: string;
		bytes: number;
		count: number;
		bbox: NamedClimbCatalogBBox;
		licences: readonly NamedClimbLicense[];
	}>[];
}>;

/** Box for one uninterrupted track or catalog pack, without file-format knowledge. */
export function namedCatalogBBox(points: readonly LatLng[]): NamedClimbCatalogBBox | null {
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

/** Whether a track box intersects a catalog pack box; margins are not fallback matches. */
export function namedCatalogBoxesIntersect(
	a: NamedClimbCatalogBBox,
	b: NamedClimbCatalogBBox
): boolean {
	return a.south <= b.north && b.south <= a.north && a.west <= b.east && b.west <= a.east;
}
