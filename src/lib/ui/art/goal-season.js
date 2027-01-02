// SPDX-License-Identifier: Apache-2.0
// The season of a goal as one hill in its land: more training is higher, and the finish stands at the
// end. A goal on the water has one long wave instead, with a buoy for every week. The page works out the
// outline (ridge.ts) and puts you on it; this paints the land, and only a worker uses it.
import { KIT } from './scene-kit.js';
import { GOALLANDS, LANDPARTS } from './goal-lands.js';
import { GOALWATERS } from './goal-waters.js';
import { SHEETS } from './scene-sheets.js';
import { SHORES } from './scene-waters.js';
import { THINGS } from './goal-things.js';
import { VIEW } from './scene-view.js';

const { clamp, dice, dot, fade, flowers, glass, grass, hill, inside, lerp, mix } = KIT;
const { range, road, under, waves, wood } = KIT;

/** The colors of the finish arch of each goal; the others have a red one. */
const ARCH = {
	holiday: ['#1f8fa8', '#125f78'],
	half: ['#e5603c', '#a53a24'],
	trail: ['#e07a2c', '#a24a1c'],
	fitness: ['#1d8388', '#0f5560'],
	route: ['#d8321f', '#98200f'],
	open3: ['#e5402f', '#a82a20']
};
/** The color of a buoy whose week is done, and of one that is still to come: shade and light side. */
const [DONE, AHEAD] = [
	['#1f8a55', '#4fd08a'],
	['#d4441f', '#ff7a3c']
];

/** A sheet of `w` by `h` with `q` canvas pixels for each of them, and the brush for it. */
const sheet = (w, h, q, side = 1) => {
	const canvas = new OffscreenCanvas(Math.round(w * q), Math.round(h * q));
	const ctx = canvas.getContext('2d');
	ctx.scale(q, q);
	return { canvas, g: { ctx, sun: side, q, w, h, x0: -2, x1: w + 2 } };
};
/** The height of a line through points, at any place; before the first and after the last it is flat. */
const through = (ys, from, to) => (x) => {
	const at = clamp((x - from) / (to - from)) * (ys.length - 1);
	const i = Math.min(ys.length - 2, Math.floor(at));
	return lerp(ys[i], ys[i + 1], at - i);
};
/** The same line with its hills made lower, `reach` pixels to both sides. */
const softer = (line, reach) => (x) =>
	range(9, (i) => line(x + ((i - 4) / 4) * reach)).reduce((sum, y) => sum + y, 0) / 9;

/**
 * Everything that is measured once: the outline in the size of the painting, the view of the land behind
 * it, and the line where the dark foot with the names begins.
 */
const measure = ({ w, h, q, title, ys, pad, high, low, sport }) => {
	const { size } = VIEW.seasonOf({ w, h, sport });
	const [W, H] = [w / size, h / size];
	const line = through(
		ys.map((y) => y / size),
		pad / size,
		(w - pad) / size
	);
	const [top, foot] = [high / size, low / size];
	const flat = softer(line, 46);
	const base = foot - 44 / size;
	const hz = lerp(top, base, 0.34);
	return {
		v: {
			w: W,
			h: H,
			q: q * size,
			k: 0.55,
			base,
			cx: W / 2,
			slope: 0,
			hz,
			sky: (title + 4) / size,
			peaks: [],
			tall: 0.8,
			y: () => base + 20
		},
		line,
		foot,
		/** The place at a share of the way from start to finish. */
		at: (share) => lerp(pad, w - pad, share) / size,
		/** The edge of the dark foot: it follows the hill a little, and always leaves room for the names. */
		edge: (x) => Math.min(foot - 34 / size, lerp(flat(x), foot, 0.72))
	};
};
/** Light on the slopes that face the sun and shade on the others, over the top of the hill. */
const relief = (g, line, { dark, light, deep }) => {
	for (let x = -3; x < g.w + 3; x += 3) {
		const lean = clamp((line(x + 16) - line(x - 16)) / 32, -0.8, 0.8) * g.sun;
		if (Math.abs(lean) < 0.03) continue;
		// A slope that goes down to the side of the sun lies in the light.
		const color = lean > 0 ? light : dark;
		const a = Math.abs(lean) * 0.32;
		g.ctx.fillStyle = fade(g, line(x), line(x) + deep, [glass(color, a), glass(color, 0)]);
		g.ctx.fillRect(x, line(x) - 1, 3.1, deep + 1);
	}
};
/** The dark foot under the hill, where the names of the phases stand. */
const footing = (g, { edge, foot }, [top, middle, low], blades) => {
	const { ctx } = g;
	hill(g, {
		y: edge,
		colors: [top, middle, middle, low],
		foot: g.h + 2,
		deep: 22,
		seed: 6,
		spots: 0
	});
	if (blades)
		grass(g, { y: edge, low: 3, high: 8, colors: blades, count: g.w * 1.1, seed: 9, wide: 1.1 });
	ctx.fillStyle = fade(g, foot - 20, g.h, [glass(low, 0), glass(low, 0.6)]);
	ctx.fillRect(-2, foot - 20, g.w + 4, g.h);
};

/** The sky, the far land and the plain behind the hill of a goal on the road. */
const landBack = (look, v) => {
	const { canvas, g } = sheet(v.w, v.h, v.q, look.side);
	look.air(g, v);
	look.far(g, v);
	if (look.sea) {
		v.seen = [];
		const [top, foot] = [v.hz + 1, v.h];
		SHEETS.water(g, v, { top, foot, colors: look.sea.colors, mirror: 0.4, seed: 6 });
		look.sea.things(g, v, top, lerp(top, v.base, 0.5));
	} else LANDPARTS.plain(g, v, look.low);
	return canvas;
};
/** The hill of a goal on the road with everything that grows on it, and the finish. */
const landHill = (look, m, { goal, done }) => {
	const { v, line, at } = m;
	const { canvas, g } = sheet(v.w, v.h, v.q, look.side);
	const { ctx } = g;
	const { meadow, trees, front } = look;
	const end = at(1);
	// What stands behind the top: its feet are hidden by the hill.
	look.things(g, { ...v, k: 0.42, y: (x) => line(x) + 12, season: true }, (x) => line(x) - 13);
	if (trees.kind)
		wood(g, {
			y: (x) => line(x) + 3,
			a: -6,
			b: end - 40,
			gap: 34,
			low: 15,
			high: 27,
			tones: trees.tones,
			kind: trees.kind,
			seed: 23,
			deep: 2
		});
	const body = hill(g, {
		y: line,
		colors: [meadow[0], meadow[1], meadow[2]],
		foot: v.h + 2,
		edge: meadow[3],
		deep: 52,
		seed: 3
	});
	inside(g, body, () => {
		// Strips of meadow and bushes that lie along the slopes, lower and wider towards the foot.
		const roll = dice(41);
		const tones = [meadow[3], meadow[0], meadow[2], front.ground[0]];
		range(Math.round(v.w / 9), (i) => {
			const t = 0.2 + roll() * 0.75;
			const x = roll() * v.w;
			/** A place under the road, from the road (0) to the dark foot (1). */
			const at = (px) => lerp(line(px), m.edge(px), t);
			const long = (16 + roll() * 34) * (0.6 + t * 0.7);
			ctx.fillStyle = glass(tones[i % tones.length], 0.14 + roll() * 0.14);
			const turn = clamp((at(x + 14) - at(x - 14)) / 28, -0.34, 0.34);
			dot(ctx, x, at(x), long * (1 - Math.abs(turn)), 1.6 + t * 3.4, turn);
		});
		relief(g, line, { dark: front.ground[2], light: meadow[3], deep: 46 });
	});
	grass(g, {
		y: (x) => line(x) + 7,
		low: 2,
		high: 6,
		colors: [meadow[0], meadow[2], meadow[3]],
		count: v.w * 1.1,
		seed: 4,
		wide: 0.9
	});
	const way = { ...look.road, y: line, k: 0.52 };
	road(g, way);
	if (done !== null) {
		// The part of the road that is behind you is bright.
		const x = at(done);
		road(g, { ...way, tones: ['#e7b64c', '#ffe08a', '#fff6d2'], line: '#ffffff', b: x });
	}
	// Trees on your side of the road, low enough to leave it free.
	if (trees.kind)
		wood(g, {
			y: (x) => line(x) + 31,
			gap: 15,
			low: 11,
			high: 21,
			tones: trees.tones,
			kind: trees.kind,
			seed: 8,
			deep: 20,
			free: (x) => waves(7, [[1, 70]])(x) > -0.12 && line(x) + 52 < m.edge(x) + 16
		});
	footing(g, m, front.ground, front.blades);
	const roll = dice(15);
	flowers(
		g,
		range(Math.round(v.w / 15), () => {
			const x = roll() * v.w;
			return [x, m.edge(x) + 5 + roll() * 4, 5 + roll() * 4];
		}),
		{ petals: look.petals, stem: look.stem, size: 1.7 }
	);
	THINGS.arch(g, end - 14, line(end - 14) + 4, 42, ARCH[goal] ?? ['#e5402f', '#a82a20']);
	return canvas;
};

/** The sky, the shore and the water behind the wave of a goal on the water. */
const waterBack = (look, v) => {
	const { canvas, g } = sheet(v.w, v.h, v.q, look.side);
	look.air(g, v);
	look.far(g, v);
	look.shore(g, v, v.hz + 6);
	v.seen = [];
	const top = v.hz + 7;
	SHEETS.water(g, v, { top, foot: v.h, colors: look.water, mirror: 0.5, seed: 7 });
	return canvas;
};
/** The long wave of a goal on the water, with a buoy for each week and the finish on two floats. */
const waterHill = (look, m, { goal, done, weeks }) => {
	const { v, at } = m;
	const small = waves(6, [
		[1.5, 42],
		[0.7, 15]
	]);
	/** The surface of the wave. */
	const line = (x) => m.line(x) + small(x);
	/** A place in the wave, from its surface (0) to the dark foot (1). */
	const within = (x, t) => lerp(line(x), m.edge(x), t);
	const { canvas, g } = sheet(v.w, v.h, v.q, look.side);
	const { ctx } = g;
	const [light, middle] = look.water.slice(1);
	const dark = look.deep?.[2] ?? look.water[3];
	const night = look.side === -1;
	const body = under(line, -4, v.w + 4, v.h + 2);
	const highest = Math.min(...range(60, (i) => line((i / 59) * v.w)));
	ctx.fillStyle = fade(g, highest, m.foot, [light, mix(light, middle, 0.6), middle, dark]);
	ctx.fill(body);
	inside(g, body, () => {
		relief(g, line, { dark, light: look.water[0], deep: 54 });
		const roll = dice(12);
		// Light that runs with the wave: long thin spots, smaller near the surface.
		range(Math.round(v.w * 0.62), () => {
			const t = roll() ** 1.1;
			const x = roll() * v.w;
			const long = (5 + 20 * t) * (0.5 + roll());
			const turn = Math.atan((within(x + 6, t) - within(x - 6, t)) / 12);
			ctx.fillStyle = glass(roll() > 0.42 ? '#ffffff' : dark, 0.12 + roll() * 0.22);
			dot(ctx, x, within(x, t), long / 2, 0.5 + t * 0.8, turn);
		});
		// The thin top lets the light through.
		for (const [down, wide, color, a] of [
			[5, 9, look.water[0], 0.3],
			[2.2, 3.4, '#ffffff', 0.34]
		]) {
			ctx.strokeStyle = glass(color, a);
			ctx.lineWidth = wide;
			ctx.beginPath();
			for (let x = -4; x <= v.w + 4; x += 3) ctx.lineTo(x, line(x) + down);
			ctx.stroke();
		}
	});
	ctx.strokeStyle = glass('#ffffff', night ? 0.7 : 0.95);
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	for (let x = -4; x <= v.w + 4; x += 3) ctx.lineTo(x, line(x));
	ctx.stroke();
	footing(g, { ...m, edge: (x) => m.edge(x) + small(x) * 2 }, [
		mix(middle, dark, 0.7),
		dark,
		mix(dark, '#06122c', 0.3)
	]);
	// White water behind you.
	if (done !== null) {
		const roll = dice(33);
		range(Math.round(at(done) * 0.55), () => {
			const x = roll() * at(done);
			ctx.fillStyle = glass('#ffffff', 0.35 + roll() * 0.55);
			dot(ctx, x, line(x) + roll() * 3.4 - 0.4, 0.8 + roll() * 2, 0.5 + roll() * 0.9);
		});
	}
	const gap = (at(1) - at(0)) / (weeks + 1);
	range(weeks, (i) => {
		const share = (i + 1) / (weeks + 1);
		const x = at(share);
		const behind = done !== null && share <= done;
		SHORES.buoy(g, x, line(x) + 1.5, clamp(gap * 0.36, 3, 6.4), behind ? DONE : AHEAD);
	});
	const end = at(1) - 14;
	const foot = line(end) + 3;
	for (const way of [-1, 1]) {
		ctx.fillStyle = '#e9eef0';
		dot(ctx, end + way * 21, foot, 8, 2.6);
		ctx.fillStyle = glass(dark, 0.4);
		dot(ctx, end + way * 21, foot + 2.2, 8.6, 1.6);
	}
	THINGS.arch(g, end, foot, 40, ARCH[goal] ?? ['#e5402f', '#a82a20']);
	return canvas;
};

/** The land of a season in two layers: what stands still behind, and the hill or the wave. */
const paint = (scene) => {
	const water = GOALWATERS[scene.goal];
	const m = measure({ ...scene, sport: water?.sport });
	if (water) return [waterBack(water, m.v), waterHill(water, m, scene)];
	const look = GOALLANDS[scene.goal];
	return [landBack(look, m.v), landHill(look, m, scene)];
};

/** The painting of the seasons. */
export const GOALSEASON = { paint };
