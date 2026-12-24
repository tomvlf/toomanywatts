// SPDX-License-Identifier: Apache-2.0
// Makes data.js for the heatmap prototypes: an invented rider on real roads. Three years of rides
// and runs are routed over OpenStreetMap roads round Oudenaarde, plus one week on Mallorca, with a
// preference for quiet roads and for roads ridden before, so habits and forgotten corners appear.
// Usage: node data.build.mjs <folder>, holding four Overpass answers: fl.json and ma.json (roads:
// "out body;>;out skel qt;"), places.json (nodes) and water.json (rivers and coast: "out geom;").
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2];
if (!folder) {
	console.error('Usage: node data.build.mjs <folder with the Overpass answers>');
	process.exit(2);
}
const read = (name) => JSON.parse(readFileSync(join(folder, name), 'utf8')).elements;
let seed = 4211;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(rand() * list.length)];
const metres = (a, b) => {
	const k = Math.cos((a[1] * Math.PI) / 180);
	return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111320;
};
const hash = (a, b) => {
	let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 77, 0xc2b2ae35);
	h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
	return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const COST = {
	cycleway: 0.72,
	unclassified: 0.85,
	tertiary: 1,
	living_street: 1.1,
	residential: 1.12,
	secondary: 1.4,
	primary: 2.4
};

/** Roads as a graph of crossings: every edge keeps its bends. */
function graph(name) {
	const at = new Map();
	const uses = new Map();
	const ways = [];
	for (const e of read(name)) {
		if (e.type === 'node') at.set(e.id, [e.lon, e.lat]);
		else if (e.type === 'way') ways.push(e);
	}
	for (const w of ways)
		w.nodes.forEach((n, i) =>
			uses.set(n, (uses.get(n) ?? 0) + (i === 0 || i === w.nodes.length - 1 ? 2 : 1))
		);
	const edges = [];
	const near = new Map();
	const join = (n, e) => (near.get(n) ?? near.set(n, []).get(n)).push(e);
	for (const w of ways) {
		let line = [];
		for (const [i, n] of w.nodes.entries()) {
			line.push(n);
			if (i && (uses.get(n) > 1 || i === w.nodes.length - 1)) {
				const pts = line.map((id) => at.get(id));
				let m = 0;
				for (let k = 1; k < pts.length; k++) m += metres(pts[k - 1], pts[k]);
				const e = {
					id: edges.length,
					a: line[0],
					b: n,
					pts,
					m,
					cost: COST[w.tags.highway],
					used: 0
				};
				edges.push(e);
				join(e.a, e);
				join(e.b, e);
				line = [n];
			}
		}
	}
	// Only the network that hangs together.
	let best = new Set();
	const done = new Set();
	for (const start of near.keys()) {
		if (done.has(start)) continue;
		const part = new Set([start]);
		const todo = [start];
		while (todo.length) {
			const n = todo.pop();
			for (const e of near.get(n)) {
				const o = e.a === n ? e.b : e.a;
				if (!part.has(o)) {
					part.add(o);
					todo.push(o);
				}
			}
		}
		for (const n of part) done.add(n);
		if (part.size > best.size) best = part;
	}
	const nodes = [...best];
	const nearest = (p) => {
		let [found, gap] = [null, Infinity];
		for (const n of nodes) {
			const d = metres(p, at.get(n));
			if (d < gap) [found, gap] = [n, d];
		}
		return found;
	};
	return { at, near, edges, nearest };
}

/** Cheapest way between two crossings (A* on a binary heap). */
function route(g, from, to, salt, seen) {
	const goal = g.at.get(to);
	const cost = new Map([[from, 0]]);
	const back = new Map();
	const heap = [[0, from]];
	const push = (item) => {
		let i = heap.push(item) - 1;
		while (i && heap[(i - 1) >> 1][0] > heap[i][0]) {
			const p = (i - 1) >> 1;
			[heap[p], heap[i]] = [heap[i], heap[p]];
			i = p;
		}
	};
	const pop = () => {
		const top = heap[0];
		const last = heap.pop();
		if (heap.length) {
			heap[0] = last;
			for (let i = 0; ;) {
				let c = 2 * i + 1;
				if (c >= heap.length) break;
				if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
				if (heap[c][0] >= heap[i][0]) break;
				[heap[c], heap[i]] = [heap[i], heap[c]];
				i = c;
			}
		}
		return top;
	};
	const closed = new Set();
	while (heap.length) {
		const [, n] = pop();
		if (n === to) break;
		if (closed.has(n)) continue;
		closed.add(n);
		for (const e of g.near.get(n)) {
			const o = e.a === n ? e.b : e.a;
			const habit = 1 - 0.3 * Math.min(1, e.used / 6);
			const c =
				cost.get(n) +
				e.m * e.cost * habit * (0.6 + 0.9 * hash(e.id, salt)) * (seen.has(e.id) ? 2.6 : 1);
			if (c < (cost.get(o) ?? Infinity)) {
				cost.set(o, c);
				back.set(o, [n, e]);
				push([c + metres(g.at.get(o), goal) * 0.42, o]);
			}
		}
	}
	const path = [];
	for (let n = to; n !== from;) {
		const step = back.get(n);
		if (!step) return [];
		path.push(step[1]);
		n = step[0];
	}
	return path.reverse();
}

const spots = read('places.json').map((e) => ({
	name: e.tags.name.split(' - ')[0],
	kind: e.tags.place,
	at: [e.lon, e.lat]
}));
const DAY = 86_400_000;
const START = Date.UTC(2024, 0, 6);
const TODAY = Date.UTC(2026, 11, 24);
const FL = graph('fl.json');
const MA = graph('ma.json');
const HOME = [3.6085, 50.8462];
const cache = new Map();
const node = (g, name) => {
	const key = `${g === FL}${name}`;
	if (cache.has(key)) return cache.get(key);
	const spot = Array.isArray(name)
		? { at: name }
		: spots.find((s) => s.name === name && (g === FL ? s.at[1] > 45 : s.at[1] < 45));
	if (!spot) throw new Error(`No place called ${name}`);
	const n = g.nearest(spot.at);
	cache.set(key, n);
	return n;
};
// Name, places on the way, weight, first day, last day.
const LOOPS = [
	['Kwaremont loop', ['Melden', 'Berchem', 'Kwaremont', 'Etikhove', 'Leupegem'], 13],
	['Schelde to Gavere', ['Eine', 'Zingem', 'Gavere', 'Asper', 'Heurne'], 12],
	['Koppenberg and Taaienberg', ['Melden', 'Nukerke', 'Etikhove', 'Schorisse', 'Mater'], 9],
	['Zwalm valley', ['Ename', 'Welden', 'Munkzwalm', 'Sint-Maria-Horebeke', 'Mater'], 9],
	['Schelde to Avelgem', ['Petegem-aan-de-Schelde', 'Kerkhove', 'Avelgem', 'Berchem', 'Melden'], 8],
	['Brakel loop', ['Volkegem', 'Mater', 'Nederbrakel', 'Michelbeke', 'Rozebeke'], 7],
	['Tiegem and Wortegem', ['Moregem', 'Wortegem', 'Tiegem', 'Kerkhove'], 5],
	['Kruishoutem loop', ['Bevere', 'Wannegem', 'Kruishoutem', 'Zingem'], 5],
	[
		'Muur of Geraardsbergen',
		['Mater', 'Nederbrakel', 'Geraardsbergen', 'Zottegem', 'Munkzwalm'],
		5,
		'2024-05-01',
		'2026-06-20'
	],
	[
		'Ronse and Ellezelles',
		['Nukerke', 'Ronse', 'Ellezelles', 'Flobecq', 'Schorisse'],
		5,
		'2024-08-01',
		'2025-11-01'
	],
	['Schelde to Merelbeke', ['Zingem', 'Gavere', 'Merelbeke', 'Zevergem', 'Asper'], 4, '2025-03-01'],
	['Leie to Deinze', ['Kruishoutem', 'Zulte', 'Deinze', 'Nazareth', 'Eke'], 11, '2026-02-01'],
	[
		'Lessines',
		['Ronse', 'Flobecq', 'Lessines', 'Geraardsbergen', 'Nederbrakel'],
		3,
		'2025-04-01',
		'2025-10-15'
	],
	[
		'Waregem loop',
		['Wortegem', 'Waregem', 'Sint-Eloois-Vijve', 'Zulte', 'Kruishoutem'],
		4,
		'2026-04-20'
	],
	['Tielt', ['Kruishoutem', 'Olsene', 'Tielt', 'Deinze', 'Zingem'], 3, '2026-06-01'],
	[
		'Kluisberg and Mont-de-l’Enclus',
		['Berchem', 'Orroir', 'Anserœul', 'Ronse', 'Etikhove'],
		4,
		'2024-06-01'
	]
];
const MALLORCA = [
	['Formentor', [[3.19, 39.945], 'Pollença', 'Alcúdia'], '2026-04-11'],
	['Inca and Sineu', ['Campanet', 'Inca', 'Sineu', 'sa Pobla'], '2026-04-12'],
	['Sa Calobra', ['Pollença', 'Lluc', 'Caimari', 'Campanet'], '2026-04-13'],
	['Petra and Sineu', ['Muro', 'Petra', 'Sineu', 'sa Pobla'], '2026-04-15'],
	['Sóller', ['Selva', 'Bunyola', 'Sóller', 'Lluc', 'Pollença'], '2026-04-16'],
	['Coast to Can Picafort', ["Ca'n Picafort", 'Santa Margalida', 'Muro'], '2026-04-17']
];
const RUNS = [
	['Schelde run', ['Eine'], [3.62, 50.861], 8],
	['Ename woods', ['Ename'], [3.643, 50.855], 5],
	['Edelare hill', ['Edelare'], [3.625, 50.835], 5],
	['Donk lake', ['Bevere'], [3.589, 50.852], 5],
	['Town lap', ['Leupegem'], [3.6, 50.838], 4]
];
const rides = [];
function add(g, name, via, day, sport, salt, home) {
	const seen = new Set();
	const path = [];
	const stops = [home, ...via, home].map((v) => node(g, v));
	for (let i = 1; i < stops.length; i++) {
		for (const e of route(g, stops[i - 1], stops[i], salt, seen)) {
			// Out and straight back into a village: leave the stub out.
			if (path.at(-1) === e) path.pop();
			else path.push(e);
			seen.add(e.id);
		}
	}
	for (const e of new Set(path)) if (sport === 'ride') e.used++;
	const km = path.reduce((sum, e) => sum + e.m, 0) / 1000;
	const pace = sport === 'ride' ? (g === MA ? 23.5 : 27) + rand() * 3 : 10.6 + rand() * 1.3;
	rides.push({ g, name, day, sport, path, km, s: Math.round((km / pace) * 3600) });
}
const kinds = spots.filter(
	(s) => s.at[1] > 45 && metres(s.at, HOME) < 17000 && metres(s.at, HOME) > 4000
);
for (let day = START; day <= TODAY - 6 * DAY; day += DAY) {
	const d = new Date(day);
	const iso = d.toISOString().slice(0, 10);
	if (iso >= '2026-04-10' && iso <= '2026-04-18') continue;
	const [week, month] = [d.getUTCDay(), d.getUTCMonth()];
	const warm = 0.5 - 0.5 * Math.cos(((month + 0.5) / 12) * 2 * Math.PI);
	const chance = { 0: 0.5 + 0.42 * warm, 6: 0.36 + 0.45 * warm, 3: 0.06 + 0.6 * warm }[week];
	if (chance && rand() < chance) {
		const open = LOOPS.filter(([, , , a, b]) => (!a || iso >= a) && (!b || iso <= b));
		if (rand() < 0.16) {
			const far = pick(kinds);
			const side = kinds.filter((s) => s !== far && metres(s.at, far.at) < 7000);
			add(FL, `${far.name} loop`, [far.at, pick(side).at], day, 'ride', rides.length, HOME);
			continue;
		}
		let left = rand() * open.reduce((sum, l) => sum + l[2], 0);
		const loop = open.find((l) => (left -= l[2]) <= 0) ?? open[0];
		const stops = loop[1].filter(() => rand() > 0.22);
		if (rand() < 0.5) stops.reverse();
		const salt = rand() < 0.5 ? Math.floor(rand() * 3) : 50 + rides.length;
		add(FL, loop[0], stops.length > 1 ? stops : loop[1], day, 'ride', salt, HOME);
	} else if ((week === 2 || week === 5) && rand() < 0.34) {
		const [name, via, turn] = pick(RUNS);
		add(FL, name, [turn, ...via], day, 'run', 900 + Math.floor(rand() * 4), HOME);
	}
}
for (const [name, via, iso] of MALLORCA)
	add(MA, name, via, Date.parse(iso), 'ride', 3, [3.081, 39.905]);
add(
	FL,
	'Zottegem loop',
	['Nederename', 'Beerlegem', 'Zottegem', 'Sint-Goriks-Oudenhove', 'Elst'],
	Date.UTC(2026, 11, 20),
	'ride',
	41,
	HOME
);
add(FL, 'Schelde run', [[3.62, 50.861], 'Eine'], Date.UTC(2026, 11, 22), 'run', 901, HOME);
rides.sort((a, b) => a.day - b.day);

/** Drop bends smaller than `tolerance` metres. */
function simplify(pts, tolerance) {
	const keep = new Set([0, pts.length - 1]);
	const todo = [[0, pts.length - 1]];
	while (todo.length) {
		const [a, b] = todo.pop();
		const k = Math.cos((pts[a][1] * Math.PI) / 180);
		const [dx, dy] = [(pts[b][0] - pts[a][0]) * k, pts[b][1] - pts[a][1]];
		let [worst, at] = [tolerance / 111320, -1];
		for (let i = a + 1; i < b; i++) {
			const [px, py] = [(pts[i][0] - pts[a][0]) * k, pts[i][1] - pts[a][1]];
			const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
			const gap = Math.hypot(px - t * dx, py - t * dy);
			if (gap > worst) [worst, at] = [gap, i];
		}
		if (at > 0) {
			keep.add(at);
			todo.push([a, at], [at, b]);
		}
	}
	return pts.filter((_, i) => keep.has(i));
}
/** First point in 1e-5 degrees, then steps. */
const pack = (pts) => {
	let [x, y] = [0, 0];
	return pts.flatMap(([lon, lat]) => {
		const [a, b] = [Math.round(lon * 1e5), Math.round(lat * 1e5)];
		const step = [a - x, b - y];
		[x, y] = [a, b];
		return step;
	});
};

// Join edges that every ride takes together, so the page has fewer, longer lines.
const roads = [];
const roadOf = new Map();
for (const g of [FL, MA]) {
	const who = new Map();
	rides.forEach((r, i) => {
		if (r.g === g) for (const e of new Set(r.path)) (who.get(e) ?? who.set(e, []).get(e)).push(i);
	});
	const used = new Map();
	for (const e of who.keys())
		for (const n of [e.a, e.b]) (used.get(n) ?? used.set(n, []).get(n)).push(e);
	const same = (e, f) => String(who.get(e)) === String(who.get(f));
	const done = new Set();
	for (const first of who.keys()) {
		if (done.has(first)) continue;
		const chain = [first];
		done.add(first);
		for (const side of [0, 1]) {
			let n = side ? first.a : first.b;
			for (;;) {
				const here = used.get(n);
				const next = here.length === 2 && here.find((e) => !done.has(e));
				if (!next || !same(first, next)) break;
				done.add(next);
				if (side) chain.unshift(next);
				else chain.push(next);
				n = next.a === n ? next.b : next.a;
			}
		}
		let pts = null;
		for (const [i, e] of chain.entries()) {
			const forward =
				i + 1 < chain.length
					? e.b === chain[i + 1].a || e.b === chain[i + 1].b
					: !pts || pts.at(-1) === g.at.get(e.a) || String(pts.at(-1)) === String(g.at.get(e.a));
			const line = forward ? e.pts : [...e.pts].reverse();
			pts = pts ? [...pts, ...line.slice(1)] : line;
			roadOf.set(e, roads.length);
		}
		roads.push(pack(simplify(pts, 9)));
	}
}
const water = read('water.json').filter(
	(e) =>
		e.type === 'way' &&
		(e.tags.natural === 'coastline' ||
			/^(Leie|La Lys|Lys|Bovenschelde|Schelde|Escaut|Ringvaart|Dender|Dendre|La Dendre|Kanaal Bossuit-Kortrijk|Zeeschelde|Afleidingskanaal van de Leie)/.test(
				e.tags.name ?? ''
			))
);
const coast = [];
for (const w of water.filter((e) => e.tags.natural === 'coastline')) {
	const line = w.geometry.map((p) => [p.lon, p.lat]);
	coast.push(line);
}
for (let again = true; again;) {
	again = false;
	for (let i = 0; i < coast.length && !again; i++)
		for (let j = 0; j < coast.length && !again; j++)
			if (i !== j && String(coast[i].at(-1)) === String(coast[j][0])) {
				coast[i] = [...coast[i], ...coast[j].slice(1)];
				coast.splice(j, 1);
				again = true;
			}
}
const data = {
	home: HOME,
	places: spots
		.map((s) => [
			s.name,
			+s.at[0].toFixed(4),
			+s.at[1].toFixed(4),
			{ city: 3, town: 2 }[s.kind] ?? 1
		])
		.sort((a, b) => b[3] - a[3]),
	rivers: water
		.filter((e) => !e.tags.natural)
		.map((w) =>
			pack(
				simplify(
					w.geometry.map((p) => [p.lon, p.lat]),
					25
				)
			)
		),
	coast: coast.filter((l) => l.length > 60).map((l) => pack(simplify(l, 60))),
	roads,
	rides: rides.map((r) => [
		new Date(r.day).toISOString().slice(0, 10),
		r.sport,
		r.name,
		+r.km.toFixed(1),
		r.s,
		[...new Set(r.path.map((e) => roadOf.get(e)))]
	])
};
writeFileSync(
	new URL('data.js', import.meta.url),
	`// SPDX-License-Identifier: Apache-2.0
// Made by data.build.mjs. An invented rider. Roads, places and water: © OpenStreetMap
// contributors, ODbL.
// prettier-ignore
globalThis.HEAT = ${JSON.stringify(data)};
`
);
const by = (s) => rides.filter((r) => r.sport === s);
console.log(
	rides.length,
	'activities',
	by('ride').length,
	'rides',
	by('run').length,
	'runs',
	roads.length,
	'roads'
);
for (const n of new Set(rides.map((r) => r.name))) {
	const l = rides.filter((r) => r.name === n);
	console.log(
		n,
		l.length,
		l
			.map((r) => Math.round(r.km))
			.slice(0, 6)
			.join(' '),
		new Date(l.at(-1).day).toISOString().slice(0, 10)
	);
}
