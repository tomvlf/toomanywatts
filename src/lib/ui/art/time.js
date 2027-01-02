// SPDX-License-Identifier: Apache-2.0
// The Time machine: you today next to you on another day. The land itself is painted by a worker
// (scene-time.js). This file measures the four pictures, says where both of you are in them, and copies
// the land, the two of you and the bottles onto the canvas. So dragging to another day paints no land.
import { FLASK } from './flask.js';
import { P } from './places.js';
import { SIDES } from './sides.js';
import { VIEW } from './scene-view.js';

const { clamp, range } = P;
/** The value a share of the way from `a` to `b`. */
const lerp = (a, b, share) => a + (b - a) * share;
/** Whether a sport is done on the water. */
const wet = (sport) => sport === 'swim' || sport === 'row';
/** The sport whose pictures are shown; a sport without its own looks like a ride. */
const known = (sport) => (['run', 'swim', 'row'].includes(sport) ? sport : 'ride');
/** The color over you on the other day, and how much of it. */
const DUSK = ['#3b2450', 0.42];
/**
 * What a picture looks like: the color of its words, the sky behind them and the ground at the foot. In the
 * numbers the ground is the side of the other day, and `light` is the sunny side.
 */
const LOOKS = {
	land: { ink: '#4a1626', sky: '#ffa664', floor: '#391e45', light: '#f4a94f' },
	water: { ink: '#4a1626', sky: '#ffa664', floor: '#232c62', light: '#5dbac4' },
	hill: { ink: '#4a1626', sky: '#ffa664', floor: '#2a0d28' },
	wave: { ink: '#06333f', sky: '#6cc2cd', floor: '#0b3c5f' }
};

/** The land of each race. */
const RACES = {
	flat: 'easy',
	five: 'run',
	ten: 'medium',
	halfway: 'easy',
	city: 'long',
	swim1500: 'swim',
	open3: 'swimmedium',
	open5: 'swimhard',
	row2000: 'row',
	head: 'rowmedium',
	rowhalf: 'rowhard'
};
/** The land behind the bottles. */
const SHORES = { ride: 'medium', run: 'run', swim: 'swimmedium', row: 'rowhard' };
/** The colors of one of the four pictures; `name` is the climb or the race. */
const look = (picture, sport, name) => {
	const water = wet(sport);
	if (picture === 'numbers') return LOOKS[water ? 'water' : 'land'];
	if (picture === 'power') return LOOKS[water ? 'wave' : 'hill'];
	return VIEW.LOOKS[picture === 'bottles' ? SHORES[known(sport)] : (RACES[name] ?? name)];
};

/* ---- numbers: a road between the other day and today ---- */

/** How high and how wide you are in each sport, in cm. */
const BODY = { ride: [165, 190], run: [172, 120], swim: [96, 262], row: [104, 300] };
/** The line of the first hill, or of the water, in the picture of the numbers. */
const crest =
	({ top, size }) =>
	(x) =>
		top +
		size *
			(5.4 * Math.sin(x / (62 * size) + 0.9) +
				2.4 * Math.sin(x / (27 * size) + 2.3) +
				1.2 * Math.sin(x / (11 * size)));
/** The road between both days: where its middle is at a height, and how wide it is there. */
const way = ({ w, h, top, size }) => {
	/** How far down the road a height is, from 0 to 1. */
	const down = (y) => clamp((y - top) / (h - top), 0, 1);
	return {
		x: (y) => {
			const t = down(y);
			const bend = 0.045 * Math.sin(t * 8.2 + 0.7) * (1.3 - 0.5 * t);
			return w * (0.42 + bend + 0.05 * (1 - t) ** 6);
		},
		wide: (y) => lerp(4, 30, down(y) ** 1.15) * size
	};
};
/**
 * Measures the numbers. `low` is where the words end and `reach` how far to the right their last line
 * goes; there are `n` rows that need at least `least` pixels each.
 */
const numbers = ({ sport: asked, w, h, q, low, n, least, reach }) => {
	const sport = known(asked);
	const span = h - low;
	// A swimmer also takes some room under the line of the water.
	const deep = sport === 'swim' ? Math.min(w * 0.04, 24) : 0;
	const room = clamp(Math.min(Math.max(92, span * 0.25), span - n * least - deep), 30, 210);
	const top = low + room;
	const row = (h - top - deep) / (n + 0.12);
	const size = clamp(Math.min(w / 390, row / 46), 0.8, 1.7);
	const first = top + deep;
	const scene = { kind: 'numbers', water: wet(sport), sport, w, h, q, top, first, row, n, size };
	// Your head may come beside the words, but never over them.
	const [high, wide] = BODY[sport];
	const k = Math.min(
		(room + (reach < w * 0.52 ? 14 : -8)) / high,
		(w * (sport === 'swim' ? 0.46 : 0.5)) / wide
	);
	const line = crest(scene);
	/** Someone on the first hill, `share` of the way across. */
	const person = (share, size, kind) => {
		const x = w * share;
		const turn = Math.atan((line(x + 20) - line(x - 20)) / 40);
		return { x, y: line(x), k: size, turn, figure: SIDES.pose(sport, kind) };
	};
	return {
		...look('numbers', sport),
		scene,
		sport,
		/** Where the first row begins, and how high each one is. */
		first,
		top,
		row,
		/** The middle of the road at a height. */
		road: way(scene).x,
		then: person(0.2, k * 0.5, 'easy'),
		now: person(sport === 'swim' ? 0.81 : 0.755, k, 'hard')
	};
};

/* ---- climbs: one mountain with a road to the top ---- */

/**
 * The shape of each mountain: how far every hairpin goes to the side, how broad the mountain is, and how
 * much of the picture a low hill takes.
 */
const CLIMBS = {
	ventoux: { bends: [0.588, 0.6, 0.586, 0.601, 0.584, 0.513], wide: 1.16, low: 0 },
	alpe: { bends: [0.505, 0.61, 0.581, 0.556, 0.576, 0.605, 0.605, 0.539], wide: 1, low: 0 },
	galibier: { bends: [0.614, 0.527, 0.515, 0.607, 0.533, 0.552], wide: 1.04, low: 0 },
	huy: { bends: [0.588, 0.539, 0.597, 0.6], wide: 1.5, low: 0.7 }
};
/** How round a mountain is: more than 1 gives a broad top with room for two riders. */
const STEEP = 1.42;
/** Measures a mountain: its size, its place and its road. `sky` is where the words end. */
const mountain = ({ name, w, h, sky }) => {
	const { bends, wide, low } = CLIMBS[name];
	const size = Math.min(1.5, Math.max(0.3, Math.min(w / 390, h / 560)));
	const base = h - 46 * size;
	// On a tall picture the mountain stays a mountain, and the sky gets the rest.
	const top = Math.max(sky + (low ? (base - sky) * (1 - low) : 136 * size), base - w * 1.05);
	const high = base - top;
	const half = Math.min(w * 0.78, high * 1.06) * wide;
	const x = w * 0.54;
	const foot = base + 6 * size;
	const points = range(bends.length + 1, (i) => {
		const last = i === bends.length;
		const v = 0.97 * (1 - i / bends.length) ** 1.08;
		const side = last ? 0 : (i % 2 ? 1 : -1) * bends[i] * (i ? 1 : 0.9);
		return {
			x: x + half * 0.94 * v ** (1 / STEEP) * side,
			y: top + (foot - top) * v + (last ? 2 : 0),
			v
		};
	});
	// The upper parts count less, because they look shorter from below.
	const long = points
		.slice(1)
		.map((p, i) => Math.hypot(p.x - points[i].x, (p.y - points[i].y) * 2));
	const all = long.reduce((a, b) => a + b, 0);
	return {
		size,
		base,
		top,
		high,
		half,
		x,
		points,
		/** How wide the road is, from the foot (1) to the top (0). */
		wide: (v) => lerp(4.4, 15, v) * Math.min(1.4, (foot - top) / 300),
		/** The place after a share of the way up, and which way you go there. */
		at: (share) => {
			let rest = clamp(share, 0, 1) * all;
			let i = 0;
			while (i < long.length - 1 && rest > long[i]) rest -= long[i++];
			const t = Math.min(1, rest / long[i]);
			const [a, b] = [points[i], points[i + 1]];
			return {
				x: lerp(a.x, b.x, t),
				y: lerp(a.y, b.y, t) + Math.sin(Math.PI * t) * 3,
				way: Math.sign(b.x - a.x) || 1
			};
		}
	};
};
/** Measures a climb. */
const climb = ({ name, w, h, q, low }) => {
	const scene = { kind: 'climb', name, w, h, q, sky: low };
	const { size, at } = mountain(scene);
	const k = 0.43 * size;
	return {
		...look('course', 'ride', name),
		scene,
		low,
		sport: 'ride',
		figures: { then: 'climb', now: 'climb' },
		/** Where someone is who is `share` as fast as the first, after `t` of the way. */
		place: (_who, share, t = 1) => {
			const { x, y, way: to } = at(share * t);
			return { x, y, k, flip: to, figure: 'climb' };
		},
		/** How high the label of the first and how far beside the second it stands. */
		label: { up: 188 * k, aside: 96 * k, middle: 84 * k },
		flag: null
	};
};

/* ---- races: two of you near the finish ---- */

/**
 * For every sport: your size, the room under the road, where the first is, how much room you take to
 * the front and to the back, how high the label stands, and how high the flag.
 */
const LANES = {
	ride: { k: 0.92, down: 70, first: 0.72, front: 92, back: 76, up: 186, flag: 236 },
	run: { k: 1.16, down: 70, first: 0.7, front: 62, back: 52, up: 190, flag: 236 },
	swim: { k: 0.76, down: 190, first: 0.68, front: 92, back: 104, up: 66, flag: 130 },
	row: { k: 0.62, down: 104, first: 0.66, front: 168, back: 110, up: 128, flag: 190 }
};
/** Measures a race. */
const race = ({ name, sport: asked, w, h, q, low }) => {
	const sport = known(asked);
	const lane = LANES[sport];
	const place = RACES[name];
	const water = wet(sport);
	const s = clamp(Math.min(w / 390, (h - low) / 380), 0.5, 1.9);
	const k = s * lane.k;
	// On a low picture there is less water under you, so the trees stay under the words.
	const base = h - Math.min(lane.down * s, (h - low) * 0.42);
	const view = {
		w,
		h,
		q,
		k,
		cx: w / 2,
		base,
		slope: 0,
		hz: base - (sport === 'swim' ? 34 : 77) * k * (sport === 'row' ? 1.5 : 1),
		sky: low + 14,
		peaks: [
			[0.3, 0.13, 0.7],
			[0.72, 0.17, 0.95]
		].map(([x, half, high]) => ({ x, half, h: high, hard: true }))
	};
	const first = lane.first * w;
	const post = Math.min(w - 12, first + lane.front * k);
	const foot = base - (sport === 'swim' ? 4 : 12) * k;
	const flag = { x: post, y: foot, high: lane.flag * k, s };
	// On the water the other one swims or rows in the lane behind yours.
	const far = water ? 0.84 : 1;
	return {
		...look('course', sport, name),
		scene: { kind: 'race', place, view, flag },
		low,
		sport,
		figures: { then: SIDES.pose(sport, 'easy'), now: SIDES.pose(sport, 'hard') },
		/** Where someone ends who is `share` as fast as the first, and where they are after `t` of it. */
		place: (who, share, t = 1) => {
			const behind = share >= 1 ? 0 : w * clamp(0.3 + (1 / share - 1) * 1.6, 0.34, 0.5);
			const end = Math.max(first - behind, lane.back * k);
			const other = who === 'then';
			return {
				x: end - (1 - t) * (w * 0.9),
				y: base - (other && water ? 14 * k : 0),
				k: k * (other ? far : 1),
				flip: 1,
				figure: SIDES.pose(sport, other ? 'easy' : 'hard')
			};
		},
		label: { up: lane.up * k + (water ? 30 * s : 2), aside: 0, middle: 0 },
		/** The cloth of the flag, which no label covers. */
		flag: [post - 48 * s, foot - flag.high - 4, post + 4, foot - flag.high + 34 * s]
	};
};
/** Measures a climb or a race. */
const course = (size) => (size.name in CLIMBS ? climb(size) : race(size));
/** Whether two boxes [left, top, right, bottom] touch. */
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/**
 * Where the names of both of you go. `people` are the places from `course`, with the size of each label;
 * the first one of them is ahead. A label stays in the picture and never lies on the other one, and on a
 * mountain also not on one of you.
 */
const labels = ({ label: { up, aside, middle }, low, flag, scene }, people, w) => {
	const { h } = scene.view ?? scene;
	const [ahead] = people;
	const taken = aside
		? people.map(({ at: { x, y, k } }) => [x - 62 * k, y - 160 * k, x + 62 * k, y])
		: [];
	return people.map(({ at: { x, y, k }, size: [wide, high] }, i) => {
		/** A label whose middle is at `cx` and whose foot is at `foot`. */
		const box = (cx, foot) => {
			const left = clamp(cx - wide / 2, 8, Math.max(8, w - wide - 8));
			const top = Math.max(low + 2, Math.min(h - high - 4, foot - high));
			return [left, top, left + wide, top + high];
		};
		const above = box(x, y - up * (k / ahead.at.k));
		const [left, right] = [-1, 1].map((to) =>
			box(x + to * (aside + wide / 2), y - middle + high / 2)
		);
		// On a mountain the second label stands on the side away from the first.
		const sides = x < ahead.at.x ? [left, right] : [right, left];
		const spots = i && aside ? [...sides, above] : [above, ...(aside ? sides : [])];
		if (flag && hit(above, flag)) spots.unshift(box(flag[0] - 4 - wide / 2, above[3]));
		// In a race the second label may also stand just before the first, or above it.
		if (i && !aside) {
			const [[left, top]] = taken;
			spots.push(box(left - 4 - wide / 2, above[3]), box(x, top - 6));
		}
		// Nothing is free: then under your feet, or under everything.
		spots.push(box(x, y + high + 10));
		const last = box(x, Math.max(...taken.map(([, , , foot]) => foot)) + high + 2);
		const spot = spots.find((one) => !taken.some((other) => hit(one, other))) ?? last;
		taken.push(spot);
		return { left: spot[0], top: spot[1] };
	});
};

/* ---- power: a hill as high as what you hold ---- */

/** How many pixels there are between two heights of a line. */
const STEP = 4;
/** A line from its heights, one for every four pixels. */
const line = (heights) => (x) => {
	const at = clamp(x / STEP, 0, heights.length - 1);
	const i = Math.min(heights.length - 2, Math.floor(at));
	return lerp(heights[i], heights[i + 1], at - i);
};
/** The room for the hill: how large you are in it, and where its highest and lowest point may be. */
const room = ({ sport: asked, w, h, low }) => {
	const sport = known(asked);
	const s = clamp(Math.min(w / 390, (h - low) / 400), 0.5, 1.8);
	const k = { ride: 0.52, run: 0.56, swim: 0.56, row: 0.44 }[sport] * s;
	const high = { ride: 200, run: 190, swim: 60, row: 130 }[sport] * k;
	// On a tall picture the hill does not get steeper: there is more sky, and more ground.
	const bottom = h - 150 * s - Math.max(0, h - low - w * 1.5) * 0.3;
	return {
		size: s,
		k,
		high,
		side: 34 * clamp(s, 0.8, 1.4),
		// At the highest point there is still room for you under the words.
		top: Math.max(low + Math.max(64 * s, high + 4), bottom - w * 0.55),
		bottom,
		/** The middle of the row with the times. */
		foot: h - Math.max(22, 27 * s)
	};
};
/** Measures the hill under today's line; `heights` are from `line`. */
const power = ({ sport: asked, w, h, q, low, heights }) => {
	const sport = known(asked);
	const { size } = room({ sport, w, h, low });
	const scene = { kind: 'power', water: wet(sport), sport, w, h, q, size, sky: low, now: heights };
	return { ...look('power', sport), scene, sport, low };
};
/** You on today's line at `x`. You climb towards your strongest seconds, so you look to the left. */
const onHill = ({ scene, sport, low }, x) => {
	const { k, high } = room({ ...scene, low });
	const now = line(scene.now);
	const reach = 34 * k;
	return {
		x,
		y: (now(x + reach) + now(x - reach)) / 2 + k,
		k,
		high,
		turn: Math.atan((now(x + reach) - now(x - reach)) / (2 * reach)),
		flip: sport === 'row' ? 1 : -1,
		figure: SIDES.pose(sport, 'hard')
	};
};

/* ---- bottles: fitness and form ---- */

/** Measures the wall with the bottles. */
const bottles = ({ sport: asked, w, h, q, low }) => {
	const sport = known(asked);
	const s = clamp(Math.min(w / 390, (h - low) / 400), 0.5, 1.7);
	const top = h - 76 * s;
	const water = wet(sport);
	const base = top + (water ? 30 : 4) * s;
	const view = {
		w,
		h,
		q,
		k: 1.25 * s,
		cx: w / 2,
		base,
		slope: 0,
		hz: base - (water ? 120 : 105) * s,
		sky: low + 6,
		peaks: [
			[0.24, 0.16, 0.62],
			[0.66, 0.2, 1]
		].map(([x, half, high]) => ({ x, half, h: high, hard: true }))
	};
	return {
		...look('bottles', sport),
		scene: { kind: 'bottles', sport, place: SHORES[sport], view, top },
		sport,
		/** Where the bottles stand, and how high the highest one is. */
		foot: top + 9 * s,
		most: Math.min(top - low - 16, w * 0.86),
		at: { then: w * 0.25, now: w * 0.69 },
		/** The middle of the words on the wall. */
		names: top + 46 * s
	};
};

/* ---- painting ---- */

/** Copies the layers of the land; each of them ends at the foot of the picture. */
const land = (ctx, { w, h, q }, layers) => {
	for (const layer of layers) {
		const high = layer.height / q;
		ctx.drawImage(layer, 0, h - high, w, high);
	}
};
/** A sheet beside the page, to color you for the other day. */
let sheet = null;
/**
 * Draws someone: `k` is pixels for one cm. With `dusk`, a color and how much of it, it is you on the
 * other day.
 */
const person = (ctx, { x, y, k, flip = 1, turn = 0, figure }, { picture, phase = null, dusk }) => {
	if (!picture) return;
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(turn);
	ctx.scale(k * flip, k);
	if (!dusk) SIDES.draw(ctx, figure, picture, phase);
	else {
		const { box, middle } = SIDES.POSES[figure];
		const [left, top, wide, high] = box;
		const { a, b } = ctx.getTransform();
		/** Canvas pixels for one cm: a bit more than the page has, because a slope blurs the picture. */
		const sharp = Math.min(3, Math.hypot(a, b) * 1.2);
		sheet ??= new OffscreenCanvas(1, 1);
		[sheet.width, sheet.height] = [Math.ceil(wide * sharp), Math.ceil(high * sharp)];
		const own = sheet.getContext('2d');
		own.scale(sharp, sharp);
		own.translate(middle - left, -top);
		SIDES.draw(own, figure, picture, phase);
		own.globalCompositeOperation = 'source-atop';
		[own.fillStyle, own.globalAlpha] = dusk;
		own.fillRect(left - middle, top, wide, high);
		ctx.drawImage(sheet, left - middle, top, wide, high);
	}
	ctx.restore();
};
/** The numbers: you on both sides of the road. */
const paintNumbers = (ctx, stage, { layers, then, now }) => {
	const { scene, sport } = stage;
	land(ctx, scene, layers);
	for (const [one, picture, dusk] of [
		[stage.then, then, ['#3b2450', 0.62]],
		[stage.now, now, null]
	]) {
		if (!picture) continue;
		const { x, y, k } = one;
		ctx.save();
		if (sport === 'row') {
			// The first wave hides what is under water.
			ctx.beginPath();
			ctx.rect(0, 0, scene.w, y + 9 * k);
			ctx.clip();
		}
		person(ctx, one, { picture, dusk });
		ctx.restore();
		if (sport !== 'swim') continue;
		// You see the swimmer through the water.
		const edge = way(scene).x(y);
		const from = dusk ? 0 : Math.max(x - 170 * k, edge + 4);
		const color = dusk ? 'rgb(57 70 127/' : 'rgb(130 210 212/';
		const wash = ctx.createLinearGradient(0, y, 0, y + 60 * k);
		wash.addColorStop(0, `${color}.28)`);
		wash.addColorStop(1, `${color}.72)`);
		ctx.fillStyle = wash;
		ctx.fillRect(from, y + 1, (dusk ? edge - 4 : scene.w) - from, 60 * k);
		SIDES.foam(ctx, x, y, k);
	}
};
/** A climb or a race: the land, and on it who is there. `phase` is how far your legs or arms turned. */
const paintCourse = (ctx, stage, { layers, people, phase = null }) => {
	const { scene, sport } = stage;
	const view = scene.view ?? scene;
	const [back, ...front] = layers;
	if (back) land(ctx, view, [back]);
	for (const { at, picture, other } of people) {
		const { x, y, k, flip, figure } = at;
		if (scene.kind === 'climb') {
			ctx.fillStyle = 'rgb(27 16 48/.25)';
			ctx.beginPath();
			ctx.ellipse(x, y + 1, 50 * k, 5 * k, 0, 0, 7);
			ctx.fill();
		}
		if (sport === 'row') {
			// A boat also lies upside down in the water.
			ctx.save();
			ctx.globalAlpha = 0.28;
			ctx.translate(0, 2 * y);
			ctx.scale(1, -1);
			person(ctx, { x, y, k, flip, figure }, { picture, phase, dusk: other ? DUSK : null });
			ctx.restore();
		}
		person(ctx, { x, y, k, flip, figure }, { picture, phase, dusk: other ? DUSK : null });
	}
	land(ctx, view, front);
	if (sport === 'swim')
		for (const { at, picture } of people)
			if (picture) SIDES.foam(ctx, at.x, at.y, at.k, phase ?? 0);
};
/** The outline of everything under a line. */
const under = (w, h, y) => {
	const shape = new Path2D();
	shape.moveTo(-4, h + 4);
	for (let x = -4; x <= w + 4; x += 2) shape.lineTo(x, y(x));
	shape.lineTo(w + 4, h + 4);
	shape.closePath();
	return shape;
};
/** A line as a path. */
const along = (w, y) => {
	const shape = new Path2D();
	for (let x = -4; x <= w + 4; x += 2) shape[x < 0 ? 'moveTo' : 'lineTo'](x, y(x));
	return shape;
};
/**
 * The hill: what you gained since the other day lies as a strip on top of it. `then` holds the heights of
 * the other day, or null when that day is not known; `x` is the chosen time.
 */
const paintPower = (ctx, stage, { layers, picture, then, x }) => {
	const { scene, sport } = stage;
	const { w, h, water, size } = scene;
	const today = line(scene.now);
	const other = then ? line(then) : today;
	const [back, strip, below, ...front] = layers;
	if (below) {
		land(ctx, scene, [back, strip]);
		ctx.save();
		ctx.clip(under(w, h, other));
		ctx.fillStyle = water ? '#1f7d9c' : '#8f3540';
		ctx.fillRect(0, 0, w, h);
		land(ctx, scene, [below]);
		ctx.restore();
	}
	/** Draws a line over the whole width. */
	const edge = (y, color, wide) => {
		ctx.strokeStyle = color;
		ctx.lineWidth = wide;
		ctx.lineJoin = 'round';
		ctx.stroke(along(w, y));
	};
	edge(other, water ? 'rgb(255 255 255/.55)' : 'rgb(91 26 48/.55)', 1.6);
	if (water) edge(today, '#ffffff', 2.6 * size);
	else {
		// The path on top of today's hill.
		edge((at) => today(at) + 1.5 * size, '#a86f4a', 8 * size);
		edge((at) => today(at) + 0.6 * size, '#ffeccb', 5.6 * size);
	}
	const you = onHill(stage, x);
	person(ctx, you, { picture });
	land(ctx, scene, front);
	if (sport !== 'swim' || !picture) return;
	ctx.save();
	ctx.translate(you.x, you.y);
	ctx.rotate(you.turn);
	ctx.scale(-1, 1);
	SIDES.foam(ctx, 0, 0, you.k);
	ctx.restore();
};
/** The two bottles; each has its height and how full it is, both from 0 to 1. */
const paintBottles = (ctx, stage, { layers, then, now }) => {
	land(ctx, stage.scene.view, layers);
	for (const who of ['then', 'now']) {
		const { high, full } = who === 'then' ? then : now;
		FLASK.paint(ctx, stage.at[who], stage.foot, stage.most * clamp(high, 0.34, 1), full);
	}
};

/** The four pictures of the Time machine. */
export const TIME = {
	CLIMBS,
	RACES,
	STEP,
	STEEP,
	look,
	numbers,
	crest,
	way,
	mountain,
	course,
	labels,
	line,
	room,
	power,
	onHill,
	bottles,
	paintNumbers,
	paintCourse,
	paintPower,
	paintBottles
};
