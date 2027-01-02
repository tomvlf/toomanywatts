// SPDX-License-Identifier: Apache-2.0
// Paints whole landscapes, away from the page: the day on Home in three layers, so the near ones can
// pass faster than the far ones, the road of the Library, the four pictures of the Time machine, and
// small pictures of a place. Only a worker uses this file.
import { CLIMB } from './scene-climb.js';
import { KIT } from './scene-kit.js';
import { PLACES } from './scene-places.js';
import { SHEETS } from './scene-sheets.js';
import { TIMELAND } from './scene-time.js';
import { WALL } from './scene-wall.js';
import { SIDES } from './sides.js';
import { VIEW } from './scene-view.js';
import { TIME } from './time.js';
import { P } from './places.js';

const { bush, clamp, cloud, glass, lerp, range, shadow } = KIT;
/** An empty canvas of `w` by `h` pixels of the page, with `q` canvas pixels for each of them. */
const empty = (w, h, q) => {
	const canvas = new OffscreenCanvas(
		Math.max(1, Math.round(w * q)),
		Math.max(1, Math.round(h * q))
	);
	const ctx = canvas.getContext('2d');
	ctx.scale(q, q);
	return { canvas, ctx };
};
/** Where the workout is no mountain but a low hill: its share of that height, and where it starts. */
const LOW = { easy: [0.42, 10], row: [0.34, 14] };
/** Flags on the tops, when the work is done. The pool has no hills to put them on. */
const flags = (ctx, v, place) => {
	if (place === 'swim') return;
	const low = LOW[place];
	for (const { x, y: top, high } of VIEW.tops(v)) {
		const y = low ? v.hz - low[1] - high * low[0] : top;
		ctx.fillStyle = '#4b2a30';
		ctx.fillRect(x - 1, y - 30, 2.4, 36);
		ctx.fillStyle = '#e23b30';
		ctx.beginPath();
		ctx.moveTo(x + 1, y - 30);
		ctx.bezierCurveTo(x + 11, y - 34, x + 17, y - 25, x + 29, y - 30);
		ctx.lineTo(x + 28, y - 13);
		ctx.bezierCurveTo(x + 17, y - 9, x + 11, y - 17, x + 1, y - 13);
		ctx.fill();
		ctx.strokeStyle = '#ffffff';
		ctx.lineWidth = 2.4;
		ctx.lineCap = ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(x + 9, y - 21);
		ctx.lineTo(x + 13, y - 17);
		ctx.lineTo(x + 20, y - 26);
		ctx.stroke();
	}
};
/** Dark clouds on a day that the coach holds back. */
const gloom = (g, v) => {
	const high = v.hz - v.sky;
	for (const [x, y, size, seed] of [
		[0.12, 0.3, 120, 4],
		[0.5, 0.12, 96, 9],
		[0.86, 0.36, 132, 6]
	])
		cloud(g, v.w * x, v.sky + 20 + high * y, size, '#b9afc0', '#7d7389', seed);
};
/** The closed road: a barrier in front of you, or on the water a line of floats across it. */
const shut = (g, v, water) => {
	const { ctx } = g;
	if (!water) {
		const x = v.cx + 142 * v.k;
		return SHEETS.art(g, x, v.y(x) - 3 * v.k, 1.5 * v.k, P.barrier());
	}
	const y = lerp(v.hz, v.base, 0.42);
	const size = 0.62 * v.k;
	ctx.fillStyle = '#ffffff';
	ctx.globalAlpha = 0.5;
	ctx.fillRect(-4, y + 2.4 * size, v.w + 8, 1.2);
	ctx.globalAlpha = 1;
	range(Math.ceil(v.w / (13 * size)) + 1, (i) => {
		ctx.fillStyle = i % 2 ? '#ffffff' : '#e5402f';
		ctx.beginPath();
		ctx.roundRect(i * 13 * size - 5 * size, y - 1.5 * size, 11 * size, 6 * size, 3 * size);
		ctx.fill();
	});
	// Ahead of you, and clear of the sign and the card.
	const x = Math.min(v.w * 0.74, v.cx + 80 * v.k);
	SHEETS.art(g, x, y + 1.5 * size, 1.5 * size, P.barrier());
};
/** Takes most of the color away, for a day on which nobody was there. */
const pale = ({ canvas, ctx }, w, h, q) => {
	const before = empty(w, h, q);
	before.ctx.drawImage(canvas, 0, 0, w, h);
	ctx.save();
	ctx.globalCompositeOperation = 'saturation';
	ctx.globalAlpha = 0.82;
	ctx.fillStyle = '#808080';
	ctx.fillRect(0, 0, w, h);
	// That also filled what was open, so only the old shapes stay.
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = 'destination-in';
	ctx.drawImage(before.canvas, 0, 0, w, h);
	ctx.restore();
};
/** The same picture without the empty rows above it: the page then copies less, which a phone feels. */
const trim = ({ canvas, ctx }) => {
	const { width, height } = canvas;
	const filled = new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer).findIndex(
		(pixel) => pixel !== 0
	);
	const top = Math.floor(filled / width);
	if (top < 1) return canvas;
	const rest = new OffscreenCanvas(width, height - top);
	rest.getContext('2d').drawImage(canvas, 0, -top);
	return rest;
};
/** The same for a canvas on its own. */
const trimmed = (canvas) => trim({ canvas, ctx: canvas.getContext('2d') });
/**
 * The land of one day: `far` passes slowly, `near` as fast as the road, and `front` stands before you.
 * `high` is how far down the page shows it. `bike` is the picture of the bike that leans on a tree on a
 * day off.
 */
const day = ({ place, view, high, done, held, absent }, bike) => {
	const v = { ...view, y: VIEW.roadOf(view) };
	const { list, road, extra } = PLACES[place](v);
	const { w, h, q } = v;
	/** The tools to paint on a sheet that is already there. */
	const brush = (sheet) => ({ ctx: sheet.canvas.getContext('2d'), sun: 1, q, w, h });
	const water = place.startsWith('swim') || place.startsWith('row');
	if (done) flags(list[1].canvas.getContext('2d'), v, place);
	if (held) {
		gloom(brush(list[0]), v);
		shut(brush(list[road - 1]), v, water);
	}
	/** Some sheets on top of each other in one picture. */
	const join = (wanted) => {
		const made = empty(w, high, q);
		list.forEach((sheet, i) => {
			if (!wanted(sheet, i)) return;
			if (bike && extra?.at === i) {
				made.ctx.save();
				made.ctx.translate(extra.x, extra.y);
				made.ctx.scale(extra.k, extra.k);
				SIDES.draw(made.ctx, extra.figure, bike);
				made.ctx.restore();
			}
			made.ctx.drawImage(sheet.canvas, 0, 0, w, h);
		});
		if (absent) pale(made, w, high, q);
		return made;
	};
	const near = join((_, i) => i >= road);
	// Behind the card the land ends: there it turns into the plain ground.
	if (high < h - 1) {
		const { ctx } = near;
		const { floor } = VIEW.LOOKS[place];
		const fade = ctx.createLinearGradient(0, high - 36, 0, high);
		fade.addColorStop(0, `${floor}00`);
		fade.addColorStop(1, floor);
		ctx.fillStyle = fade;
		ctx.fillRect(0, high - 36, w, 37);
	}
	return [
		join(({ depth }, i) => i < road && depth < 0.3),
		join(({ depth }, i) => i < road && depth >= 0.3),
		near
	].map(trim);
};
/** Colors what is painted red, for an all-out effort on the water. */
const blush = (ctx, w, h) => {
	ctx.save();
	ctx.globalCompositeOperation = 'source-atop';
	ctx.fillStyle = glass('#ff3d2e', 0.24);
	ctx.fillRect(0, 0, w, h);
	ctx.restore();
};
/** A white stone with a yellow head, as beside French roads; on the water a buoy. */
const stone = (g, v, x, water) => {
	const { ctx } = g;
	const { y, s } = VIEW.stoneAt(v, x, water);
	const [w, h] = [32 * s, 40 * s];
	/** One filled oval. */
	const oval = (cx, cy, rx, ry, color, turn = 0) => {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.ellipse(cx, cy, rx, ry, turn, 0, 7);
		ctx.fill();
	};
	if (water) {
		oval(x, y + 2, w * 0.66, 4 * s, glass('#0b2c44', 0.25));
		oval(x, y - h * 0.34, w * 0.58, h * 0.42, '#f0603a');
		return oval(x + w * 0.2, y - h * 0.54, w * 0.22, h * 0.1, glass('#ffd9b8', 0.55), 0.3);
	}
	shadow(g, x, y, w * 0.8);
	ctx.save();
	ctx.beginPath();
	ctx.moveTo(x - w / 2, y);
	ctx.lineTo(x - w / 2, y - h * 0.62);
	ctx.bezierCurveTo(x - w / 2, y - h * 1.1, x + w / 2, y - h * 1.1, x + w / 2, y - h * 0.62);
	ctx.lineTo(x + w / 2, y);
	ctx.clip();
	ctx.fillStyle = '#fbf7ec';
	ctx.fillRect(x - w, y - h * 0.62, w * 2, h);
	ctx.fillStyle = '#f2b632';
	ctx.fillRect(x - w, y - h * 1.2, w * 2, h * 0.6);
	ctx.fillStyle = glass('#5a4a52', 0.16);
	ctx.fillRect(x - w / 2, y - h * 0.6, w * 0.14, h);
	ctx.restore();
};
/**
 * The land of the Library in two layers, behind you and in front of you. At the foot it turns into the
 * plain ground `floor`, 24 pixels before the end. `red` colors the water for an all-out effort.
 */
const slide = ({ place, view, stones, water, red, floor }) => {
	const v = { ...view, y: VIEW.roadOf(view) };
	const { list, road } = PLACES[place](v);
	const { w, h, q } = v;
	if (red) for (const { canvas } of list) blush(canvas.getContext('2d'), w, h);
	const g = { ctx: list[road - 1].canvas.getContext('2d'), sun: 1, q, w, h };
	for (const x of stones) stone(g, v, x, water);
	/** Some sheets on top of each other in one picture. */
	const join = (sheets) => {
		const made = empty(w, h, q);
		for (const { canvas } of sheets) made.ctx.drawImage(canvas, 0, 0, w, h);
		return made;
	};
	const [back, front] = [join(list.slice(0, road)), join(list.slice(road))];
	const fade = front.ctx.createLinearGradient(0, h - 64, 0, h - 24);
	fade.addColorStop(0, `${floor}00`);
	fade.addColorStop(1, floor);
	front.ctx.fillStyle = fade;
	front.ctx.fillRect(0, h - 64, w, 65);
	return [back.canvas, trim(front)];
};
/** The finish of a race: a post with a chequered flag that moves in the wind. */
const post = (ctx, { x, y, high, s }) => {
	ctx.fillStyle = '#eef2f3';
	ctx.fillRect(x - 2 * s, y - high, 4 * s, high);
	ctx.fillStyle = '#b6c0c5';
	ctx.fillRect(x - 2 * s, y - high, 1.6 * s, high);
	const cell = 7.4 * s;
	range(24, (i) => {
		const [column, row] = [i % 6, Math.floor(i / 6)];
		ctx.fillStyle = (column + row) % 2 ? '#ffffff' : '#1c2733';
		ctx.fillRect(
			x - 2 * s - (column + 1) * cell,
			y - high + row * cell + Math.sin(column * 0.8) * 2 * s,
			cell + 0.5,
			cell + 0.5
		);
	});
};
/** The stones, the leaves and the flowers of the wall under the bottles, for each sport. */
const WALLS = {
	ride: { leaf: ['#6db84f', '#2f7a42', '#a5d85f'], petals: ['#ffffff', '#ffe768'] },
	run: {
		stones: ['#e0bfa8', '#cda590', '#efd6c0', '#b98d80'],
		leaf: ['#bf6284', '#7f3668', '#eaa088'],
		petals: ['#ffffff', '#ffd0e0']
	},
	swim: {
		stones: ['#bcc7c0', '#a5b3ad', '#d2dbd2', '#8fa09a'],
		leaf: ['#4d9450', '#256a4c', '#8fce6c'],
		petals: ['#ffffff', '#ffe768']
	},
	row: {
		stones: ['#b9b2d8', '#a39bc9', '#d2cbe8', '#8b82b8'],
		leaf: ['#5d58ae', '#343080', '#9a90dc'],
		petals: ['#ffffff', '#ffd6ec']
	}
};
/** The land of one picture of the Time machine, in the layers that time.js copies. */
const time = (scene) => {
	const { kind } = scene;
	if (kind === 'numbers') return TIMELAND.numbers(scene);
	if (kind === 'climb') return [CLIMB.climb(scene)];
	if (kind === 'power') return TIMELAND.power(scene).map(trimmed);
	const { place, view } = scene;
	const v = { ...view, y: VIEW.roadOf(view) };
	const { list, road } = PLACES[place](v);
	const { w, h, q } = v;
	/** Some sheets on top of each other in one picture. */
	const join = (sheets) => {
		const made = empty(w, h, q);
		for (const { canvas } of sheets) made.ctx.drawImage(canvas, 0, 0, w, h);
		return made;
	};
	if (kind === 'race') {
		const back = join(list.slice(0, road));
		post(back.ctx, scene.flag);
		return [back.canvas, trim(join(list.slice(road)))];
	}
	const water = place.startsWith('swim') || place.startsWith('row');
	const made = join(water ? list.slice(0, road) : list);
	const g = { ctx: made.ctx, sun: 1, q, w, h, x0: -2, x1: w + 2 };
	WALL.wall(g, v, scene.top, WALLS[scene.sport]);
	WALL.corners(g, v, scene.top, WALLS[scene.sport]);
	return [made.canvas];
};
/** The bushes that hide the place where two days meet, on ground of this color. */
const hedge = ({ k, q, floor }) => {
	const size = clamp(k / 1.7, 0.8, 1.3);
	const { canvas, ctx } = empty(300 * size, 190 * size, q);
	const g = { ctx, sun: 1, q, w: 300, h: 190 };
	bush(g, 110 * size, 120 * size, 74 * size, [floor, '#2b5a46', '#4b8a52', '#86bd62'], 4);
	bush(g, 186 * size, 134 * size, 62 * size, [floor, '#244d40', '#3f7a4c', '#74ad5a'], 9);
	return canvas;
};
/** A chequered flag on a pole, for the day of the goal. */
const finish = (ctx, x, foot, high) => {
	ctx.fillStyle = '#10333f';
	ctx.fillRect(x, foot - high, 3, high);
	const size = high * 0.11;
	range(12, (i) => {
		const [column, row] = [i % 4, Math.floor(i / 4)];
		ctx.fillStyle = (column + row) % 2 ? '#ffffff' : '#10333f';
		ctx.fillRect(x + 3 + column * size, foot - high + row * size, size + 0.3, size + 0.3);
	});
};
/** A small picture of a climb: the top of the mountain with its road. */
const climbMini = (name, w, h, q) => {
	const [W, H] = [300, 330];
	const sharp = Math.max(0.7, (w * q) / W);
	const canvas = CLIMB.climb({ name, w: W, h: H, q: sharp, sky: 40 });
	const made = empty(w, h, q);
	const high = (W * h) / w;
	made.ctx.drawImage(canvas, 0, (H - high) * 0.6 * sharp, W * sharp, high * sharp, 0, 0, w, h);
	return made.canvas;
};
/**
 * A small picture of a place, `w` by `h` pixels of the page with `q` canvas pixels for each. It shows
 * the middle of a larger picture, so that trees and mountains keep their size.
 */
const mini = ({ place, peaks, w, h, q, red }) => {
	if (place in TIME.CLIMBS) return climbMini(place, w, h, q);
	const [W, H] = [Math.max(260, (300 * w) / h), 300];
	const swims = place.startsWith('swim');
	const k = place === 'rest' ? 0.62 : 0.9;
	const base = H - (swims ? 90 : 40);
	const view = {
		w: W,
		h: H,
		q: Math.max(0.7, (h * q) / H),
		k,
		base,
		cx: W / 2,
		slope: { hard: 0.12, allout: 0.3 }[place] ?? 0,
		hz: base - (swims ? 30 : 77 * k),
		sky: 16,
		peaks
	};
	const goal = place === 'goal';
	const { list } = PLACES[goal ? 'easy' : place]({ ...view, y: VIEW.roadOf(view) });
	const { canvas, ctx } = empty(w, h, q);
	const wide = (H * w) / h;
	for (const sheet of list)
		ctx.drawImage(
			sheet.canvas,
			((W - wide) / 2) * view.q,
			0,
			wide * view.q,
			H * view.q,
			0,
			0,
			w,
			h
		);
	if (red) blush(ctx, w, h);
	if (goal) finish(ctx, w * 0.36, h * 0.9, h * 0.66);
	return canvas;
};

/** The painting of whole landscapes. */
export const SCENE = { day, hedge, mini, slide, time };
