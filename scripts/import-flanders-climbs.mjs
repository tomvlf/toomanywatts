#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Build the Flemish named climbs from their curated source records: each record names the
// road's OpenStreetMap ways in riding order, its foot and its top.
//
//   node scripts/import-flanders-climbs.mjs            rebuild be.json from the records
//   node scripts/import-flanders-climbs.mjs --heights  also read foot and top heights from
//                                                      the official Flemish elevation model
//
// Both need the network: OpenStreetMap through Overpass, heights from Digitaal Vlaanderen.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The full path of a file in this project. */
const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
/** The folder with the climbs. */
const DATA = root('src/lib/contexts/analysis/data/climbs');
/** The folder for answers that were downloaded before. */
const CACHE = root('node_modules/.cache/flanders-climbs');
/** The list of climbs that was made by hand. */
const RECORDS = join(DATA, 'flanders-roads.source.json');
/** The file with the climbs of Belgium. */
const PACK = join(DATA, 'be.json');
/** Roads to test with. */
const FIXTURES = join(DATA, 'fixtures/be-roads.json');
/** The service that knows the roads. */
const OVERPASS = 'https://overpass-api.de/api/interpreter';
/** The service that knows the heights. */
const ELEVATION = 'https://geo.api.vlaanderen.be/DHMV/wms';
/** The distance between two points on a road, in metres. */
const SPACING_M = 30;
/** How far a recorded foot or top may lie from the current road before the import stops. */
const MAX_DRIFT_M = 15;
/** How this script introduces itself to those services. */
const HEADERS = { 'User-Agent': 'climb-research/1.0' };

/** The distance between two places, in metres. */
function metres(a, b) {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
	return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** The length of a road, in metres. */
const lengthOf = (points) =>
	points.slice(1).reduce((sum, point, index) => sum + metres(points[index], point), 0);

/** Asks for roads, and keeps the answer for next time. */
async function fetchWays(ids) {
	await mkdir(CACHE, { recursive: true });
	const key = createHash('sha256').update(ids.join(',')).digest('hex').slice(0, 16);
	const cached = join(CACHE, `ways-${key}.json`);
	try {
		return JSON.parse(await readFile(cached, 'utf8'));
	} catch {
		// Cache miss: read the ways below.
	}
	const query = `[out:json][timeout:55];way(id:${ids.join(',')});out body geom;`;
	const response = await fetch(OVERPASS, {
		method: 'POST',
		headers: HEADERS,
		body: new URLSearchParams({ data: query })
	});
	if (!response.ok) throw new Error(`OpenStreetMap: HTTP ${response.status}`);
	const json = await response.json();
	await writeFile(cached, JSON.stringify(json));
	return json;
}

/** The closest spot on a line: its position and the index of the segment it lies on. */
function project(points, target) {
	const scale = Math.cos((target.lat * Math.PI) / 180);
	let best = null;
	for (let index = 0; index < points.length - 1; index++) {
		const a = points[index];
		const b = points[index + 1];
		const dx = (b.lng - a.lng) * scale;
		const dy = b.lat - a.lat;
		const square = dx * dx + dy * dy;
		const raw = square
			? ((target.lng - a.lng) * scale * dx + (target.lat - a.lat) * dy) / square
			: 0;
		const share = Math.min(1, Math.max(0, raw));
		const point = { lat: a.lat + (b.lat - a.lat) * share, lng: a.lng + (b.lng - a.lng) * share };
		const distance = metres(point, target);
		if (!best || distance < best.distance) best = { point, index, share, distance };
	}
	return best;
}

/** The part of one way between two places on it, given as segment index plus share. */
function between(way, from, to) {
	const points = way.points;
	/**
	 * Where a spot lies along the road: the number of the point before it plus the part of the way to
	 * the next.
	 */
	const place = (spot) => spot.index + spot.share;
	const forward = place(to) >= place(from);
	const [low, high] = forward ? [from, to] : [to, from];
	const inner = points.filter((_, index) => index > place(low) && index < place(high));
	const line = [low.point, ...inner, high.point];
	const direct = forward ? line : line.reverse();
	if (!way.closed) return direct;
	// A roundabout or loop can be ridden either way round: take the shorter one.
	const wrap = [...points.slice(0, -1).filter((_, index) => index > place(high))];
	const start = points.slice(0, -1).filter((_, index) => index < place(low));
	const around = [high.point, ...wrap, ...start, low.point];
	const other = forward ? around.reverse() : around;
	return lengthOf(other) < lengthOf(direct) ? other : direct;
}

/** Join a record's ways into one line from its foot to its top. */
function buildRoad(record, ways) {
	const list = record.ways.map((id) => {
		const way = ways.get(id);
		if (!way) throw new Error(`${record.id}: way ${id} no longer exists`);
		return way;
	});
	const foot = project(list[0].points, { lat: record.foot[0], lng: record.foot[1] });
	const top = project(list.at(-1).points, { lat: record.top[0], lng: record.top[1] });
	for (const [name, spot] of [
		['foot', foot],
		['top', top]
	])
		if (spot.distance > MAX_DRIFT_M)
			throw new Error(`${record.id}: ${name} is ${Math.round(spot.distance)} m off its road`);
	let at = foot;
	let road = [];
	for (const [index, way] of list.entries()) {
		let part;
		if (index === list.length - 1) part = between(way, at, top);
		else {
			const next = list[index + 1];
			const shared = way.nodes
				.map((node, spot) => ({ node, spot }))
				.filter(({ node }) => next.nodes.includes(node));
			if (!shared.length)
				throw new Error(`${record.id}: ways ${way.id} and ${next.id} do not meet`);
			part = shared
				.map(({ spot }) => between(way, at, { point: way.points[spot], index: spot, share: 0 }))
				.sort((a, b) => lengthOf(a) - lengthOf(b))[0];
			const joint = part.at(-1);
			const spot = next.points.findIndex((p) => p.lat === joint.lat && p.lng === joint.lng);
			at = { point: joint, index: spot, share: 0 };
		}
		road = road.length ? [...road, ...part.slice(1)] : part;
	}
	return road.filter(
		(point, index) =>
			index === 0 || point.lat !== road[index - 1].lat || point.lng !== road[index - 1].lng
	);
}

/**
 * Checkpoints every 30 m along the road, also on long straights: the matcher tolerates a
 * share of missed checkpoints, so even spacing makes that a share of the road.
 */
function sample(points) {
	const total = lengthOf(points);
	const step = total / Math.max(1, Math.round(total / SPACING_M));
	const out = [points[0]];
	let travelled = 0;
	for (let index = 1; index < points.length; index++) {
		const a = points[index - 1];
		const b = points[index];
		const leg = metres(a, b);
		while (out.length * step < travelled + leg && out.length * step < total - step / 2) {
			const share = (out.length * step - travelled) / leg;
			out.push({ lat: a.lat + (b.lat - a.lat) * share, lng: a.lng + (b.lng - a.lng) * share });
		}
		travelled += leg;
	}
	return [...out, points.at(-1)];
}

/** A place with seven decimals, about a centimetre. */
const rounded = ({ lat, lng }) => ({ lat: Number(lat.toFixed(7)), lng: Number(lng.toFixed(7)) });

/** Ground height from the 1 m terrain model, or null outside Flanders. */
async function groundHeight([lat, lng]) {
	const x = (lng * 20_037_508.342789244) / 180;
	const y = (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / Math.PI) * 20_037_508.342789244;
	const layer = 'DHMVII_DTM_1m';
	const url = `${ELEVATION}?${new URLSearchParams({
		service: 'WMS',
		version: '1.3.0',
		request: 'GetFeatureInfo',
		layers: layer,
		query_layers: layer,
		crs: 'EPSG:3857',
		bbox: [x - 50, y - 50, x + 50, y + 50].join(','),
		width: '100',
		height: '100',
		i: '50',
		j: '50',
		info_format: 'text/plain'
	})}`;
	const response = await fetch(url, { headers: HEADERS });
	if (!response.ok) throw new Error(`Elevation model: HTTP ${response.status}`);
	const values = (await response.text())
		.split(';')
		.map((value) => value.trim())
		.filter((value) => /^-?\d+(\.\d+)?$/.test(value))
		.map(Number);
	const height = values.at(-1);
	return height === undefined || height < -20 || height > 800 ? null : Number(height.toFixed(1));
}

/** Asks for the height of the foot and the top of each climb. */
async function readHeights(records) {
	const queue = [...records];
	await Promise.all(
		Array.from({ length: 6 }, async () => {
			for (let record = queue.shift(); record; record = queue.shift()) {
				const footM = await groundHeight(record.foot);
				const topM = await groundHeight(record.top);
				if (footM === null || topM === null) delete record.heights;
				else record.heights = { footM, topM };
			}
		})
	);
}

/** The list that was made by hand. */
const source = JSON.parse(await readFile(RECORDS, 'utf8'));
/** The numbers of all roads that are needed. */
const ids = [...new Set(source.climbs.flatMap((record) => record.ways))].sort((a, b) => a - b);
/** The roads as the service gave them. */
const osm = await fetchWays(ids);
/** The same roads, found by their number. */
const ways = new Map(
	osm.elements.map((way) => [
		way.id,
		{
			id: way.id,
			nodes: way.nodes,
			closed: way.nodes[0] === way.nodes.at(-1),
			points: way.geometry.map(({ lat, lon }) => ({ lat, lng: lon }))
		}
	])
);
if (process.argv.includes('--heights')) {
	await readHeights(source.climbs);
	await writeFile(RECORDS, `${JSON.stringify(source, null, '\t')}\n`);
}

/** The finished road of each climb. */
const roads = new Map();
/** The finished climbs. */
const built = source.climbs.map((record) => {
	const road = buildRoad(record, ways).map(rounded);
	roads.set(record.id, road);
	const lengthM = Math.round(lengthOf(road));
	const gainM = record.heights && Math.round(record.heights.topM - record.heights.footM);
	return {
		id: record.id,
		name: record.name,
		aliases: record.aliases ?? [],
		...(record.variant && { variant: record.variant }),
		country: 'BE',
		checkpoints: sample(road).map(rounded),
		lengthM,
		...(gainM && {
			published: { gainM, avgGrade: Number(((100 * gainM) / lengthM).toFixed(1)) }
		}),
		...(record.wikidata && { wikidata: record.wikidata }),
		source: 'osm',
		licence: 'ODbL-1.0'
	};
});

/** The climbs that were in the file already. */
const pack = JSON.parse(await readFile(PACK, 'utf8'));
/** All climbs, found by their unique name. */
const byId = new Map([...pack, ...built].map((entry) => [entry.id, entry]));
for (const [id, names] of Object.entries(source.addedAliases)) {
	const entry = byId.get(id);
	if (!entry) throw new Error(`Cannot add names to ${id}: it is not in the pack`);
	entry.aliases = [...new Set([...(entry.aliases ?? []), ...names])];
}
/** The climbs to write. */
const entries = [...byId.values()];
await writeFile(PACK, `${JSON.stringify(entries, null, '\t')}\n`);

/** The roads to test with that were there already. */
const fixtures = JSON.parse(await readFile(FIXTURES, 'utf8'));
/** The same roads, found by their unique name. */
const traces = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
for (const id of source.fixtures) traces.set(id, { id, points: roads.get(id) });
await writeFile(FIXTURES, `${JSON.stringify([...traces.values()], null, '\t')}\n`);
console.log(`Flanders: ${built.length} climbs from ${ways.size} OpenStreetMap ways`);
