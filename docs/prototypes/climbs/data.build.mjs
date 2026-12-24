// SPDX-License-Identifier: Apache-2.0
// Turns 50 climbs of the app's own catalog into data.js: road, height every few metres, length,
// gain and steepest part. Heights come from EU-DEM through api.opentopodata.org; only these
// public roads are sent. Also cuts the country outlines and rivers for the map out of Natural Earth.
// Usage: node data.build.mjs <cache folder> <ne_50m_admin_0_countries.geojson> <ne_10m_rivers_*.geojson ...>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [cache, borders, ...rivers] = process.argv.slice(2);
if (!rivers.length) {
	console.error(
		'Usage: node data.build.mjs <cache folder> <countries.geojson> <rivers.geojson ...>'
	);
	process.exit(2);
}
const PICK = {
	flanders: `osm:oude-kwaremont|Oude Kwaremont||c
osm:paterberg|Paterberg||c
osm:koppenberg|Koppenberg||c
osm:berendries|Berendries||
osm:muur-van-geraardsbergen:brugstraat|Muur van Geraardsbergen||c`,
	ardennes: `tmw:ardennes:mur-de-huy|Mur de Huy||
tmw:ardennes:redoute|La Redoute||
tmw:ardennes:stockeu|Stockeu||
tmw:ardennes:rosier-north|Col du Rosier|north side|
tmw:ardennes:haute-levee|Haute Levée||
tmw:ardennes:roche-aux-faucons|Roche-aux-Faucons||
tmw:ardennes:wanne-west|Côte de Wanne|west side|
tmw:ardennes:les-forges|Les Forges||`,
	limburg: `tmw:valkenburg:cauberg|Cauberg||
tmw:gulpen-voerendaal:keutenberg|Keutenberg||
tmw:gulpen-voerendaal:eyserbosweg|Eyserbosweg||
tmw:slenaken-epen-vaals:camerig-west|Camerig|west side|
tmw:slenaken-epen-vaals:vaalserberg|Vaalserberg||
tmw:gulpen-voerendaal:gulperberg-west|Gulperberg|west side|
tmw:gulpen-voerendaal:klingeleberg-oost|Climb 14||n`,
	vosges: `cycletrip:planche-des-belles-filles:from-plancher-les-mines|Planche des Belles Filles||
cycletrip:col-du-grand-ballon:from-goldbach-altenbach|Grand Ballon|from Goldbach|
cycletrip:col-du-ballon-d-alsace:from-saint-maurice-sur-moselle|Ballon d’Alsace|from Saint-Maurice|`,
	alps: `cycletrip:alpe-dhuez:from-le-bourg-d-oisans|Alpe d’Huez||
cycletrip:col-du-galibier:from-valloire|Col du Galibier|from Valloire|
cycletrip:mont-ventoux:from-b-doin|Mont Ventoux|from Bédoin|
cycletrip:mont-ventoux:from-malauc-ne|Mont Ventoux|from Malaucène|
cycletrip:col-d-izoard:from-brian-on|Col d’Izoard|from Briançon|
cycletrip:col-de-la-croix-de-fer:from-saint-jean-d-arves|Croix de Fer|from Saint-Jean|
cycletrip:col-de-la-madeleine:from-saint-avre|Col de la Madeleine|from Saint-Avre|
cycletrip:col-de-granon:from-saint-chaffrey|Col de Granon||
cycletrip:cime-de-la-bonette:from-jausiers|Cime de la Bonette|from Jausiers|
cycletrip:col-de-la-colombi-re:from-scionzier|Col de la Colombière|from Scionzier|`,
	pyrenees: `cycletrip:col-du-tourmalet:from-luz-saint-sauveur|Col du Tourmalet|from Luz|
cycletrip:col-du-tourmalet:from-campan|Col du Tourmalet|from Campan|
cycletrip:col-d-aubisque:from-laruns|Col d’Aubisque|from Laruns|
cycletrip:col-de-peyresourde:from-bagn-res-de-luchon|Col de Peyresourde|from Luchon|
cycletrip:hautacam:from-ayros-arbouix|Hautacam||
cycletrip:col-d-aspin:from-arreau|Col d’Aspin|from Arreau|`,
	italy: `cycletrip:passo-dello-stelvio-stilfser-joch:from-prad-am-stilfser-joch-prato-allo-stelvio|Passo dello Stelvio|from Prato|
cycletrip:passo-dello-stelvio-stilfser-joch:from-bormio|Passo dello Stelvio|from Bormio|
cycletrip:passo-del-mortirolo:from-tiolo|Mortirolo|from Tiolo|
cycletrip:passo-di-gavia:from-ponte-di-legno|Passo di Gavia|from Ponte di Legno|
cycletrip:monte-zoncolan-il-oncol-n:from-ovaro-dav-r|Monte Zoncolan|from Ovaro|
cycletrip:passo-di-giau:from-selva-di-cadore|Passo di Giau|from Selva|
cycletrip:colle-delle-finestre:from-meana-di-susa|Colle delle Finestre|from Susa|
cycletrip:tre-cime-di-lavaredo-drei-zinnen:from-auronzo-di-cadore|Tre Cime di Lavaredo||`,
	spain: `cycletrip:angliru:from-purci|Angliru||
cycletrip:lacs-de-covadonga:from-cuadonga-covadonga|Lagos de Covadonga||
cycletrip:coll-dels-reis:from-sa-calobra|Sa Calobra||`
};
const packs = new URL('../../../src/lib/contexts/analysis/data/climbs/', import.meta.url);
const all = new Map(
	['be', 'nl', 'fr', 'it', 'es']
		.flatMap((c) => JSON.parse(readFileSync(new URL(`${c}.json`, packs))))
		.map((x) => [x.id, x])
);
const far = (a, b) =>
	Math.hypot(
		(a.lat - b.lat) * 111195,
		(a.lng - b.lng) * 111195 * Math.cos((a.lat * Math.PI) / 180)
	);
const at = (xs, ys, x) => {
	let k = 1;
	while (k < xs.length - 1 && xs[k] < x) k++;
	const t = (x - xs[k - 1]) / (xs[k] - xs[k - 1] || 1);
	return ys[k - 1] + (ys[k] - ys[k - 1]) * Math.min(1, Math.max(0, t));
};
async function heights(id, points) {
	const file = `${cache}/${id.replace(/\W+/g, '-')}.json`;
	if (existsSync(file)) return JSON.parse(readFileSync(file));
	const locations = points.map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join('|');
	const answer = await fetch('https://api.opentopodata.org/v1/eudem25m', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ locations, interpolation: 'cubic' })
	});
	const list = (await answer.json()).results?.map((r) => r.elevation);
	if (!list || list.some((v) => v === null)) throw new Error(`${id}: no heights`);
	writeFileSync(file, JSON.stringify(list));
	await new Promise((done) => setTimeout(done, 1100));
	return list;
}
const climbs = [];
for (const [region, text] of Object.entries(PICK))
	for (const row of text.split('\n')) {
		const [id, name, side, flags] = row.trim().split('|');
		const entry = all.get(id);
		if (!entry) throw new Error(`Not in the catalog: ${id}`);
		const road = entry.checkpoints;
		const along = road.reduce((d, p, i) => [...d, i ? d[i - 1] + far(road[i - 1], p) : 0], []);
		const total = along.at(-1);
		const place = (part) => ({
			lat: at(
				along,
				road.map((p) => p.lat),
				part * total
			),
			lng: at(
				along,
				road.map((p) => p.lng),
				part * total
			)
		});
		const N = 100;
		const parts = Array.from({ length: N }, (_, i) => i / (N - 1));
		const raw = await heights(id, parts.map(place));
		// Steep slopes beside the road leak into a 25 m grid, so average over the neighbours.
		const reach = Math.max(2, Math.round((Math.max(90, Math.min(500, total / 25)) / total) * N));
		const smooth = raw.map((_, i) => {
			const r = Math.min(reach, i, N - 1 - i);
			const near = raw.slice(i - r, i + r + 1);
			return near.reduce((s, v) => s + v, 0) / near.length;
		});
		const net = smooth.at(-1) - smooth[0];
		const gain = Math.round(entry.published?.gainM ?? net);
		const count = 61;
		const up = Array.from(
			{ length: count },
			(_, i) =>
				+(smooth[0] + ((at(parts, smooth, i / (count - 1)) - smooth[0]) * gain) / net).toFixed(1)
		);
		const step = entry.lengthM / (count - 1);
		let max = 0;
		for (let i = 1; i < count; i++) max = Math.max(max, ((up[i] - up[i - 1]) / step) * 100);
		climbs.push({
			id: id
				.split(':')
				.slice(1)
				.join('-')
				.replace(/-from-.*/, (s) => s.slice(0, 12)),
			name,
			side,
			region,
			cobbles: flags.includes('c'),
			unnamed: flags.includes('n'),
			m: entry.lengthM,
			gain,
			max: +(entry.published?.maxGrade ?? max).toFixed(0),
			up,
			road: Array.from({ length: 81 }, (_, i) => place(i / 80)).map((p) => [
				+p.lng.toFixed(5),
				+p.lat.toFixed(5)
			])
		});
		console.log(
			name,
			side,
			entry.lengthM,
			gain,
			`${((gain / entry.lengthM) * 100).toFixed(1)}%`,
			`net ${net.toFixed(0)}`,
			`max ${max.toFixed(0)}/${entry.published?.maxGrade ?? '-'}`,
			Math.round(up[0]),
			Math.round(up.at(-1))
		);
	}
// Country outlines, cut to the part of Europe the climbs are in.
const BOX = [-14, 33, 28, 59];
const cut = (ring) => {
	const sides = [
		[(p) => p[0] >= BOX[0], 0, BOX[0]],
		[(p) => p[0] <= BOX[2], 0, BOX[2]],
		[(p) => p[1] >= BOX[1], 1, BOX[1]],
		[(p) => p[1] <= BOX[3], 1, BOX[3]]
	];
	return sides.reduce((points, [inside, axis, edge]) => {
		const out = [];
		points.forEach((p, i) => {
			const q = points[(i + 1) % points.length];
			const t = (edge - p[axis]) / (q[axis] - p[axis]);
			const cross = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
			if (inside(p)) out.push(p);
			if (inside(p) !== inside(q)) out.push(cross);
		});
		return out;
	}, ring);
};
const land = [];
for (const { geometry } of JSON.parse(readFileSync(borders)).features) {
	const shapes = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
	for (const [ring] of shapes) {
		const part = cut(ring.slice(0, -1));
		if (part.length > 5) land.push(part.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]));
	}
}
// Rivers in the same box, thinned to about 2 km.
const water = [];
for (const file of rivers)
	for (const { geometry } of JSON.parse(readFileSync(file)).features) {
		if (!geometry) continue;
		for (const part of geometry.type === 'LineString'
			? [geometry.coordinates]
			: geometry.coordinates) {
			let run = [];
			const end = () => (run.length > 3 && water.push(run), (run = []));
			for (const [x, y] of part) {
				if (x < BOX[0] || x > BOX[2] || y < BOX[1] || y > BOX[3]) end();
				else if (!run.length || Math.hypot(x - run.at(-1)[0], y - run.at(-1)[1]) > 0.02)
					run.push([+x.toFixed(3), +y.toFixed(3)]);
			}
			end();
		}
	}
writeFileSync(
	new URL('data.js', import.meta.url),
	`// SPDX-License-Identifier: Apache-2.0\n// Made by data.build.mjs. Roads: CycleTrip and Too Many Watts, CC BY 4.0, and © OpenStreetMap\n// contributors, ODbL. Heights: EU-DEM, Copernicus. Outlines and rivers: Natural Earth, public domain.\n// prettier-ignore\nglobalThis.CLIMBS = ${JSON.stringify(climbs)};\n// prettier-ignore\nglobalThis.LAND = ${JSON.stringify(land)};\n// prettier-ignore\nglobalThis.WATER = ${JSON.stringify(water)};\n`
);
