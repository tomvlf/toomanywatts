// SPDX-License-Identifier: Apache-2.0
// Home: you, in the land of today's workout. The mountains behind you are the hard parts of it. The
// land itself is painted by a worker (scene.js). This file measures the page, puts the words where
// nothing covers them, and copies the layers and you onto the canvas: standing still, riding in,
// setting off, or riding on to another day.
import { D } from './draw.js';
import { P } from './places.js';
import { bottle as flask } from './room-things.js';
import { SIDES } from './sides.js';
import { VIEW } from './scene-view.js';

const { clamp, range } = P;
/** From 0 to 1 between two values, with a soft start and end. */
const ease = (a, b, v) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
/** The sport of a day: in its own words on the water and on foot, else what the plan says. */
const sportOf = ({ kind, sport }) => {
	const own = /^(swim|row|run)/.exec(kind)?.[0];
	return own ?? (kind === 'goal' ? (sport ?? 'ride') : 'ride');
};
/** What you look like on this day; null when nobody was there. */
const figureOf = (look, sport) => {
	const { kind } = look;
	if (look.absent) return sport === 'ride' && kind !== 'rest' ? 'bike' : null;
	if (kind === 'rest') return 'rest';
	if (kind === 'new') return 'bike';
	if (sport === 'ride') {
		if (look.done) return 'won';
		if (look.held || kind === 'goal') return 'wait';
	}
	if (sport === 'run' && look.done) return 'ran';
	if (sport === 'run' && look.held) return 'stands';
	return SIDES.pose(sport, kind === 'run' ? '' : kind);
};
/** What you look like while you move: nobody rides with the arms up. */
const MOVING = { won: 'climb', wait: 'steady', ran: 'run', stands: 'run' };

/**
 * Measures a day. `look` is what the day is; `size` is the page: its width and height, the part `free`
 * of the card, the top `foot` of the card, where the words end, and whether the card stands beside.
 */
const stage = (look, { w, h, free, foot: card, words, wide, q }) => {
	const { kind } = look;
	const sport = sportOf(look);
	const water = sport === 'swim' || sport === 'row';
	const place = kind === 'goal' && water ? `${sport}hard` : kind;
	const swims = sport === 'swim';
	const figure = figureOf(look, sport);
	const foot = wide ? h : Math.min(h, card + 6);
	const sky = Math.min(words + 8, foot - 90);
	let cx = free * (swims ? 0.57 : 0.5);
	const down = { rest: 50, goal: 46, new: 46 }[kind] ?? 38;
	let base = foot - down - (wide ? 34 : 0);
	// Room above you for the tops and their words, and more when your arms go up.
	let k = Math.min(2.6, (base - sky - (look.written ? 52 : 22)) / 176, free / 215);
	if (swims) {
		base = foot - Math.min(wide ? 330 : 200, (foot - sky) * 0.44);
		k = Math.min(2.5, free / 262, (base - sky) / 62);
	} else if (water) {
		base = foot - Math.min(wide ? 190 : 104, (foot - sky) * 0.26);
		k = Math.min(2.5, free / 255, (base - sky) / 150);
	} else if (kind === 'rest') k = Math.min(2.1, free / 372, (base - sky) / 250);
	else if (kind === 'goal') k = Math.min(2, (base - sky - 10) / 262, free / 268);
	else if (kind === 'new') k = Math.min(2.2, (base - sky - 10) / 210, free / 288);
	else if (look.done) k = Math.min(k, (base - sky - 6) / 226);
	else if (look.held) {
		// The barrier needs room in front of you.
		k = Math.min(k, free / (sport === 'run' ? 296 : 310));
		cx = free * (sport === 'run' ? 0.4 : 0.37);
	}
	// Your head stays below the words on the tops.
	if (look.written && !look.done && !water) k = Math.min(k, (base - sky - 30) / 200);
	k = Math.max(0.28, k);
	const share = free / w;
	const calm = ['rest', 'goal', 'new'].includes(kind);
	const view = {
		w,
		h,
		q,
		k,
		cx,
		base,
		slope: kind === 'hard' && !look.held ? Math.tan((7 * Math.PI) / 180) : 0,
		hz: base - (swims ? 34 : 77) * k,
		sky: sky + 10,
		peaks: calm || !look.steps ? [] : VIEW.peaksOf(look.steps, [0.06 * share, 0.94 * share])
	};
	return {
		look,
		sport,
		figure,
		water,
		free,
		foot,
		view,
		...VIEW.LOOKS[place],
		/** What the worker needs to paint the land. */
		scene: {
			place,
			view,
			high: Math.min(h, wide ? h : foot + 40),
			done: Boolean(look.done),
			held: Boolean(look.held),
			absent: Boolean(look.absent)
		}
	};
};

/** Whether two boxes touch; a box is left, top, right, bottom. */
const hit = (a, b, room = 4) =>
	a[0] < b[2] + room && a[2] > b[0] - room && a[1] < b[3] + room && a[3] > b[1] - room;
/**
 * Puts the words on the picture. `sizes` are what the page measured: the sign, the bubble with the
 * form, and how far the title and the line under it reach. The answer has the places of the sign and
 * the bubble (with its point, the `tail`), the tops of the hard parts, and what no other words may cover.
 */
const words = ({ look, view: v, figure, free, water, sport }, { sign, says, reach }) => {
	const { kind } = look;
	const y = VIEW.roadOf(v);
	const taken = [];
	let board = null;
	if (sign && !['rest', 'goal', 'new'].includes(kind)) {
		const [w, h] = sign;
		const x = Math.round(Math.min(free - w - 12, v.cx + 150 * v.k));
		const top = Math.max(
			reach > x - 8 ? v.sky - 6 : 60,
			water ? v.hz - h - 24 : Math.max(v.sky, y(x) - 112 * v.k - h)
		);
		board = { x, y: Math.round(top), w, h };
		taken.push([x, top, x + w, top + h]);
	}
	let bubble = null;
	if (figure && figure !== 'bike') {
		const [aside, up] = SIDES.POSES[figure].head;
		const [hx, hy] = [v.cx + aside * v.k, y(v.cx) - up * v.k - aside * v.k * v.slope];
		const r = 21 * v.k;
		taken.push([hx - r, hy - r, hx + r, hy + r]);
		if (says) {
			const [w, h] = says;
			// Behind the head for who looks right, and above it in the water and in the hammock.
			const above = ['swim', 'row', 'rest'].includes(figure);
			let [bx, by] = above
				? [hx - w * 0.3, hy - r - h - 12 - (sport === 'swim' ? 40 * v.k : 0)]
				: [hx - r - w - 8, hy - h * 0.5];
			bx = clamp(bx, 12, Math.max(12, free - w - 12));
			by = Math.max(by, v.sky);
			if (board && above) bx = Math.min(bx, board.x - w - 10);
			const tail = above ? clamp(hx - bx, 20, w - 20) : w - 16;
			bubble = { x: Math.round(bx), y: Math.round(by), tail: Math.round(tail) };
			taken.push([bx, by, bx + w, by + h]);
		}
	}
	const tops = look.written && !look.done ? VIEW.tops(v).filter(({ hard }) => hard) : [];
	return { board, bubble, tops: tops.map(({ x, y: top }) => ({ x, y: top - 5 })), taken };
};

/** Your place on the road: the canvas in cm with [0, 0] under you, turned along the slope. */
const onRoad = (ctx, v, x, height, paint) => {
	ctx.save();
	ctx.translate(x, height);
	ctx.rotate(-Math.atan(v.slope));
	ctx.scale(v.k, v.k);
	paint();
	ctx.restore();
};
/** Draws you, and for a boat also the mirror image in the water. `aside` is pixels from your place. */
const you = (ctx, { view: v }, { figure, picture, phase = null, aside = 0, height }) => {
	if (!picture) return;
	const x = v.cx + aside;
	const y = height ?? VIEW.roadOf(v)(x);
	onRoad(ctx, v, x, y, () => {
		if (figure === 'row') {
			ctx.save();
			ctx.scale(1, -1);
			ctx.globalAlpha *= 0.28;
			SIDES.draw(ctx, figure, picture, phase);
			ctx.restore();
		}
		SIDES.draw(ctx, figure, picture, phase);
	});
};
/** The white water around a swimmer, over the surface. */
const foam = (ctx, { view: v }, figure, phase = 0, aside = 0) => {
	if (figure === 'swim') SIDES.foam(ctx, v.cx + aside, VIEW.roadOf(v)(v.cx + aside), v.k, phase);
};
/** The pole of the sign, behind you. */
const pole = (ctx, { view: v }, { x, y, w, h }) => {
	const middle = x + w / 2;
	const from = y + h - 6;
	const to = Math.max(from + 30, v.base - 14 * v.k);
	ctx.fillStyle = '#8b979c';
	ctx.fillRect(middle - 3, from, 6, to - from);
	ctx.fillStyle = '#c9d2d5';
	ctx.fillRect(middle - 3, from, 2.4, to - from);
};
/** Colored paper in the air, when the work is done. */
const confetti = (ctx, { view: v }) => {
	const roll = D.dice(31);
	const colors = ['#e23b30', '#f6b53c', '#1d8388', '#ffffff', '#7b5ce0'];
	range(Math.round(v.w / 6), (i) => {
		ctx.save();
		ctx.translate(roll() * v.w, v.sky + roll() ** 1.2 * (v.base - v.sky - 30));
		ctx.rotate(roll() * 3);
		ctx.fillStyle = colors[i % 5];
		ctx.fillRect(-4, -2.2, 5 + roll() * 4, 3 + roll() * 2.5);
		ctx.restore();
	});
};
/** Copies one layer of a land, `x` pixels aside. Every layer ends at the foot of the land. */
const put = (ctx, { view: v, scene }, layer, x = 0) => {
	const top = (Math.round(scene.high * v.q) - layer.height) / v.q;
	// On whole pixels of the screen a picture is copied and not worked out again: much faster.
	ctx.drawImage(layer, Math.round(x * v.q) / v.q, top, v.w, layer.height / v.q);
};
/** The ground below the land, behind the card. */
const ground = (ctx, { view: { w, h }, scene, floor }) => {
	ctx.fillStyle = floor;
	ctx.fillRect(0, scene.high - 1, w, h);
};
/**
 * The day as it stands. `layers` is the land from the worker, `picture` is you, and `board` is the
 * place of the sign. With a `phase` you are at that part of a turn, `aside` pixels from your place.
 */
const still = (ctx, now, { layers, picture, board = null, phase = null, aside = 0 }) => {
	const [far, near, front] = layers;
	ground(ctx, now);
	put(ctx, now, far);
	put(ctx, now, near);
	if (board) pole(ctx, now, board);
	const figure = phase === null ? now.figure : (MOVING[now.figure] ?? now.figure);
	you(ctx, now, { figure, picture, phase, aside });
	put(ctx, now, front);
	if (picture) foam(ctx, now, figure, phase ?? 0, aside);
	if (now.look.done && phase === null) confetti(ctx, now);
};
/**
 * One moment of the way from one day to the next: `t` goes from 0 to 1. Each side has its stage, its
 * layers and the sheet `moves` with you in motion. On land the near ground rolls past; on the water one
 * picture fades into the other.
 */
const between = (ctx, from, to, { t, phase, hedge }) => {
	const [a, b] = [from.now, to.now];
	const v = b.view;
	const fadeIn = ease(0.15, 0.85, t);
	const rolls = !a.water && !b.water;
	const [aFar, aNear, aFront] = from.layers;
	const [bFar, bNear, bFront] = to.layers;
	/** A width on whole pixels of the screen. */
	const snap = (x) => Math.round(x * v.q) / v.q;
	// Far away the land passes slowly. What the old picture leaves open at the right is filled first.
	const shift = rolls ? v.w * 0.08 : 0;
	const open = Math.ceil(shift * t) + 1;
	// What the other picture covers, or what cannot be seen yet, is not painted: that saves a third.
	if (fadeIn < 1) {
		ground(ctx, a);
		if (rolls)
			ctx.drawImage(
				aFar,
				(v.w - open) * v.q,
				0,
				open * v.q,
				aFar.height,
				v.w - open,
				0,
				open,
				a.scene.high
			);
		put(ctx, a, aFar, -shift * t);
		if (!rolls) put(ctx, a, aNear);
	}
	if (fadeIn > 0) {
		ctx.globalAlpha = fadeIn;
		ground(ctx, b);
		const left = snap(shift * (1 - t));
		if (left) ctx.drawImage(bFar, 0, 0, left * v.q, bFar.height, 0, 0, left, b.scene.high);
		put(ctx, b, bFar, shift * (1 - t));
		if (!rolls) put(ctx, b, bNear);
		ctx.globalAlpha = 1;
	}
	/** The near ground of both days beside each other, on its way to the left. */
	const row = (one, other) => {
		put(ctx, a, one, -v.w * t);
		put(ctx, b, other, v.w * (1 - t));
	};
	if (rolls) row(aNear, bNear);
	const mine = t < 0.5 ? from : to;
	/** A value of both days, on its way from one to the other. */
	const mix = (name) => a.view[name] + (v[name] - a.view[name]) * t;
	const mid = { ...mine.now, view: { ...v, k: mix('k'), cx: mix('cx'), slope: mix('slope') } };
	const figure = MOVING[mine.now.figure] ?? mine.now.figure;
	const height = VIEW.roadOf(a.view)(mid.view.cx) * (1 - t) + VIEW.roadOf(v)(mid.view.cx) * t;
	if (mine.moves) you(ctx, mid, { figure, picture: mine.moves, phase, height });
	else {
		// A day without movement, such as the hammock: it fades with its own day.
		ctx.globalAlpha = Math.abs(2 * t - 1);
		you(ctx, mine.now, { figure: mine.now.figure, picture: mine.picture });
		ctx.globalAlpha = 1;
	}
	if (rolls) {
		row(aFront, bFront);
		const size = clamp(v.k / 1.7, 0.8, 1.3);
		if (hedge)
			ctx.drawImage(hedge, v.w * (1 - t) - 148 * size, v.base - 90 * size, 300 * size, 190 * size);
		return;
	}
	put(ctx, a, aFront);
	ctx.globalAlpha = fadeIn;
	put(ctx, b, bFront);
	ctx.globalAlpha = 1;
	if (mine.moves) foam(ctx, { view: { ...mid.view, base: height } }, figure, phase);
};

/** The bottle in the bubble with the form, standing on [0, 0]; `full` is the water, from 0 to 1. */
const bottle = (full) => {
	const defs = [];
	const art = flask(full, defs);
	return `<defs>${defs.join('')}</defs>${art}`;
};

/** Home's drawings. */
export const HOME = { MOVING, bottle, stage, words, hit, still, between };
