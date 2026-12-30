// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';

/**
 * A year of made-up rides around Oudenaarde. They go up real climbs, along the catalog's own roads,
 * so the app finds and names them by itself; the roads in between are invented.
 */
type Point = readonly [lat: number, lng: number];
type Hill = Readonly<{ road: readonly Point[]; gainM: number }>;

const METRES = (Math.PI * 6_371_000) / 180;
const COS = Math.cos((50.8 * Math.PI) / 180);
const far = (a: Point, b: Point) =>
	Math.hypot((a[0] - b[0]) * METRES, (a[1] - b[1]) * METRES * COS);

/** The Belgian climbs; the file's name carries a code that changes with its content. */
const belgium = readdirSync('static/climbs').find((name) => name.startsWith('be-'))!;
const catalog = Object.values(
	JSON.parse(gunzipSync(readFileSync(`static/climbs/${belgium}`)).toString())
) as { id: string; gainM?: number; checkpoints: { lat: number; lng: number }[] }[];
const hill = (id: string, gainM?: number): Hill => {
	const found = catalog.find((climb) => climb.id === `osm:${id}`)!;
	return {
		road: found.checkpoints.map(({ lat, lng }): Point => [lat, lng]),
		gainM: found.gainM ?? gainM!
	};
};
const HILLS = {
	kwaremont: hill('oude-kwaremont', 64),
	paterberg: hill('paterberg', 46),
	koppenberg: hill('koppenberg', 62),
	taaienberg: hill('taaienberg', 48),
	eikenberg: hill('eikenberg'),
	edelare: hill('edelareberg'),
	berendries: hill('berendries', 65),
	houte: hill('berg-ten-houte'),
	knokteberg: hill('knokteberg'),
	kanarieberg: hill('kanarieberg'),
	stene: hill('berg-ten-stene'),
	kortekeer: hill('kortekeer'),
	leberg: hill('keiweg-leberg'),
	boigneberg: hill('boigneberg'),
	/** In no catalog: the app finds it, and the rider gives it a name. */
	own: {
		road: [
			[50.8705, 3.527],
			[50.8722, 3.5243],
			[50.8745, 3.5228],
			[50.8766, 3.5206]
		],
		gainM: 47
	}
} satisfies Record<string, Hill>;
type Name = keyof typeof HILLS;

/** The rides, two a week; a few more roads join every month. */
const ROUTES: readonly (readonly Name[])[] = [
	['edelare', 'eikenberg'],
	['koppenberg', 'taaienberg', 'eikenberg'],
	['kwaremont', 'paterberg', 'koppenberg'],
	['own', 'edelare'],
	['kwaremont', 'paterberg', 'koppenberg', 'taaienberg', 'eikenberg'],
	['edelare', 'leberg', 'boigneberg'],
	['knokteberg', 'kwaremont', 'paterberg', 'kortekeer'],
	['berendries', 'stene', 'eikenberg'],
	['kanarieberg', 'houte', 'taaienberg'],
	['own', 'kwaremont', 'koppenberg'],
	['kortekeer', 'kanarieberg', 'boigneberg'],
	['leberg', 'berendries', 'houte', 'koppenberg'],
	['own', 'knokteberg', 'kwaremont', 'taaienberg'],
	['stene', 'taaienberg', 'paterberg', 'kwaremont']
];
const HOME: Point = [50.846, 3.605];
const LOW = 15;

/** The same winding road between two places, whichever way it is ridden. */
function between(from: Point, to: Point): Point[] {
	const back = from[0] > to[0];
	const [a, b] = back ? [to, from] : [from, to];
	const seed = Math.sin(a[0] * 9173 + b[1] * 4421) * 10;
	const length = far(a, b);
	const steps = Math.max(2, Math.round(length / 90));
	const road = Array.from({ length: steps + 1 }, (_, i): Point => {
		const t = i / steps;
		const ends = Math.sin(Math.PI * t);
		const side =
			ends *
			(0.11 * Math.sin(2 * Math.PI * t + seed) +
				0.05 * Math.sin(7 * Math.PI * t + seed * 3) +
				0.02 * Math.sin(17 * Math.PI * t + seed * 5));
		return [
			a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) * COS * side,
			a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / COS) * side
		];
	});
	return back ? road.reverse() : road;
}

/** One ride as the app stores it: a point per 20 m, faster uphill as the year goes on. */
function track(number: number, startedAt: number, names: readonly Name[], fit: number) {
	const line: { at: Point; high: number }[] = [{ at: HOME, high: LOW }];
	const go = (road: readonly Point[], from: number, to: number, share = 1) => {
		const total = road.slice(1).reduce((sum, at, i) => sum + far(road[i]!, at), 0);
		let done = 0;
		for (let i = 1; i < road.length; i++) {
			const [a, b] = [road[i - 1]!, road[i]!];
			const length = far(a, b);
			const parts = Math.max(1, Math.round(length / 20));
			for (let k = 1; k <= parts; k++) {
				const t = k / parts;
				const part = Math.min(1, (done + length * t) / total / share);
				// Uphill it is easy at the foot and at the top, and steep in between.
				const steep = to > from ? part - Math.sin(2 * Math.PI * part) / 11 : part;
				line.push({
					at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
					high: from + (to - from) * steep
				});
			}
			done += length;
		}
	};
	let high = LOW;
	for (const name of names) {
		const { road, gainM } = HILLS[name];
		go(between(line.at(-1)!.at, road[0]!), high, LOW, 0.7);
		go(road, LOW, LOW + gainM);
		high = LOW + gainM;
	}
	go(between(line.at(-1)!.at, HOME), high, LOW, 0.7);
	let at = startedAt;
	const points = line.map((point, i) => {
		const before = line[Math.max(0, i - 1)]!;
		const step = far(before.at, point.at);
		const grade = step ? ((point.high - before.high) / step) * 100 : 0;
		const speedMps = grade > 2 ? (5.6 - Math.min(3, grade * 0.24)) * fit : 8.4;
		at += Math.round((step / speedMps) * 1000);
		return {
			lat: point.at[0],
			lng: point.at[1],
			at,
			elevation: Math.round(point.high * 10) / 10,
			accuracy: 5,
			speedMps,
			paused: false,
			grade: null
		};
	});
	return {
		id: `road-${number}`,
		sport: 'ride',
		startedAt,
		status: 'saved',
		segments: [{ points }]
	};
}

const RIDES = 92;
/** Two rides a week in the 46 weeks up to `today`. */
export function rides(today: string) {
	const end = Date.parse(`${today}T09:00:00Z`);
	return Array.from({ length: RIDES }, (_, i) => {
		const known = Math.min(ROUTES.length, 2 + Math.floor((i / RIDES) * (ROUTES.length - 1)));
		// The newest road first, then the old ones in turn.
		const route = i % 3 === 0 ? known - 1 : (i * 5) % known;
		const fit = 0.9 + (i / RIDES) * 0.2 + 0.03 * Math.sin(i * 2.4);
		return track(i, end - Math.round((RIDES - i) * 3.5) * 86_400_000, ROUTES[route]!, fit);
	});
}

/** Put the rides in the app's own database; the page must have been open once. */
export async function seedRides(page: Page, today: string) {
	await page.evaluate(async (rows) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('outdoor.tracks', 'readwrite');
			for (const row of rows) tx.objectStore('outdoor.tracks').put(row);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, rides(today));
}

/** One ride for the welcome page's activity picture: the Kwaremont, Paterberg and Koppenberg. */
export function welcomeRide(today: string) {
	return track(100, Date.parse(`${today}T09:00:00Z`) - 2 * 86_400_000, ['kwaremont', 'paterberg', 'koppenberg'], 1);
}
