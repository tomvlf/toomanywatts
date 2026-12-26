// SPDX-License-Identifier: Apache-2.0
/**
 * @file What is stored about a known climb.
 */

import type { LatLng } from '$lib/shared-kernel/value-objects';

/** The licences named-climb catalog data is published under. */
export type NamedClimbLicense = 'CC-BY-4.0' | 'ODbL-1.0' | 'CC0-1.0';

/** Catalog metadata shared by ports and projections without exposing the file parser. */
export type NamedClimbCatalogEntry = Readonly<{
	/** The unique name of the climb. */
	id: string;
	/** The name on screen. */
	name: string;
	/** Other names for the same climb. */
	aliases: readonly string[];
	/** Which side of the climb it is. */
	variant?: string;
	/** The country. */
	country: string;
	/** Points along the road, from foot to top. */
	checkpoints: readonly LatLng[];
	/** Its length, in metres. */
	lengthM: number;
	/** The numbers its source gives. */
	published?: Readonly<{
		/** Metres climbed. */
		gainM?: number;
		/** The average steepness, in percent. */
		avgGrade?: number;
		/** The steepest part, in percent. */
		maxGrade?: number;
		/** How heavy it is. */
		category?: 'HC' | '1' | '2' | '3' | '4';
		/** What the road is made of, such as cobbles. */
		surface?: string;
	}>;
	/** Its number in Wikidata, an open list of facts. */
	wikidata?: string;
	/** `athlete`: named on this device from one of the athlete's own ascents (plan step 6.1). */
	source: 'cycletrip' | 'osm' | 'manual' | 'athlete';
	/** Null only for athlete-named climbs: their name and path are the athlete's own data. */
	licence: NamedClimbLicense | null;
}>;

/** A box in degrees, used to fetch only the climbs near a track. */
export type NamedClimbCatalogBBox = Readonly<{
	/** The southern edge. */
	south: number;
	/** The western edge. */
	west: number;
	/** The northern edge. */
	north: number;
	/** The eastern edge. */
	east: number;
}>;

/** The catalog index: its version and the per-country packs fetched on demand. */
export type NamedClimbCatalogManifest = Readonly<{
	/** The version of this file's form. */
	format: 1;
	/** The version of the list. */
	version: string;
	/** How many climbs there are. */
	count: number;
	/** The files, one for each country. */
	packs: readonly Readonly<{
		/** The country. */
		country: string;
		/** The name of the file. */
		file: string;
		/** A short code that changes when the file changes. */
		hash: string;
		/** The size of the file, in bytes. */
		bytes: number;
		/** How many climbs are in the file. */
		count: number;
		/** The part of the map the file covers. */
		bbox: NamedClimbCatalogBBox;
		/** What may be done with the data. */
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
