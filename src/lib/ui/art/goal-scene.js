// SPDX-License-Identifier: Apache-2.0
// Paints the card of a goal, away from the page: its land or its water with you in it. Only a worker
// uses this file.
import { KIT } from './scene-kit.js';
import { GROUND } from './scene-places.js';
import { GOALLANDS, LANDPARTS } from './goal-lands.js';
import { GOALWATERS } from './goal-waters.js';
import { SHEETS } from './scene-sheets.js';
import { SHORES } from './scene-waters.js';
import { SIDES } from './sides.js';
import { VIEW } from './scene-view.js';

const { clamp, flowers, grass, hill, lerp, pine, posts, road, waves, wood } = KIT;
const { beds, between, front, plus } = GROUND;
const { plain } = LANDPARTS;

/** An empty canvas of `w` by `h` with `q` canvas pixels for each of them, and the brush for it. */
const empty = (w, h, q, side = 1) => {
	const canvas = new OffscreenCanvas(
		Math.max(1, Math.round(w * q)),
		Math.max(1, Math.round(h * q))
	);
	const ctx = canvas.getContext('2d');
	ctx.scale(q, q);
	return { canvas, g: { ctx, sun: side, q, w, h, x0: -2, x1: w + 2 } };
};
/** The sea between the horizon and the beach. */
const sea = (g, v, { share, colors, things }) => {
	const [top, foot] = [v.hz + 1, lerp(v.hz, v.base - 13 * v.k, share) + 12];
	v.seen = [];
	SHEETS.water(g, v, { top, foot, colors, mirror: 0.4, seed: 6 });
	things(g, v, top, foot);
	return share;
};
/** The meadow beside the road with everything on it, and the road itself. */
const ground = (g, v, look) => {
	const { meadow, trees, things, road: way } = look;
	const wave = waves(9, [
		[9, 160],
		[4, 54]
	]);
	const start = look.sea ? look.sea.share + 0.02 : 0.32;
	const y = plus(between(v, start), (x) => wave(x) * (look.sea ? 0.35 : 1));
	hill(g, { y, colors: meadow.slice(0, 3), foot: v.h, edge: meadow[3], deep: 80, seed: 3 });
	things(g, v, y);
	if (trees.kind) {
		const high = (trees.kind === pine ? 66 : 54) * v.tall;
		for (const [a, b, seed] of [
			[-10, v.w * 0.16, 15],
			[v.w * 0.88, v.w * 1.04, 12]
		])
			wood(g, {
				y: plus(between(v, 0.66), wave),
				a,
				b,
				gap: 24,
				low: high * 0.66,
				high: high * 1.15,
				tones: trees.tones,
				kind: trees.kind,
				seed,
				deep: 14
			});
	}
	hill(g, {
		y: between(v, 0.84),
		colors: meadow.slice(0, 3),
		foot: v.h,
		edge: meadow[3],
		deep: 40,
		seed: 8
	});
	if (look.street) look.street(g, v);
	grass(g, {
		y: between(v, 1),
		low: 4,
		high: 12,
		colors: [meadow[0], meadow[2], meadow[3]],
		count: v.w * 1.2,
		seed: 4,
		wide: 1
	});
	if (way.kind !== 'sand' && way.posts !== false) posts(g, v);
	road(g, { ...v, ...way });
};
/** The card of a goal on the water: you in the lane, in the lake or in the boat. */
const waterCard = ({ goal, w, h, q, title }, you) => {
	const look = GOALWATERS[goal];
	const swims = look.sport === 'swim';
	// A boat is long: its oars may pass the edge of the card.
	const fits = swims
		? Math.min((w * 0.94) / 214, (h - title) / 200)
		: Math.min((w * 1.04) / 400, (h - title) / 190);
	const k = swims ? 1.1 : 0.9;
	const s = fits / k;
	const [W, H] = [w / s, h / s];
	const top = (title + 4) / s;
	const base = swims ? Math.max(top + 92, Math.min(H * 0.66, H - 96)) : H - clamp(H * 0.17, 44, 96);
	const hz = swims ? base - Math.min(56, (base - top) * 0.4) : base - clamp(H * 0.2, 74, 130);
	const view = {
		w: W,
		h: H,
		q: q * s,
		k,
		base,
		cx: W * (swims ? 0.56 : 0.5),
		slope: 0,
		hz,
		sky: top,
		peaks: []
	};
	const v = { ...view, y: VIEW.roadOf(view), tall: 1 };
	const { list, road: near } =
		goal === 'swim1500'
			? SHORES.pool(v, look)
			: swims
				? SHORES.lake(v, look)
				: SHORES.rowing(v, look);
	const { canvas, g } = empty(W, H, v.q, look.side);
	/** Copies one sheet of the water. */
	const copy = (sheet) => g.ctx.drawImage(sheet.canvas, 0, 0, W, H);
	list.slice(0, near).forEach(copy);
	SIDES.ride(g.ctx, v, { figure: look.sport, picture: you });
	list.slice(near).forEach(copy);
	if (swims && you) SIDES.foam(g.ctx, v.cx, base, k);
	return canvas;
};
/**
 * The card of a goal, `w` by `h` pixels of the page; the words end at `title`. You are as large as the
 * room under the words allows, and the land is measured after you.
 */
const card = (scene, you) => {
	const { goal, pose, w, h, q, title } = scene;
	if (goal in GOALWATERS) return waterCard(scene, you);
	const look = GOALLANDS[goal];
	const runs = pose === 'run';
	// Pixels of the page for one cm of you, and how much smaller that is than the land is painted.
	const fits = Math.min((w * 0.9) / (runs ? 128 : 190), ((h - title) * 0.84) / 196);
	const s = fits / 1.02;
	const [W, H] = [w / s, h / s];
	const k = 1.02;
	const base = H - Math.max(26, Math.min(64, H * 0.11));
	const view = {
		w: W,
		h: H,
		q: q * s,
		k,
		base,
		cx: W * (runs ? 0.44 : 0.5),
		slope: look.slope,
		// The mountains stay below the words, so with little room the horizon is lower.
		hz: Math.min(base - 62, Math.max(base - clamp(H * 0.2, 104, 150), (title + 4) / s + 70)),
		sky: (title + 4) / s,
		peaks: []
	};
	const v = { ...view, y: VIEW.roadOf(view), tall: 1 };
	const { canvas, g } = empty(W, H, v.q, look.side);
	look.air(g, v);
	look.far(g, v);
	if (look.sea) sea(g, v, look.sea);
	else plain(g, v, look.low);
	ground(g, v, look);
	SIDES.ride(g.ctx, v, { figure: pose, picture: you });
	front(g, v, { ...look.front, high: 15 });
	flowers(g, beds(v, 16, 4, 10, 20), { petals: look.petals, stem: look.stem, size: 2.8 });
	return canvas;
};

/** The painting of the cards. */
export const GOALSCENE = { card };
