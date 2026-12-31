#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Heights along the catalog's climbs, from Copernicus EU-DEM through api.opentopodata.org, with the
// global SRTM grid as a fallback for roads where the European grid has voids or sees a pitch no
// trainer road may have. Run by hand; the result is committed and the app itself never asks a height
// service. Only the catalog's public roads are sent, never a ridden track. A re-run keeps the
// profiles already in climb-heights.json and only asks for the climbs that are missing there. Every
// climb is asked: a published gain anchors the shape however far the grid is off. A profile is
// refused only when neither grid shows a rise on the road, or when both see a steepest grade beyond
// what a trainer road may have. The service allows 100 points a request, one request a second, 1,000
// a day. Every answer is kept in the cache folder, so running it again the next day continues.
// Usage: node scripts/sample-climb-heights.mjs <cache folder> [most requests, default 950]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The folder for the answers, and the most questions to ask. */
const [cache, most = '950'] = process.argv.slice(2);
if (!cache) {
	console.error('Usage: sample-climb-heights.mjs <cache folder> [most requests]');
	process.exit(2);
}
mkdirSync(cache, { recursive: true });
/** The folder with the climbs. */
const DATA = new URL('../src/lib/contexts/analysis/data/', import.meta.url);
/** The European grid, 25 m cells. */
const SERVICE = 'https://api.opentopodata.org/v1/eudem25m';
/** The global grid, asked for the same points when the European one cannot serve the road. */
const FALLBACK_SERVICE = 'https://api.opentopodata.org/v1/srtm30m';
/** The most points in one question. */
const REQUEST_POINTS = 100;
/** The grid has 25 m cells: closer samples say nothing new. */
const STEP_M = 25;
/** How many heights are kept for each climb. */
const HEIGHT_POINTS = 61;
/** The steepest grade a trainer road may have, in percent; the app's tests enforce the same bound. */
const GRADE_LIMIT = 40;

/** All known climbs. */
const climbs = readdirSync(new URL('climbs/', DATA))
	.filter((name) => /^[a-z]{2}\.json$/.test(name))
	.flatMap((name) => JSON.parse(readFileSync(new URL(`climbs/${name}`, DATA), 'utf8')));

/** The distance between two places, in metres. */
const metres = (a, b) =>
	Math.hypot(
		(a.lat - b.lat) * 111_195,
		(a.lng - b.lng) * 111_195 * Math.cos((a.lat * Math.PI) / 180)
	);
/** The value at `x` on the line through the points (xs, ys). */
function at(xs, ys, x) {
	let k = 1;
	while (k < xs.length - 1 && xs[k] < x) k++;
	const t = (x - xs[k - 1]) / (xs[k] - xs[k - 1] || 1);
	return ys[k - 1] + (ys[k] - ys[k - 1]) * Math.min(1, Math.max(0, t));
}
/** Points at equal distances from foot to top. */
function places({ checkpoints: road }) {
	const along = [0];
	for (let i = 1; i < road.length; i++) along.push(along[i - 1] + metres(road[i - 1], road[i]));
	const total = along.at(-1);
	const count = Math.max(2, Math.min(REQUEST_POINTS, Math.round(total / STEP_M) + 1));
	const [lats, lngs] = [road.map((p) => p.lat), road.map((p) => p.lng)];
	return Array.from({ length: count }, (_, i) => {
		const x = (i / (count - 1)) * total;
		return `${at(along, lats, x).toFixed(6)},${at(along, lngs, x).toFixed(6)}`;
	});
}

/** The file with the European answer for a climb. */
const file = (climb) => join(cache, `${climb.id.replace(/\W+/g, '-')}.json`);
/** The file with the global answer, kept beside it when the European one cannot serve the road. */
const fallbackFile = (climb) => join(cache, `${climb.id.replace(/\W+/g, '-')}.srtm.json`);
/** True when an answer has a void: the grid knows no height at a point. */
const voidous = (raw) => !raw.every((value) => typeof value === 'number');
/** The profiles an earlier run kept; a re-run adds to them and never drops them. */
const heightsFile = new URL('climb-heights.json', DATA);
const kept = existsSync(heightsFile) ? JSON.parse(readFileSync(heightsFile, 'utf8')) : {};
/** Every climb an earlier run did not keep. */
const wanted = climbs.filter((climb) => kept[climb.id] === undefined);
// The Low Countries and Luxembourg first, then the biggest climbs.
const NEAR = new Set(['BE', 'NL', 'LU']);
/** First fit: short climbs fill up the request of a longer one. */
function plan(parts) {
	const requests = [];
	for (const part of parts) {
		const room = requests.find((request) => request.size + part.points.length <= REQUEST_POINTS);
		if (room) {
			room.parts.push(part);
			room.size += part.points.length;
		} else requests.push({ parts: [part], size: part.points.length });
	}
	return requests;
}
/** Asks one grid for the points of each request and keeps the answers. */
async function ask(service, requests, answerFile) {
	for (const { parts } of requests.slice(0, Number(most))) {
		const answer = await fetch(service, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				locations: parts.flatMap(({ points }) => points).join('|'),
				interpolation: 'cubic'
			})
		});
		if (!answer.ok) {
			console.error(`The service answered HTTP ${answer.status}; run again later to continue.`);
			break;
		}
		const heights = (await answer.json()).results.map((result) => result.elevation);
		let from = 0;
		for (const { climb, points } of parts) {
			writeFileSync(answerFile(climb), JSON.stringify(heights.slice(from, from + points.length)));
			from += points.length;
		}
		await new Promise((done) => setTimeout(done, 1100));
	}
}
/** The climbs that were not asked yet. */
const missing = wanted
	.filter((climb) => !existsSync(file(climb)))
	.sort((a, b) => NEAR.has(b.country) - NEAR.has(a.country) || b.lengthM - a.lengthM)
	.map((climb) => ({ climb, points: places(climb) }));
const requests = plan(missing);
console.log(
	`${wanted.length} climbs wanted, ${missing.length} to ask in ${requests.length} requests`
);
await ask(SERVICE, requests, file);

/** Steep slopes beside the road leak into the grid, so average over the neighbours. */
function smoothed(raw, total) {
	const last = raw.length - 1;
	const reach = Math.round((Math.max(90, Math.min(500, total / 25)) / total) * last);
	return raw.map((_, i) => {
		const r = Math.min(Math.max(1, reach), i, last - i);
		const near = raw.slice(i - r, i + r + 1);
		return near.reduce((sum, value) => sum + value, 0) / near.length;
	});
}
/** The kept heights of one answer, or null when the grid shows no rise on the road. */
function profile(raw, climb) {
	if (voidous(raw)) return null;
	const line = smoothed(raw, climb.lengthM);
	const net = line.at(-1) - line[0];
	if (net <= 0) return null;
	const published = climb.published?.gainM ?? null;
	const scale = published === null ? 1 : published / net;
	const xs = line.map((_, i) => i / (line.length - 1));
	return Array.from({ length: HEIGHT_POINTS }, (_, i) =>
		Math.round((line[0] + (at(xs, line, i / (HEIGHT_POINTS - 1)) - line[0]) * scale) * 10)
	);
}
/** The steepest grade between two kept heights, in percent. */
function steepest(heights, lengthM) {
	const step = lengthM / (HEIGHT_POINTS - 1);
	let most = 0;
	for (let i = 0; i < heights.length - 1; i++)
		most = Math.max(most, (Math.abs(heights[i + 1] - heights[i]) / 10 / step) * 100);
	return most;
}

/** Roads the European answer cannot serve: voids, or a pitch beyond the trainer bound. */
const voided = wanted
	.filter((climb) => existsSync(file(climb)) && !existsSync(fallbackFile(climb)))
	.filter((climb) => {
		const raw = JSON.parse(readFileSync(file(climb), 'utf8'));
		const candidate = profile(raw, climb);
		return !candidate || steepest(candidate, climb.lengthM) > GRADE_LIMIT;
	})
	.map((climb) => ({ climb, points: places(climb) }));
if (voided.length) {
	const fallbackRequests = plan(voided);
	console.log(
		`${voided.length} roads need the global grid, in ${fallbackRequests.length} requests`
	);
	await ask(FALLBACK_SERVICE, fallbackRequests, fallbackFile);
}

/** The heights that are good enough to keep, beside the ones earlier runs kept. */
const stored = { ...kept };
/** How many were kept now, refused or still wait. */
const count = { stored: 0, sampledGain: 0, refused: 0, waiting: 0 };
for (const climb of wanted) {
	const primary = existsSync(file(climb)) ? JSON.parse(readFileSync(file(climb), 'utf8')) : null;
	const fallback = existsSync(fallbackFile(climb))
		? JSON.parse(readFileSync(fallbackFile(climb), 'utf8'))
		: null;
	// The finer European grid wins when it gives an honest profile; the global one fills voids
	// and pitches beyond the trainer bound. Neither answer may serve the road.
	let heights = null;
	for (const raw of [primary, fallback]) {
		if (!raw) continue;
		const candidate = profile(raw, climb);
		if (candidate && steepest(candidate, climb.lengthM) <= GRADE_LIMIT) {
			heights = candidate;
			break;
		}
	}
	if (!heights) {
		if (primary || fallback) count.refused++;
		else count.waiting++;
		continue;
	}
	stored[climb.id] = heights;
	count.stored++;
	if ((climb.published?.gainM ?? null) === null) count.sampledGain++;
}
/** The lines of the file, in a fixed order. */
const rows = Object.keys(stored)
	.sort()
	.map((id) => `${JSON.stringify(id)}:${JSON.stringify(stored[id])}`);
writeFileSync(heightsFile, `{\n${rows.join(',\n')}\n}\n`);
console.log(
	`${count.stored} newly stored (${count.sampledGain} with our own gain), ${count.refused} refused, ` +
		`${count.waiting} not asked yet, ${Object.keys(kept).length} kept from earlier runs`
);
