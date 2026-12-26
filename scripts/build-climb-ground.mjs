#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Cut the ground of the climbs page (land, rivers, towns) out of Natural Earth, public domain.
// Run by hand; the result is committed, so the app's build needs no download.
// Usage: node scripts/build-climb-ground.mjs <ne_50m_admin_0_countries.geojson> <ne_10m_rivers_*.geojson ...>
import { readFileSync, writeFileSync } from 'node:fs';

/** The files to read: the countries and the rivers. */
const [borders, ...rivers] = process.argv.slice(2);
if (!rivers.length) {
	console.error('Usage: build-climb-ground.mjs <countries.geojson> <rivers.geojson ...>');
	process.exit(2);
}
/** West, south, east, north: the land reaches past every view, the rivers only where climbs are. */
const LAND = [-45, 0, 70, 78];
/** West, south, east and north for the rivers. */
const RIVERS = [-14, 33, 28, 59];

/** Name, latitude, longitude; `1` for a town that shows from far away. */
const TOWNS =
	`Oudenaarde 50.844 3.604|Ronse 50.747 3.600|Geraardsbergen 50.774 3.878|Zottegem 50.869 3.811|Brakel 50.795 3.761|Ninove 50.836 4.024|Avelgem 50.776 3.445|Gavere 50.929 3.661|Gent 51.054 3.725 1|Brussels 50.847 4.352 1|Leuven 50.879 4.701|Kemmel 50.783 2.826|Liège 50.633 5.568 1|Huy 50.519 5.239|Aywaille 50.474 5.677|Stavelot 50.395 5.931|Spa 50.492 5.864|Malmedy 50.427 6.028|Verviers 50.590 5.865|Bastogne 50.004 5.715|Dinant 50.261 4.912|Maastricht 50.851 5.691 1|Valkenburg 50.865 5.832|Gulpen 50.815 5.888|Vaals 50.770 6.018|Heerlen 50.888 5.979|Aachen 50.776 6.084|Epen 50.776 5.913|Monschau 50.555 6.240|Adenau 50.384 6.933|Nijmegen 51.842 5.853 1|Arnhem 51.985 5.899|Apeldoorn 52.211 5.970|Zeddam 51.904 6.262|Utrecht 52.091 5.122 1|Rhenen 51.959 5.568|Amersfoort 52.156 5.388|Holten 52.281 6.421|Enschede 52.221 6.894|Amsterdam 52.370 4.895 1|Luxembourg 49.611 6.130 1|Vianden 49.935 6.209|Strasbourg 48.573 7.752 1|Mulhouse 47.750 7.336|Belfort 47.640 6.863|Remiremont 48.016 6.592|Thann 47.808 7.104|Colmar 48.079 7.358|Freiburg 47.999 7.842 1|Freudenstadt 48.464 8.411|Besançon 47.238 6.024|Pontarlier 46.906 6.355|Geneva 46.204 6.143 1|Grenoble 45.188 5.724 1|Briançon 44.899 6.643|Bourg-d’Oisans 45.054 6.030|Barcelonnette 44.387 6.652|Annecy 45.899 6.129|Albertville 45.676 6.392|Carpentras 44.055 5.048|Gap 44.560 6.079|Nice 43.710 7.262 1|Lyon 45.764 4.836 1|Clermont-Ferrand 45.777 3.087 1|Le Puy 45.043 3.885|Millau 44.100 3.078|Lourdes 43.095 -0.046|Pau 43.295 -0.371 1|Luchon 42.789 0.593|Bagnères 43.065 0.149|Laruns 42.988 -0.426|Andorra 42.507 1.522|Bormio 46.467 10.370|Merano 46.671 11.160|Trento 46.070 11.121|Bergamo 45.698 9.677|Cortina 46.540 12.136|Tolmezzo 46.401 13.017|Udine 46.071 13.234 1|Susa 45.137 7.051|Aosta 45.737 7.320|Cuneo 44.384 7.543|Turin 45.070 7.687 1|Bolzano 46.498 11.355 1|Milan 45.464 9.190 1|Bologna 44.494 11.343 1|Florence 43.770 11.256 1|L’Aquila 42.350 13.400|Rome 41.903 12.496 1|Naples 40.852 14.268 1|Potenza 40.640 15.806|Bastia 42.697 9.450|Corte 42.306 9.150|Ajaccio 41.919 8.739|Nuoro 40.321 9.330|Cagliari 39.224 9.122|Palermo 38.116 13.361 1|Catania 37.503 15.087|Oviedo 43.362 -5.849 1|Cangas 43.351 -5.130|Mieres 43.250 -5.777|Santander 43.462 -3.810|Bilbao 43.263 -2.935 1|San Sebastián 43.318 -1.981|Ourense 42.336 -7.864|Vigo 42.240 -8.721 1|Granada 37.177 -3.599 1|Málaga 36.721 -4.421 1|Ronda 36.742 -5.167|Alicante 38.345 -0.481|Valencia 39.470 -0.376 1|Palma 39.570 2.650 1|Sóller 39.766 2.715|Santa Cruz 28.464 -16.252 1|Las Palmas 28.124 -15.430 1|Paris 48.857 2.352 1|Barcelona 41.387 2.170 1|Girona 41.979 2.821|Toulouse 43.605 1.444 1|Madrid 40.417 -3.703 1|Segovia 40.943 -4.109|Wałbrzych 50.771 16.284|Karpacz 50.776 15.756|Kłodzko 50.435 16.654|Zakopane 49.299 19.949|Kraków 50.065 19.945 1|Bielsko-Biała 49.822 19.044`
		.split('|')
		.map((text) => {
			const [, name, lat, lng, big] = /^(\D+?) (-?[\d.]+) (-?[\d.]+)( 1)?$/.exec(text);
			return { name, lat: Number(lat), lng: Number(lng), big: Boolean(big) };
		});

/** Sutherland-Hodgman: a ring cut to a box. */
function cut(ring, [west, south, east, north]) {
	const sides = [
		[(p) => p[0] >= west, 0, west],
		[(p) => p[0] <= east, 0, east],
		[(p) => p[1] >= south, 1, south],
		[(p) => p[1] <= north, 1, north]
	];
	return sides.reduce((points, [inside, axis, edge]) => {
		const out = [];
		points.forEach((p, i) => {
			const q = points[(i + 1) % points.length];
			if (inside(p)) out.push(p);
			if (inside(p) === inside(q)) return;
			const t = (edge - p[axis]) / (q[axis] - p[axis]);
			out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
		});
		return out;
	}, ring);
}
/** A line with fewer decimals, so the file stays small. */
const round = (line, digits) =>
	line.flatMap((p) => p.map((value) => Number(value.toFixed(digits))));

/** The shapes of the land. */
const land = [];
for (const { geometry } of JSON.parse(readFileSync(borders, 'utf8')).features) {
	const shapes = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
	for (const [ring] of shapes) {
		const part = cut(ring.slice(0, -1), LAND);
		if (part.length > 5) land.push(round(part, 2));
	}
}
/** The lines of the rivers. */
const water = [];
for (const file of rivers)
	for (const { geometry } of JSON.parse(readFileSync(file, 'utf8')).features) {
		if (!geometry) continue;
		const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
		for (const line of lines) {
			let run = [];
			/** Keeps the piece of river so far, and begins a new one. */
			const end = () => {
				if (run.length > 3) water.push(round(run, 3));
				run = [];
			};
			for (const [x, y] of line) {
				if (x < RIVERS[0] || x > RIVERS[2] || y < RIVERS[1] || y > RIVERS[3]) end();
				else if (!run.length || Math.hypot(x - run.at(-1)[0], y - run.at(-1)[1]) > 0.02)
					run.push([x, y]);
			}
			end();
		}
	}
/** The file that is written. */
const out = new URL('../src/lib/contexts/analysis/data/ground.json', import.meta.url);
writeFileSync(out, `${JSON.stringify({ land, rivers: water, towns: TOWNS })}\n`);
console.log(`ground: ${land.length} shapes, ${water.length} rivers, ${TOWNS.length} towns`);
