// SPDX-License-Identifier: Apache-2.0
// The land of a chosen route: its heights as real hills in the last light of the day, and the road that
// you ride before them. The page draws the part that you chose between the two sheets (routes.js). Only
// a worker uses this.
import { KIT } from './scene-kit.js';
import { GROUND } from './scene-places.js';
import { L } from './lands.js';
import { LANDPARTS } from './goal-lands.js';
import { P } from './places.js';
import { SHEETS } from './scene-sheets.js';
import { TIMELAND } from './scene-time.js';

const { clamp, cloud, dice, field, flowers, grass, hill, house } = KIT;
const { inside, lerp, mist, mountain, oak, pine, poplar, range, road, shadow, sky } = KIT;
const { streaks, sun, under, village, waves, wood } = KIT;
const { beds, front } = GROUND;
const { art } = SHEETS;

/** The leaves of the trees on the hills and in the valley, from dark to light. */
const LEAVES = ['#1f6650', '#2f8658', '#62b155', '#b3dc68'];
const PINES = ['#174f48', '#236b4f', '#3f9055', '#86c060'];

/** The sky, and the golden land far behind the route; `y0` is how high it lies. */
const distance = (g, v, y0) => {
	const { w } = g;
	sky(g, w, y0 + 40, ['#ffc23f', '#ffd25f', '#ffe48f', '#fff4cc']);
	const room = Math.max(40, y0 - 40);
	sun(g, w * 0.84, room * 0.36 + 16, 20, '#fffdf0', '#fff3b8');
	streaks(g, w, 10, room * 0.8, '#fff6d8', 6, 7);
	cloud(g, w * 0.58, room * 0.56, 52, '#fff8e2', '#f3cf7c', 4);
	cloud(g, w * 0.16, room * 0.74, 44, '#fff8e2', '#f3cf7c', 9);
	for (const [u, high, seed] of [
		[0.24, 44, 4],
		[0.5, 34, 9],
		[0.76, 50, 12],
		[1.0, 40, 6],
		[0.02, 38, 15]
	])
		mountain(g, {
			x: w * u,
			top: y0 - high - 12,
			base: y0 + 20,
			left: high * 1.6,
			right: high * 1.7,
			seed,
			tones: ['#c98a3c', '#dba14a', '#f0c069', '#ffdd90'],
			fog: '#ffe7a6',
			mist: 0.9,
			steep: 1.1
		});
	const far = waves(4, [
		[7, 70],
		[3, 27]
	]);
	/** The top of the golden land. */
	const y = (x) => y0 + far(x);
	hill(g, { y, colors: ['#f2c455', '#d9a040'], foot: g.h, edge: '#ffeaa0', deep: 50, seed: 3 });
	for (const [a, b, color, line] of [
		[0.04, 0.18, '#ffe28a', '#dfae48'],
		[0.26, 0.4, '#b9c65c', '#93a94a'],
		[0.52, 0.66, '#ffd873', '#e0a63f'],
		[0.76, 0.94, '#cfcf66', '#a9b04c']
	])
		field(g, {
			y,
			u0: w * a,
			u1: w * b,
			t0: 0.08,
			t1: 0.9,
			deep: 40,
			colors: [color, line],
			rows: 8,
			line: 0.7
		});
	wood(g, {
		y: (x) => y(x) + 16,
		gap: 21,
		low: 11,
		high: 20,
		tones: ['#6f6a2c', '#94913a', '#c6b64c', '#f0da6c'],
		kind: oak,
		seed: 4,
		deep: 14
	});
	village(g, w * 0.9, y(w * 0.9) + 8, 17, { roof: '#d8693f', dark: '#a8482c' }, 3);
	range(6, (i) => {
		const x = w * 0.05 + i * 10;
		poplar(
			g,
			x,
			y(x) + 4,
			20 + ((i * 5) % 4) * 2,
			['#6f7a34', '#8f9a3c', '#b9b94c', '#e0d768'],
			undefined,
			i
		);
	});
};
/** The hills of the route: every top and every valley as you ride them. */
const slopes = (g, { crest, foot, high }) => {
	const { ctx, w, h } = g;
	const outline = under(crest, -4, w + 4, h + 4, 1.5);
	inside(g, outline, () => {
		TIMELAND.flank(g, {
			line: crest,
			foot: foot + 26,
			tones: ['#1f6a58', '#358f58', '#6cba5a', '#b4e070'],
			fog: '#8fd07a',
			seed: 6,
			size: 0.62
		});
		ctx.fillStyle = '#6dba5c';
		ctx.fillRect(-4, foot + 25, w + 8, h);
		LANDPARTS.relief(g, crest, {
			dark: '#14524a',
			light: '#f2f7a0',
			deep: Math.max(30, (foot - high) * 0.7)
		});
	});
	// Trees stand on the hills, never above them.
	const roll = dice(9);
	range(Math.round(w * 0.5), () => {
		const x = -8 + roll() * (w + 16);
		const t = roll() ** 0.55;
		const y = crest(x) + (foot + 8 - crest(x)) * t;
		const size = (8 + 11 * clamp((y - high) / (foot - high + 1))) * (0.85 + roll() * 0.4);
		return [x, y, size, roll()];
	})
		// They grow in groups, with meadows between them.
		.filter(([x, y]) => KIT.noise(x * 0.028, y * 0.045, 4) > 0.43)
		.filter(([x, y, s]) => [-0.3, 0, 0.3].every((d) => crest(x + d * s) < y - s - 4))
		.sort((a, b) => a[1] - b[1])
		.forEach(([x, y, s, kind], i) =>
			kind > 0.34 ? pine(g, x, y, s * 1.1, PINES, i) : oak(g, x, y, s, LEAVES, undefined, i)
		);
	// The road of the route, along every top.
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	const line = new Path2D();
	for (let x = -4; x <= w + 4; x += 1.5) line.lineTo(x, crest(x));
	for (const [color, wide, down] of [
		['#14524a', 5.4, 1.4],
		['#fffaf0', 3.6, 0],
		['#ffdf9a', 1, 0.9]
	]) {
		ctx.save();
		ctx.translate(0, down);
		ctx.strokeStyle = color;
		ctx.lineWidth = wide;
		ctx.stroke(line);
		ctx.restore();
	}
};
/** The valley with its village, and the road on which the two handles slide. */
const valley = (g, v, { foot, way, k }) => {
	const { w, h } = g;
	const meadow = waves(12, [
		[2, 44],
		[1, 17]
	]);
	const roll = dice(5);
	/** The far side of the valley, and the meadow beside the road. */
	const [y1, y2] = [(x) => foot + 7 + meadow(x), (x) => lerp(foot, way, 0.56) + meadow(x + 50)];
	mist(g, foot + 6, 16, '#e9f7b0', 0.4);
	hill(g, {
		y: y1,
		colors: ['#a6dc70', '#6fbd5c'],
		foot: h,
		edge: '#e9f9a8',
		deep: 24,
		seed: 4
	});
	range(Math.round(w / 15), () => [roll() * w, 3 + roll() * 9, 11 + roll() * 9])
		.filter(([x]) => x < w * 0.55 || x > w * 0.85)
		.sort((a, b) => a[1] - b[1])
		.forEach(([x, t, s], i) => oak(g, x, y1(x) + t, s, LEAVES, undefined, i));
	village(g, w * 0.7, y1(w * 0.7) + 10, 19, { roof: '#d8573c', dark: '#a33d2c' }, 5);
	house(g, w * 0.61, y1(w * 0.61) + 11, 13, { roof: '#c9683c', dark: '#94452a', wall: '#ffe9c4' });
	hill(g, {
		y: y2,
		colors: ['#8ed069', '#4fa557', '#2f8450'],
		foot: h,
		edge: '#d9f59a',
		deep: 30,
		seed: 9
	});
	for (const [u, size, turn] of [
		[0.12, 0.5, 1],
		[0.19, 0.46, -1],
		[0.9, 0.52, -1]
	]) {
		const y = Math.min(y2(w * u) + 7, way - 13 * k);
		shadow(g, w * u, y, 9);
		art(g, w * u, y, size * turn, P.cow());
	}
	grass(g, {
		y: () => way - 11 * k,
		low: 3,
		high: 7,
		colors: ['#3f9a4c', '#8fd067', '#c8ee8c'],
		count: w,
		seed: 8,
		wide: 0.9
	});
	road(g, { ...v, tones: ['#5d6c76', '#84949c', '#b4c1c4'] });
};

/**
 * Paints the route on two sheets: everything behind you, and the grass in front of you. `list` holds its
 * heights as points from left to right, and `way` is the middle of the road with the handles, all in
 * pixels of the page.
 */
const paint = ({ w, h, q, list, way }) => {
	const size = clamp(Math.min(w / 390, h / 400), 0.8, 1.8);
	const points = list.map(([x, y]) => [x / size, y / size]);
	const crest = L.heightOf(points);
	const [low, high] = [Math.max, Math.min].map((pick) => pick(...points.map(([, y]) => y)));
	const [W, H] = [w / size, h / size];
	const k = 0.72;
	// The middle of the road lies a little above the line of the wheels.
	const base = way / size + 1.5 * k;
	const v = { w: W, h: H, q: q * size, k, base, cx: W / 2, slope: 0, y: () => base };
	const sheets = SHEETS.sheets(v, 1);
	const g = sheets.next(0);
	distance(g, v, low - (low - high) * 0.3 - 6);
	slopes(g, { crest, foot: low, high });
	valley(g, v, { foot: low, way: way / size, k });
	const near = sheets.next(1);
	front(near, v, {
		ground: ['#7cc862', '#3f9450', '#237049'],
		blades: ['#3f9450', '#237049', '#8fd067', '#c8ee8c'],
		high: 26
	});
	flowers(near, beds({ ...v, k: 1.2 }, 12, 4, 8, 15), {
		petals: ['#ff5a3c', '#ff8a4a'],
		stem: '#3f8f4c',
		size: 2.4
	});
	return sheets.list.map(({ canvas }) => canvas);
};

/** The land of a route. */
export const ROUTELAND = { paint };
