// SPDX-License-Identifier: Apache-2.0
// The way to a goal over open water. One flat stretch of water runs to the horizon; numbered buoys
// stand where the weeks are, small ones show the way between them, and the shore of the goal comes
// closer. Everything lies where the app's own road (road.ts) puts it and is painted on one canvas in
// one go, without rounding, so nothing can lag behind or jump.
import { sprite, paintArt } from '../figures-3d/paint.js';
import { FIGURES } from '../figures-3d/figures.js';
import { outdoorPool } from './pool.js';
import { sailboat, rescue, fish, marker } from './boats.js';
import { D } from '../../../src/lib/ui/art/draw.js';
import { P } from '../../../src/lib/ui/art/places.js';
import { L } from '../../../src/lib/ui/art/lands.js';
import { WATERGOALS } from '../../../src/lib/ui/art/water-goals.js';
import { WATERS } from '../../../src/lib/ui/art/waters.js';
import { ROAD } from '../../../src/lib/ui/art/road.js';

const { blend } = ROAD;
const TAU = 2 * Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** From 0 to 1 between two values, with a soft start and end. */
const ease = (a, b, v) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
/** Always the same "random" number between 0 and 1 for two whole numbers. */
const hash = (a, b = 0) => {
	let h = Math.imul(a + 1013, 374761393) ^ Math.imul(b + 7919, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** What is different for each goal: its shore, its boats and its small buoys. */
const LOOKS = {
	swim1500: {
		grows: 0.16,
		marker: ['#f0533f', '#c93a2c'],
		land: ['#fff3dc', '#f6dfb4', '#7cc79a'],
		shore: 'palms',
		boats: (x) => [x[1], x[3], x[2]],
		fish: null
	},
	open3: {
		grows: 0.42,
		marker: ['#ff7a33', '#dc5a1c'],
		land: ['#f3dfae', '#e6cb8f', '#7fb08c'],
		shore: 'firs',
		boats: (x) => [
			() => sailboat('#1d6c91', '#124b69', '#ffffff', '#dbe9f0', '#ffb184', '#f0533f'),
			x[1],
			() => rescue(),
			x[3],
			() => sailboat('#c9402f', '#96291c', '#fff3dc', '#ead9b8', '#fbb13c', '#1d8388')
		],
		fish: ['#f2896b', '#fff0d8', '#c95a42']
	},
	open5: {
		grows: 0.14,
		marker: ['#ff7a33', '#d9501c'],
		land: ['#f6cf95', '#e4ab74', '#9a6f5c'],
		shore: 'palms',
		boats: (x) => [
			() => sailboat('#5b2140', '#3d1230', '#fff3dc', '#f0cfa4', '#ff9f7a', '#fbb13c'),
			x[3],
			() => rescue(),
			x[0],
			() => sailboat('#23507f', '#16365b', '#ffe3bd', '#eebd8f', '#e2694a', '#fffaf0')
		],
		fish: ['#4a69a8', '#ffe3c8', '#2f4a86']
	},
	row2000: {
		grows: 0.3,
		marker: ['#f0533f', '#c93a2c'],
		land: ['#bfe0a0', '#8fcb86', '#6fb578'],
		shore: 'round',
		boats: (x) => [
			x[0],
			x[1],
			x[3],
			() => sailboat('#f0533f', '#b8372a', '#ffffff', '#d9e8f4', '#fbb13c', '#123b6b')
		],
		fish: ['#3f79b8', '#e8f4fb', '#285a92']
	},
	head: {
		marker: ['#d9652c', '#a9471a'],
		land: null,
		boats: (x) => [
			x[0],
			x[2],
			x[3],
			x[4],
			() => sailboat('#7d2f3c', '#571d2a', '#fff3d8', '#ecd0a2', '#e08a4c', '#1d8388')
		],
		fish: ['#4f8a88', '#fff0d2', '#2f6264']
	},
	rowhalf: {
		grows: 0.3,
		marker: ['#fbb13c', '#d98a1c'],
		land: ['#8d7cc4', '#6a5aa8', '#3d3680'],
		shore: 'night',
		boats: (x) => [
			x[0],
			x[2],
			x[3],
			() => sailboat('#ff8fa9', '#b8567a', '#e9dcff', '#b6a3e0', '#ffe08a', '#8fe3c8')
		],
		fish: ['#8f8ad8', '#f0e6ff', '#5f5ab0']
	}
};
/** What stands on the shore of the goal, behind the arch. */
const SHORE = {
	firs: () =>
		P.pines(
			[
				[-46, 0, 84],
				[-20, 2, 112],
				[8, 0, 92],
				[36, 3, 120],
				[60, 0, 78]
			],
			'#2c6a5c',
			'#4f9078'
		),
	round: () =>
		P.trees(
			[
				[-44, 0, 72],
				[-10, 2, 92],
				[28, 0, 78],
				[58, 2, 66]
			],
			'#2f7a5c',
			'#58a674',
			'#4b5a3c'
		),
	night: () =>
		P.trees(
			[
				[-40, 0, 70],
				[0, 2, 92],
				[42, 0, 74]
			],
			'#2c2b68',
			'#4a478f',
			'#151744'
		),
	palms: (ink) => {
		const { line, fill } = D;
		return [
			[-40, 78],
			[6, 108],
			[50, 84]
		]
			.map(([x, h]) => {
				const top = [x + h * 0.12, -h];
				const leaves = [
					[-0.52, 0.06],
					[-0.4, -0.24],
					[0.02, -0.4],
					[0.44, -0.22],
					[0.52, 0.1]
				]
					.map(
						([dx, dy]) =>
							`M${top}Q${top[0] + h * dx * 0.5} ${top[1] + h * (dy - 0.24)} ${top[0] + h * dx} ${top[1] + h * dy}Q${top[0] + h * dx * 0.5} ${top[1] + h * (dy - 0.06)} ${top}z`
					)
					.join('');
				return (
					line(`M${x} 0C${x + h * 0.07} ${-h * 0.4} ${x} ${-h * 0.7} ${top}`, ink[0], h * 0.06) +
					fill(leaves, ink[1])
				);
			})
			.join('');
	}
};
/**
 * Makes the scene. `size`, `spot`, `goal`, `weeks`, `current` and `now` are what ROAD.land takes.
 * `draw(at)` paints everything for a swimmer at that place.
 */
export function waterRoad(
	canvas,
	{ goalId, size, spot: bends, goal, weeks, current, now, wide, who, people }
) {
	const look = WATERGOALS[goalId];
	const own = LOOKS[goalId];
	const crossing = goalId === 'head';
	const swims = look.sport === 'swim';
	const { w, h, top, me } = size;
	const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
	canvas.width = Math.round(w * dpr);
	canvas.height = Math.round(h * dpr);
	const ctx = canvas.getContext('2d', { alpha: false });
	/** How large things are drawn: the water is wider on a computer. */
	const u = wide ? 1.3 : 1;
	/** Pixels per centimetre of the one in the water. */
	const body = (swims ? 1.14 : 0.46) * u;
	const figure = swims ? 'swimmer' : 'rower';
	const { strokes } = FIGURES[figure];
	/** Which moment of the stroke you are in at the start of the course. */
	const begin = swims ? 0.22 : 0.1;
	/** The one in the next lane or boat. */
	const rival = who === 'man' ? 'woman' : 'man';
	/** How much room the course has, in road widths; stoneStop takes the same number. */
	const lane = swims ? 3.3 : 4.6;
	const aside = 10.5 * u * 1.3 * lane;
	/** How far the small buoys stand from the middle: the oars pass between them. */
	const gate = swims ? aside * 1.18 : 274 * body;
	const night = goalId === 'rowhalf';

	/* ---- made once ---- */
	/** A drawing in a box, for this screen. */
	const make = (art, box, most = 1.5, color) => sprite(art, box, most * u * dpr, color);
	const buoys = [false, true].map((done) => make(look.stone(done), [-22, -40, 44, 48], 2.6));
	const small = make(marker(...own.marker), [-20, -34, 40, 42], 0.8);
	const boats = own
		.boats(look.extras.map((e) => e.art))
		.map((art) => make(art(), [-170, -130, 340, 160], 1.5));
	const jumper = own.fish && make(fish(...own.fish), [-30, -20, 58, 38], 1.5);
	const finish = make(look.finish(), [-150, -160, 300, 190], 1.3);
	const arch =
		crossing &&
		make(P.group(0, 8, 2.5, WATERS.bridge('#f4dcc0', '#c79a78')), [-150, -160, 300, 190], 1.3);
	const wood =
		own.land &&
		make(
			SHORE[own.shore](night ? [] : ['#8a5a44', goalId === 'open5' ? '#5a4560' : '#3f9a78']),
			[-110, -135, 220, 145],
			1.3
		);
	const shirts = ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8', '#ffffff'];
	const crowd =
		own.land &&
		make(
			L.people(-60, 60, 5, shirts, 1.7, () => 0),
			[-70, -40, 140, 46],
			1.3
		);
	/** The sky and the far land, a little wider than the page so that they can shift. */
	const OUT = 24;
	const sky = document.createElement('canvas');
	const horizon = top + 2;
	{
		sky.width = Math.ceil((w + OUT * 2) * dpr);
		sky.height = Math.ceil((horizon + 30) * dpr);
		const c = sky.getContext('2d');
		c.scale(dpr, dpr);
		const k = clamp(top / 190, 0.55, 1) * (wide ? 1 : 0.86);
		paintArt(c, look.sky(w + OUT * 2, horizon + 30));
		paintArt(c, look.far({ w: w + OUT * 2, h: h, y: horizon - 124 * k, u: k, wide, flat: true }));
	}
	const water = ctx.createLinearGradient(0, horizon, 0, h);
	const [far, half, near] = look.ground;
	water.addColorStop(0, far);
	water.addColorStop(0.22, blend(far, half, 0.62));
	water.addColorStop(0.5, blend(half, near, 0.2));
	water.addColorStop(1, blend(half, near, 0.88));
	const light = look.rim;
	const sun = {
		x: w * (goalId === 'open5' ? 0.6 : night ? 0.8 : 0.76),
		color: night ? '#ffe9b4' : '#fffdf0'
	};
	/** The whole page again. */
	const page = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	const pool =
		goalId === 'swim1500'
			? outdoorPool({ ctx, page, size, goal, wide, u, hash, make, horizon, ease })
			: null;
	/** Where a place is on the page; the lanes of a pool have no bends. */
	const spot = pool?.spot ?? bends;

	/* ---- what lies along the course, far to near ---- */
	const things = [];
	/** The side of the course where the buoy of a week stands; the other side is free. */
	const inner = (place) => (Math.sin(place * 0.75) > 0 ? -1 : 1);
	const room = Math.max(1, w / 430);
	weeks.forEach((_, i) => {
		const place = i === current ? now : i + 1;
		things.push({ place, kind: 'week', i });
	});
	// Small buoys on both sides of the course; the numbered one takes the place of one of them.
	for (let place = 0; !pool && place < goal - 0.3; place += 0.5)
		for (const side of [-1, 1]) {
			const week = Math.abs(place - Math.round(place)) < 0.1;
			if (week && side === inner(place)) continue;
			things.push({ place, kind: 'small', x: side * gate });
		}
	// Here and there a boat, by turns left and right, and never on top of a numbered buoy.
	if (pool) {
		things.push(...pool.things);
		// Others in the lanes beside yours, and now and then something that floated away.
		for (let n = 0, place = 0.55; place < goal - 0.5; n++, place += 1.15) {
			const x = (n % 2 ? -2 : 2) * pool.half;
			if (n % 4 === 2) things.push({ place, kind: 'boat', x, i: (n >> 2) % 2 ? 2 : 0, way: 1 });
			else things.push({ place, kind: 'other', x, i: n });
		}
	}
	for (let n = 0, place = 1.35; !pool && place < goal - 0.7; n++, place += 2) {
		const side = -inner(place);
		const away = (150 + hash(n, 5) * 40) * (1 + (room - 1) * 0.5);
		things.push({ place, kind: 'boat', x: side * away, i: n % boats.length, way: n % 2 ? 1 : -1 });
		const other = -side * (270 + hash(n, 9) * 120) * room;
		things.push({
			place: place + 0.75 + hash(n, 3) * 0.4,
			kind: 'boat',
			x: other,
			i: (n + 2) % boats.length,
			way: n % 2 ? -1 : 1
		});
	}
	// Another crew rows in its own lane, with its oars clear of your buoys.
	for (const thing of swims ? [] : things)
		if (thing.kind === 'boat' && thing.i === 2)
			thing.x = Math.sign(thing.x) * Math.max(Math.abs(thing.x), gate + 300 * body);
	// A fish that jumps while you come closer; halfway a week it is at its highest.
	if (jumper)
		for (let n = 0, place = 2.25; place < goal - 0.2; n++, place += 2) {
			const x = -inner(place) * (166 + hash(n, 2) * 14) * (1 + (room - 1) * 0.3);
			things.push({ place, kind: 'fish', x, way: n % 2 ? -1 : 1 });
		}
	things.sort((a, b) => b.place - a.place);
	/** What stands on the land behind the finish. */
	const ashore = [];
	if (own.land && !pool)
		for (let row = 8; row >= 0; row--)
			for (let i = -6 - row * 2; i <= 6 + row * 2; i++) {
				if ((row < 2 && Math.abs(i) < 2) || hash(i + 50, row + 60) > own.grows) continue;
				ashore.push({
					place: goal + 0.5 + 0.55 * row * (1 + row * 0.32),
					x: (i * 150 + (hash(i, row) - 0.5) * 90) * (1 + (room - 1) * 0.4),
					size: 0.9 + hash(row, i) * 0.45
				});
			}

	/* ---- each picture ---- */
	/** Puts [0, 0] at a place on the page, with a size. */
	const stand = (x, y, k, flip = 1) =>
		ctx.setTransform(dpr * k * flip, 0, 0, dpr * k, dpr * x, dpr * y);
	/** A drawing on the water with its mirror image under it. */
	const afloat = (draw, x, y, k, flip, alpha, mirror = 0.2) => {
		if (mirror && k > 0.18) {
			ctx.setTransform(dpr * k * flip, 0, 0, -dpr * k * 0.42, dpr * x, dpr * (y + 3 * k));
			ctx.globalAlpha = alpha * mirror;
			draw(ctx, k * dpr);
		}
		stand(x, y, k, flip);
		ctx.globalAlpha = alpha;
		draw(ctx, k * dpr);
	};
	/** How clear a thing is: it comes up softly out of the distance. */
	const clear = (d) => 1 - ease(11, 14, d);

	/** Long soft bands of light and dark: the swell, which lies still while you move over it. */
	const swell = (at) => {
		page();
		for (let n = Math.floor((at - 1.3) / 0.4); n * 0.4 < at + 8; n++) {
			const p = spot(n * 0.4, at);
			if (p.y > h + 40) continue;
			for (let i = 0; i < 2; i++) {
				const x = p.x + (hash(n, i) - 0.5) * 900 * room * p.s;
				ctx.globalAlpha = (0.05 + 0.07 * hash(n, i + 4)) * ease(0.2, 0.45, p.s);
				ctx.fillStyle = (n + i) % 2 ? light : look.dark;
				ctx.beginPath();
				ctx.ellipse(x, p.y, (190 + 150 * hash(n, i + 8)) * p.s, 15 * p.s * p.s + 1, 0, 0, TAU);
				ctx.fill();
			}
		}
	};
	/** The ripples: short arcs, each at its own place in the water. */
	const ripples = (at) => {
		page();
		ctx.lineCap = 'round';
		const first = Math.floor((at - 1.3) / 0.1);
		for (let n = first; n * 0.1 < at + 5; n++) {
			const p = spot(n * 0.1, at);
			const alpha = ease(0.33, 0.62, p.s);
			if (p.y > h + 12 || alpha <= 0) continue;
			const gap = 92;
			const reach = Math.ceil((w / 2 / p.s + size.reach) / gap) + 1;
			const [lit, dark] = [new Path2D(), new Path2D()];
			for (let i = -reach; i <= reach; i++) {
				const pick = hash(n, i);
				if (pick > (pool ? 0.16 : 0.42)) continue;
				const x = p.x + (i + hash(i, n) - 0.5) * gap * p.s;
				if (x < -50 || x > w + 50) continue;
				const long = (9 + pick * 52) * p.s;
				const path = pick < 0.27 ? lit : dark;
				path.moveTo(x - long, p.y);
				path.quadraticCurveTo(x - long * 0.4, p.y - 5 * p.s, x, p.y - 0.6 * p.s);
				path.quadraticCurveTo(x + long * 0.5, p.y - 3.6 * p.s, x + long * 0.9, p.y + 0.6 * p.s);
			}
			ctx.lineWidth = 1.9 * p.s * Math.sqrt(u);
			ctx.globalAlpha = alpha * (night ? 0.34 : 0.46);
			ctx.strokeStyle = light;
			ctx.stroke(lit);
			ctx.globalAlpha = alpha * 0.16;
			ctx.strokeStyle = look.dark;
			ctx.stroke(dark);
		}
	};
	/** The light of the sun or the moon on the water. */
	const glitter = (at) => {
		page();
		ctx.fillStyle = sun.color;
		for (let n = Math.floor(at / 0.16); n * 0.16 < at + 15; n++) {
			const p = spot(n * 0.16, at);
			const alpha = ease(0.1, 0.2, p.s) * (1 - ease(0.4, 0.8, p.s));
			if (alpha <= 0) continue;
			for (let i = 0; i < 2; i++) {
				const x = sun.x + (hash(n, i + 20) - 0.5) * (40 + 190 * p.s);
				ctx.globalAlpha = alpha * (0.35 + 0.5 * hash(i, n));
				ctx.beginPath();
				ctx.ellipse(x, p.y, (16 + 44 * hash(n, i + 30)) * p.s, 2.6 * p.s, 0, 0, TAU);
				ctx.fill();
			}
		}
	};
	/** The land of the goal, from its waterline to the horizon. */
	const shore = (at) => {
		if (!own.land || pool) return;
		page();
		const p = spot(goal + 0.1, at);
		if (p.y > h + 60) return;
		const edge = (x) =>
			p.y + (5 * Math.sin(x / (70 * p.s + 24) + 1) + 3 * Math.sin(x / (29 * p.s + 12))) * p.s;
		const line = new Path2D();
		for (let x = -12; x <= w + 12; x += 12) line.lineTo(x, edge(x));
		const land = new Path2D(line);
		land.lineTo(w + 12, horizon - 1);
		land.lineTo(-12, horizon - 1);
		land.closePath();
		ctx.globalAlpha = 1;
		const tone = ctx.createLinearGradient(0, horizon, 0, p.y);
		tone.addColorStop(0, own.land[2]);
		tone.addColorStop(0.42, own.land[2]);
		tone.addColorStop(0.56, own.land[1]);
		tone.addColorStop(1, own.land[0]);
		ctx.strokeStyle = light;
		ctx.globalAlpha = 0.45;
		ctx.lineWidth = 15 * p.s;
		ctx.stroke(line);
		ctx.globalAlpha = 1;
		ctx.fillStyle = tone;
		ctx.fill(land);
		ctx.strokeStyle = '#fff';
		ctx.globalAlpha = 0.9;
		ctx.lineWidth = 3.4 * p.s;
		ctx.stroke(line);
		// Low hills, one behind the other, each a little greener.
		for (const [i, far] of [7, 3.6, 1.9, 0.9].entries()) {
			const q = spot(goal + far, at);
			const hill = new Path2D();
			const top = (x) => q.y - (16 + 13 * Math.sin((x - q.x) / (150 * q.s + 18) + i * 2)) * q.s;
			for (let x = -12; x <= w + 12; x += 12) hill.lineTo(x, top(x));
			hill.lineTo(w + 12, q.y + 70 * q.s);
			hill.lineTo(-12, q.y + 70 * q.s);
			const color = blend(own.land[2], own.land[1], [0.12, 0.34, 0.6, 0.85][i]);
			const soft = ctx.createLinearGradient(0, q.y - 29 * q.s, 0, q.y + 70 * q.s);
			soft.addColorStop(0, color);
			soft.addColorStop(1, `${color}00`);
			ctx.fillStyle = soft;
			ctx.globalAlpha = 1;
			ctx.fill(hill);
		}
		for (const { place, x, size: k } of ashore) {
			const q = spot(place, at);
			const px = q.x + x * q.s;
			if (px < -120 || px > w + 120 || q.y > h + 20) continue;
			stand(px, q.y, k * q.s * u);
			ctx.globalAlpha = 1;
			wood(ctx, k * q.s * u * dpr);
		}
		for (const side of [-1, 1]) {
			const q = spot(goal + 0.22, at);
			stand(q.x + side * 205 * q.s * u, q.y, q.s * u);
			crowd(ctx, q.s * u * dpr);
		}
	};
	/** The wake: it follows the way you came and fades. */
	const wake = (at) => {
		page();
		const start = swims ? 24 : 24;
		const long = swims ? 1.15 : 0.72;
		/** A place on the wake: how far back (0 to 1), which side, and how far out. */
		const on = (t, side, out) => {
			const p = spot(at - t * long, at);
			return [p.x + side * (start + 44 * t ** 0.8 + out) * u, p.y + 5 * u];
		};
		for (const side of [-1, 1])
			for (const [shift, thick, strong] of [
				[0, 4.2, swims ? 0.4 : 0.62],
				[-13, 2.4, swims ? 0.16 : 0.36]
			]) {
				// One soft wedge: thick beside you, gone at its end.
				const path = new Path2D();
				for (let i = 0; i <= 14; i++)
					path.lineTo(...on(i / 14, side, shift + Math.sin(i * 1.1) * 1.3));
				for (let i = 14; i >= 0; i--)
					path.lineTo(...on(i / 14, side, shift + Math.sin(i * 1.1) * 1.3 + thick * (1 - i / 14)));
				const fade = ctx.createLinearGradient(0, me, 0, me + size.step * long);
				fade.addColorStop(0, 'rgba(255,255,255,0)');
				fade.addColorStop(0.22, `rgba(255,255,255,${strong})`);
				fade.addColorStop(1, 'rgba(255,255,255,0)');
				ctx.globalAlpha = 1;
				ctx.fillStyle = fade;
				ctx.fill(path);
			}
		if (!swims) {
			// Where the blades came out, two rings widen and fade.
			ctx.strokeStyle = '#fff';
			const behind = (62 * body) / size.step;
			for (let n = Math.floor(at * strokes + begin - 0.42), i = 0; i < 3; n--, i++) {
				const place = (n + 0.42 - begin) / strokes;
				const age = (at - place) / 2.4;
				const q = spot(place - behind, at);
				ctx.lineWidth = 1.8 * u * q.s;
				for (const side of [-1, 1])
					for (const ring of [1, 0.55]) {
						const r = 27 * body * q.s * ring * (1 + age * 1.3);
						ctx.globalAlpha = clamp(0.75 * (1 - age) ** 1.6 * ring, 0, 1);
						ctx.beginPath();
						ctx.ellipse(q.x + side * 226 * body * q.s, q.y, r, r * 0.45, 0, 0, TAU);
						ctx.stroke();
					}
			}
			return;
		}
		// The white water of the kick stays behind and dissolves.
		ctx.fillStyle = '#fff';
		for (let n = Math.floor((at - 0.72) / 0.018); n * 0.018 > at - 1.5; n--) {
			const back = at - n * 0.018;
			const p = spot(n * 0.018, at);
			ctx.globalAlpha = 0.62 * (1 - (back - 0.72) / 0.78) ** 1.5 * ease(0.72, 0.9, back);
			for (let i = 0; i < 2; i++) {
				ctx.beginPath();
				ctx.ellipse(
					p.x + (hash(n, i) - 0.5) * (34 + (back - 0.72) * 50) * u,
					p.y + 6 * u,
					(2.4 + hash(i, n) * 6.5) * u,
					(1 + hash(n, i + 5) * 1.9) * u,
					0,
					0,
					TAU
				);
				ctx.fill();
			}
		}
	};
	/** You, with the shoulders where the bike has its wheels. */
	const you = (at) => {
		const p = spot(at, at);
		ctx.globalAlpha = 1;
		stand(p.x, me, body);
		// You lean into the bend of the course.
		// The body lies along the way it came, so the feet are where the white water is. A boat
		// turns less: its oars have to stay level.
		const from = spot(at - 0.85, at);
		const turn = Math.atan2(p.x - from.x, from.y - me);
		ctx.rotate(swims ? clamp(turn, -0.3, 0.3) : clamp(turn * 0.6, -0.2, 0.2));
		people[figure][who](ctx, at * strokes + begin, body * dpr);
		page();
	};
	/** A fish on its arc out of the water and back. */
	const leap = ({ x, way }, p, alpha) => {
		const q = (1.95 - p.d) / 1.4;
		if (q < -0.06 || q > 1.06) return;
		const k = p.s * 1.05 * u;
		const foot = p.x + x * p.s;
		ctx.fillStyle = '#fff';
		page();
		// The rings where it came out and where it goes in.
		for (const [end, since] of [
			[-1, q],
			[1, 1 - q]
		]) {
			const grow = ease(0, 0.5, Math.max(0, since));
			ctx.globalAlpha = alpha * 0.8 * (1 - ease(0.25, 0.8, since));
			ctx.strokeStyle = '#fff';
			ctx.lineWidth = 1.8 * k;
			ctx.beginPath();
			ctx.ellipse(
				foot + end * way * 34 * k,
				p.y,
				(7 + 20 * grow) * k,
				(2.4 + 6 * grow) * k,
				0,
				0,
				TAU
			);
			ctx.stroke();
			const up = Math.sin(clamp(since / 0.3, 0, 1) * Math.PI);
			ctx.globalAlpha = alpha * up;
			for (let i = 0; i < 6; i++) {
				ctx.beginPath();
				ctx.arc(
					foot + (end * way * 34 + (i - 2.5) * 5.5) * k,
					p.y - up * (7 + ((i * 7) % 11)) * k,
					(1.1 + (i % 3) * 0.6) * k,
					0,
					TAU
				);
				ctx.fill();
			}
		}
		const t = clamp(q, 0, 1);
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, w, p.y + k);
		ctx.clip();
		stand(foot + (t * 2 - 1) * way * 34 * k, p.y + (10 - 62 * Math.sin(t * Math.PI)) * k, k, way);
		ctx.rotate((t - 0.5) * 2 * 1.05);
		ctx.globalAlpha = alpha;
		jumper(ctx, k * dpr);
		ctx.restore();
	};
	/** The side of your lane where the buoy of a week hangs on the rope. */
	const roped = (i) => (i % 2 ? -1 : 1);
	/** One thing on the water. */
	const float = (thing, at) => {
		const p = spot(thing.place, at);
		const alpha = clear(p.d);
		if (alpha <= 0 || p.y > h + 90) return;
		if (thing.kind === 'week') {
			// The week you are in has no buoy: you are there.
			const seen = alpha * ease(0.3, 0.6, Math.abs(p.d));
			if (seen <= 0) return;
			const { x, foot, high } = ROAD.stone({
				minutes: weeks[thing.i],
				most: Math.max(1, ...weeks),
				place: thing.place,
				at,
				spot,
				u,
				lane
			});
			const done = current === null ? false : thing.i < current;
			// In the pool the buoy of a week is part of the rope beside you.
			const px = pool ? p.x + roped(thing.i) * pool.half * p.s : x;
			afloat(buoys[done ? 1 : 0], px, foot, high / 36, 1, seen, 0.24);
			return;
		}
		if (thing.kind === 'fish') return leap(thing, p, alpha);
		if (thing.kind === 'flags') return pool.flags(p);
		if (thing.kind === 'stand') {
			const k = p.s * u * thing.k;
			const px = p.x + thing.x * p.s;
			if (px < -180 * k || px > w + 180 * k || p.y > h + 60) return;
			// A thing behind the end stands on the deck, a little above the water.
			stand(px, p.y - (thing.name === 'ladder' ? 0 : 12 * p.s * u), k);
			ctx.globalAlpha = alpha;
			thing.draw(ctx, k * dpr);
			return;
		}
		if (thing.kind === 'other') {
			const px = p.x + thing.x * p.s;
			if (px < -100 * p.s || px > w + 100 * p.s || p.y > h + 80 * p.s) return;
			stand(px, p.y, body * p.s);
			// The lanes run to one point, and so does the body in it.
			ctx.rotate(-0.5 * Math.atan(thing.x / size.rise));
			ctx.globalAlpha = alpha;
			people.swimmer[thing.i % 3 ? rival : who](
				ctx,
				at * strokes + thing.i * 0.37,
				body * p.s * dpr
			);
			return;
		}
		const sway = thing.kind === 'boat' ? Math.sin(at * 0.9 + thing.i) * 14 * thing.way : 0;
		const x = p.x + (thing.x + sway) * p.s;
		if (thing.kind === 'small') {
			const k = 0.5 * p.s * u;
			if (x > -20 && x < w + 20) afloat(small, x, p.y, k, 1, alpha, 0.2);
			return;
		}
		if (!swims && thing.i === 2) {
			// Another crew, in its own stroke.
			const k = p.s * body;
			if (x < -270 * k || x > w + 270 * k || p.y > h + 150 * k) return;
			stand(x, p.y, k);
			ctx.globalAlpha = alpha;
			people.rower[rival](ctx, at * strokes + 0.55, k * dpr);
			return;
		}
		const k = p.s * u * (swims ? 0.92 : 0.86);
		if (x < -150 * k || x > w + 150 * k) return;
		afloat(boats[thing.i], x, p.y, k, thing.way, alpha, 0.17);
	};

	/** Paints the whole picture for a place on the course. */
	const draw = (at) => {
		page();
		ctx.globalAlpha = 1;
		ctx.fillStyle = water;
		ctx.fillRect(0, horizon - 1, w, h - horizon + 1);
		ctx.drawImage(
			sky,
			0,
			0,
			sky.width,
			horizon * dpr,
			-OUT - Math.sin(at * 0.75) * 14,
			0,
			w + OUT * 2,
			horizon
		);
		if (pool) {
			pool.bottom(at);
			pool.light(at);
		} else swell(at);
		glitter(at);
		ripples(at);
		if (pool) {
			pool.ropes(at);
			pool.deck(at);
		}
		shore(at);
		let mine = false;
		/** The finish and you have their own turn between the other things. */
		const end = spot(goal, at);
		const k = u * (0.06 + 0.98 * end.s);
		if (!pool && end.y < h + 90) {
			stand(end.x, end.y + 2, k);
			ctx.globalAlpha = 1;
			finish(ctx, k * dpr);
			// The bridge runs on to both banks, off the page.
			if (arch)
				for (let i = 1; i <= Math.ceil(w / (236 * k)); i++)
					for (const side of [-1, 1]) {
						stand(end.x + side * i * 236 * k, end.y + 2, k);
						arch(ctx, k * dpr);
					}
		}
		for (const thing of things) {
			if (!mine && thing.place < at - 0.04) {
				wake(at);
				you(at);
				mine = true;
			}
			float(thing, at);
		}
		if (!mine) {
			wake(at);
			you(at);
		}
		page();
		ctx.globalAlpha = 1;
	};
	/** Where the words of a week stand in the pool: outside the rope, or in the lane when that is off the page. */
	const label = pool
		? (i, at) => {
				const p = spot(i === current ? now : i + 1, at);
				const { foot, high } = ROAD.stone({
					minutes: weeks[i],
					most: Math.max(1, ...weeks),
					place: i + 1,
					at,
					spot,
					u,
					lane
				});
				const x = p.x + roped(i) * pool.half * p.s;
				const across = Math.max(24, high);
				const left = roped(i) < 0 ? x > 110 : x > w - 110;
				return {
					x: left ? x + across / 2 - w : x - across / 2,
					y: foot - high * 0.42 - 24,
					size: across,
					left
				};
			}
		: null;
	return {
		draw,
		lane,
		label,
		spot,
		// Where the sign of this week stands: clear of the hands, or beside the stern.
		sign: swims ? { clear: 20, below: 0 } : { clear: 6, below: wide ? 84 : 64 },
		colors: { '--on-sky': night ? '#fff' : '#12344f' }
	};
}
