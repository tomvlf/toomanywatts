// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the known climbs and the athlete's own climbs together in one list.
 */

import { type ID, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { areaName, areaOf, type Area } from './areas';
import type { WorldBox } from './heatmap-overview';
import { mercator } from './mercator';
import { climbCategory, type ClimbCategory } from './stats';

/** What every climb on the climbs page has, wherever it comes from. */
type ClimbShape = Readonly<{
	/** Catalog ID, or `group:<groupId>` for a climb only the athlete has. */
	id: ID;
	/** Null for a detected climb nobody named. */
	name: string | null;
	/** "from Bédoin", "north side", or null. */
	side: string | null;
	/** The area it is in; null outside every area. */
	area: Area | null;
	/** How heavy it is. */
	category: ClimbCategory;
	/** Its length, in metres. */
	lengthM: number;
	/** Metres climbed; null when unknown. */
	gainM: number | null;
	/** True when the gain is ours from a height grid, not published or ridden. */
	gainSampled: boolean;
	/** Percent; null without a gain. */
	avgGrade: number | null;
	/** The steepest part, in percent; null when unknown. */
	maxGrade: number | null;
	/** Heights in decimetres at equal distances, foot to top; null when unknown. */
	heights: Int16Array | null;
	/** Foot to top on the Web Mercator world square: x and y in turn. */
	road: Float64Array;
	/** The rectangle on the map around it. */
	box: WorldBox;
	/** Lower case without accents: name, side, aliases, area and category. */
	words: string;
}>;

/** One catalog climb, prepared in the worker. */
export type CatalogClimb = ClimbShape & Readonly<{ name: string }>;

/** One climb of the page: a catalog climb with the athlete's rides on it, or one of their own. */
export type AtlasClimb = ClimbShape &
	Readonly<{
		/** How many times it was ridden. */
		rides: number;
		/** The best time, in milliseconds; null when unknown. */
		bestMs: number | null;
		/** When it was last ridden, in Unix ms; null when never or undated. */
		lastMs: number | null;
		/** The stored ascent for naming and the detail page; null if it was never detected. */
		climbId: ID | null;
		/** True when the athlete named it or may name it: no catalog knows this hill. */
		own: boolean;
		/** On the athlete's list of climbs to ride; only a catalog climb can be. */
		wished: boolean;
	}>;

/** A climb as a road for the indoor trainer: the athlete's own ascent of it, or the known climb. */
export type ClimbRoad = Readonly<{ kind: 'climb' | 'catalog-climb'; id: ID }>;

/** The ground of the map on the world square: x and y in turn. */
export type AtlasGround = Readonly<{
	/** The outlines of the land. */
	land: readonly Float64Array[];
	/** The lines of the rivers. */
	rivers: readonly Float64Array[];
	/** The towns with their places. */
	towns: readonly Readonly<{ name: string; x: number; y: number; big: boolean }>[];
}>;

/** The published climbs and the ground under them, read without the athlete's data. */
export interface ClimbAtlasPort {
	/** All known climbs. */
	climbs(): Promise<Result<readonly CatalogClimb[]>>;
	/** The land, rivers and towns. */
	ground(): Promise<Result<AtlasGround>>;
}

/** Text to search in: lower case, without accents and apostrophes. */
export const plainWords = (text: string) =>
	text
		.normalize('NFD')
		.replace(/[\u0300-\u036f’']/g, '')
		.toLowerCase();

/** A road on the world square, foot to top. */
export function worldRoad(points: readonly LatLng[]): Float64Array {
	const road = new Float64Array(points.length * 2);
	points.forEach(({ lat, lng }, i) => road.set(mercator(lat, lng), 2 * i));
	return road;
}

/** The rectangle around a road. */
function boxOf(road: Float64Array): WorldBox {
	let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
	for (let i = 0; i < road.length; i += 2) {
		west = Math.min(west, road[i]);
		east = Math.max(east, road[i]);
		north = Math.min(north, road[i + 1]);
		south = Math.max(south, road[i + 1]);
	}
	return { west, north, east, south };
}

/** A climb's own facts, before its area, box, grade and search words are worked out. */
export type ClimbFacts<Name extends string | null = string | null> = Readonly<{
	/** The unique name of the climb. */
	id: ID;
	/** The name on screen. */
	name: Name;
	/** Which side of the climb it is; null when there is one side. */
	side: string | null;
	/** Other names for the same climb. */
	aliases: readonly string[];
	/** The published category; null works it out from length and grade. */
	category: ClimbCategory;
	/** Its length, in metres. */
	lengthM: number;
	/** Metres climbed; null when unknown. */
	gainM: number | null;
	/** Whether the metres climbed come from a height map. */
	gainSampled: boolean;
	/** The steepest part, in percent; null when unknown. */
	maxGrade: number | null;
	/** Heights from foot to top; null when unknown. */
	heights: Int16Array | null;
	/** The road from foot to top. */
	road: readonly LatLng[];
}>;

/** Complete a climb's facts. An unknown gain gives no grade and no category, never a zero. */
export function shapeClimb<Name extends string | null>({
	aliases,
	road: points,
	category: published,
	...facts
}: ClimbFacts<Name>): ClimbShape & Readonly<{ name: Name }> {
	const { name, side, lengthM, gainM } = facts;
	const top = points.at(-1);
	const area = top ? areaOf(top) : null;
	const avgGrade = gainM === null ? null : (gainM / lengthM) * 100;
	const category = published ?? (avgGrade === null ? null : climbCategory(lengthM, avgGrade));
	const road = worldRoad(points);
	return {
		...facts,
		area,
		category,
		avgGrade,
		road,
		box: boxOf(road),
		words: plainWords([name, side, ...aliases, area?.name, category].filter(Boolean).join(' '))
	};
}

/** The rides a catalog climb gets: how many, the best full ascent and the last. */
export type ClimbRides = Pick<AtlasClimb, 'rides' | 'bestMs' | 'lastMs'>;

/** A hill the athlete's rides found: its own climb, or the detected form of a catalog one. */
export type DetectedHill = ClimbRides &
	Readonly<{
		/** The unique name of the ascent that was found. */
		climbId: ID;
		/** The catalog climb that names it, if any. */
		namedClimbId: ID | null;
		/** What is known about the hill. */
		facts: ClimbFacts;
	}>;

/** The values of a climb that was never ridden. */
const NEVER: ClimbRides = { rides: 0, bestMs: null, lastMs: null };

/** The climb with its area named, and found, in the active language. */
function inLanguage<T extends Pick<AtlasClimb, 'area' | 'words'>>(climb: T): T {
	const name = climb.area && areaName(climb.area);
	if (!climb.area || !name || name === climb.area.name) return climb;
	return {
		...climb,
		area: { ...climb.area, name },
		words: `${climb.words} ${plainWords(name)}`
	};
}

/**
 * One list of climbs: every catalog climb once, with the rides over it, and every hill of the
 * athlete's own that no catalog climb names. A detected hill that a catalog climb names lends
 * it its ascent instead of standing beside it; its most ridden one, if several do.
 */
export function joinAtlas(
	catalog: readonly CatalogClimb[],
	ridden: ReadonlyMap<ID, ClimbRides>,
	hills: readonly DetectedHill[],
	wishes: ReadonlySet<ID> = new Set()
): AtlasClimb[] {
	const known = new Set(catalog.map(({ id }) => id));
	const lent = new Map<ID, DetectedHill>();
	const own: AtlasClimb[] = [];
	for (const hill of hills) {
		const { climbId, namedClimbId, facts, rides, bestMs, lastMs } = hill;
		if (namedClimbId !== null && known.has(namedClimbId)) {
			const before = lent.get(namedClimbId);
			if (!before || rides > before.rides) lent.set(namedClimbId, hill);
		} else
			own.push({
				...inLanguage(shapeClimb(facts)),
				rides,
				bestMs,
				lastMs,
				climbId,
				own: namedClimbId === null,
				wished: false
			});
	}
	return [
		...catalog.map((climb) => ({
			...inLanguage(climb),
			...(ridden.get(climb.id) ?? NEVER),
			climbId: lent.get(climb.id)?.climbId ?? null,
			own: false,
			wished: wishes.has(climb.id)
		})),
		...own
	];
}

/** An area with how many climbs it has and how often the athlete rode one of them. */
export type AtlasArea = Area & Readonly<{ climbs: number; rides: number }>;

/** The areas ridden in, most rides first, then the others, most climbs first. */
export function atlasAreas(climbs: readonly AtlasClimb[]): AtlasArea[] {
	const areas = new Map<string, { id: string; name: string; climbs: number; rides: number }>();
	for (const { area, rides } of climbs) {
		if (!area) continue;
		const found = areas.get(area.id) ?? { ...area, climbs: 0, rides: 0 };
		found.climbs++;
		found.rides += rides;
		areas.set(area.id, found);
	}
	return [...areas.values()].sort((a, b) => b.rides - a.rides || b.climbs - a.climbs);
}
