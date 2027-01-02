// SPDX-License-Identifier: Apache-2.0
// The road to a goal over land, for a cyclist or a runner. Hill after hill comes towards you, with
// fields, flowers, fences and trees that each lie at their own place on the ground. Everything stands
// where the app's own road (road.ts) puts it and is painted on one canvas in one go, without
// rounding, so nothing can lag behind or jump.
import { sprite, paintArt } from '../figures-3d/paint.js';
import { FIGURES } from '../figures-3d/figures.js';
import { D } from '../../../src/lib/ui/art/draw.js';
import { P } from '../../../src/lib/ui/art/places.js';
import { L } from '../../../src/lib/ui/art/lands.js';
import { GOALS } from '../../../src/lib/ui/art/goals.js';
import { ROAD } from '../../../src/lib/ui/art/road.js';

const { blend, stone } = ROAD;
const TAU = 2 * Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** From 0 to 1 between two values, with a soft start and end. */
const ease = (a, b, v) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
/** Weeks between two hills, as in road.ts. */
const HILL = 1.35;
/** How far a hill reaches past the page, in pixels. */
const OUT = 16;
/** Three colors: far away, halfway and close by, for a size `s`. */
const tone = ([far, half, near], s) =>
	s < 0.72 ? blend(far, half, (s - 0.24) / 0.48) : blend(half, near, (s - 0.72) / 0.4);

/** What grows in the fields of each goal: flowers, the color of a ripe field, and where the sun is. */
const GROWS = {
	fondo: { flowers: ['#ffd98f', '#ff9d6a', '#fff3df'], crop: '#f0a860' },
	century: { flowers: ['#ffffff', '#ffd34d', '#f0533f'], crop: '#e6dc7a' },
	holiday: { flowers: ['#fff3df', '#ffcf6a', '#ff8d76'], crop: '#f6c088' },
	mountain: { flowers: ['#ffffff', '#9fc4ff', '#ffe08a'], crop: '#5f92d6' },
	half: { flowers: ['#ffffff', '#ffd34d', '#ff8d76'], crop: '#8fd0b4' },
	marathon: { flowers: ['#ffffff', '#ffd98f', '#d9b8ff'], crop: '#b8a2f0' },
	trail: { flowers: ['#ffffff', '#ffd34d', '#c69cf0'], crop: '#c4d77e' },
	route: { flowers: ['#ffffff', '#f0533f', '#ffd34d'], crop: '#ded076' },
	fitness: { flowers: ['#ffe6c4', '#ffb13c', '#ffffff'], crop: '#f08a5c' }
};

/** The blades of a tuft of grass: how far aside and how high the point is, and where the next begins. */
const BLADES = [
	[-7.5, 6, -3],
	[-3.6, 10, -1],
	[0.6, 13, 1],
	[4.4, 9, 3],
	[7.8, 5, 4.6]
];

/** A milestone: rounded at the top, with a colored cap, a carved line and grass at its foot. */
const milestone = (cap, dark, grass) => {
	const body =
		'M-13 0V-20.500C-13 -31 -7 -35 0 -35C7 -35 13 -31 13 -20.500V0C6 1.800 -6 1.800 -13 0z';
	const top =
		'M-13 -19.500V-20.500C-13 -31 -7 -35 0 -35C7 -35 13 -31 13 -20.500V-19.500C6 -17.600 -6 -17.600 -13 -19.500z';
	const { fill, line } = D;
	return (
		'<ellipse cx="-4" cy="1.200" rx="21" ry="3.600" fill="#12081c" opacity=".26"/>' +
		fill(body, '#fffaf0') +
		fill(
			'M5.500 1C10 .800 12 .400 13 0V-20.500C13 -28 10 -32 6 -33.700C7.600 -30 8 -24 7.400 -14C7 -8 6.400 -3 5.500 1z',
			'#e6d5c0'
		) +
		fill(top, cap) +
		fill(
			'M6 -33.700C10 -32 13 -28 13 -20.500V-19.500C11.400 -19 9.600 -18.700 7.700 -18.400C8.100 -24 7.800 -30 6 -33.700z',
			dark
		) +
		line(
			'M-10.400 -22C-10.400 -28.400 -7.400 -31.600 -3.600 -32.600',
			'#fff',
			1.5,
			'opacity=".55"'
		) +
		line('M-10.600 -15.200C-4 -13.700 2 -13.700 6.400 -14.200', '#d3bfa8', 0.8) +
		fill(
			'M-16.500 2L-15.500 -4.500L-13.600 .500L-12 -6L-10.600 1L-8.600 -2.600L-7.600 2.400zM7 2.300L8.400 -3L10 .800L12 -5.400L13.400 .400L15.600 -3.600L16.400 2z',
			grass
		)
	);
};

/**
 * Makes the scene. `size`, `spot`, `goal`, `weeks`, `current` and `now` are what ROAD.land takes;
 * `people` holds the frames of the cyclist and the runner. `draw(at)` paints everything for a
 * person at that place.
 */
export function landRoad(
	canvas,
	{ goalId, size, spot, goal, weeks, current, now, wide, who, sport, people }
) {
	const look = GOALS[goalId];
	const grows = GROWS[goalId];
	const { w, h, top, me, mid, step } = size;
	const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
	canvas.width = Math.round(w * dpr);
	canvas.height = Math.round(h * dpr);
	const ctx = canvas.getContext('2d', { alpha: false });
	/** How large things are drawn: the land is wider on a computer. */
	const u = wide ? 1.3 : 1;
	/** Pixels per centimetre of the one on the road. */
	const body = 0.62 * u;
	/** How wide the road is, next to the one in road.js; two can pass each other on it. */
	const lane = look.trail ? 1.7 : 2.15;
	const half = 10.5 * u * lane;
	const person = people[sport === 'run' ? 'runner' : 'cyclist'];
	const { strokes } = FIGURES[sport === 'run' ? 'runner' : 'cyclist'];
	const other = who === 'man' ? 'woman' : 'man';
	const most = Math.max(1, ...weeks);

	/* ---- what stands on the hills ---- */
	const make = (art, box, k = 1.25, color) => sprite(art, box, k * u * dpr, color);
	/** The colors of the woods from far to near; between two of them the drawings fade over. */
	const LEVELS = [0.24, 0.42, 0.6, 0.78, 0.96, 1.14];
	/** A few groups of trees in every color. They are used again and again, turned around as well. */
	const woods = P.range(5, (v) => {
		const roll = D.dice(60 + v);
		const count = 2 + (v % 4);
		const list = P.range(count, (k) => [
			(k - (count - 1) / 2) * 29 + (roll() - 0.5) * 16,
			(roll() - 0.5) * 18,
			56 + roll() * 40
		]).sort((a, b) => a[1] - b[1]);
		const art = look.trees(list, v);
		return LEVELS.map((s) => make(art, [-100, -112, 200, 130], 1.2, tone(look.wood, s)));
	});
	/** Draws a group of trees in the color of its distance. */
	const wood = (v, k, s) => {
		const at = clamp((s - LEVELS[0]) / 0.18, 0, LEVELS.length - 1);
		const low = Math.floor(at);
		const alpha = ctx.globalAlpha;
		woods[v][low](ctx, k * dpr);
		if (at - low > 0.02) {
			ctx.globalAlpha = alpha * (at - low);
			woods[v][low + 1](ctx, k * dpr);
			ctx.globalAlpha = alpha;
		}
	};
	const extras = look.extras.map((e) => make(e.art(), [-120, -130, 260, 165], 1.25 * e.size));
	const ends = look.end.map((e) => ({
		...e,
		draw: make(e.art(), [-130, -130, 260, 165], 1.2 * (e.size ?? 1), tone(look.wood, 0.5))
	}));
	const finish = make(look.finish(), [-150, -170, 300, 200], 1.25);
	const shirts = ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8', '#ffffff'];
	const crowd = [3, 9].map((seed) =>
		make(
			L.people(-46, 46, seed, shirts, 1.9, () => 0),
			[-60, -44, 120, 50],
			1.1
		)
	);
	const grassy = tone(look.wood, 0.7);
	const stones = [
		make(milestone('#f0533f', '#c93a2c', grassy), [-26, -40, 52, 48], 1.7),
		make(milestone('#3d8f6b', '#2c6f52', grassy), [-26, -40, 52, 48], 1.7)
	];
	const spread = Math.max(1, w / 430);
	/** The hills from the goal to the start, each with everything that lies or stands on it. */
	const hills = [{ place: goal, seed: 0.4, j: 0 }];
	for (let j = Math.floor((goal - 0.9) / HILL); j >= 0; j--)
		hills.push({ place: j * HILL + 0.35, seed: j, j });
	hills.forEach((hill, i) => {
		const roll = D.dice(40 + hill.j);
		/** The stones of the weeks stand on the inside of a bend; houses and fences outside. */
		const inside = Math.sin(hill.place * 0.75) > 0 ? -1 : 1;
		hill.outside = -inside;
		const list = [];
		if (!i) {
			for (const e of ends)
				list.push({
					aside: e.aside * u,
					deep: e.deep,
					grow: e.grows ?? 1,
					k: (e.size ?? 1) * u,
					draw: e.draw
				});
			for (const side of [-1, 1])
				for (const [deep, n] of [
					[0.13, 0],
					[0.3, 1],
					[0.48, 0]
				])
					list.push({
						aside: side * (half + 44 * u),
						deep,
						grow: 0,
						k: 0.82 * u,
						draw: crowd[(n + (side > 0)) % 2],
						flat: true
					});
		} else {
			const e = look.extras[hill.j % look.extras.length];
			const side = e.outside ? -inside : inside;
			const aside = side * (e.aside + half) * u;
			list.push({
				aside,
				deep: e.deep,
				grow: 1,
				k: e.size * u,
				draw: extras[hill.j % extras.length],
				wide: 46
			});
			for (const way of [-1, 1])
				for (const [near, far, few] of [
					[96, 150, 0.72],
					[190, 275, 0.85],
					[330, 470, 0.9],
					[560, 800, 0.9]
				]) {
					if (roll() > few * (look.full ?? 1)) continue;
					const x = way * (near + roll() * (far - near)) * spread;
					// A house or a flock keeps its own meadow.
					if (Math.abs(x - aside) < (e.wide + 20) * u) continue;
					list.push({
						aside: x,
						deep: 0.08 + roll() * 0.72,
						grow: 0,
						k: u * (0.92 + 0.3 * roll()),
						v: Math.floor(roll() * 5),
						flip: roll() > 0.5 ? 1 : -1,
						wide: 62
					});
				}
		}
		hill.things = list.sort((a, b) => a.deep - b.deep);
		// Two fields with rows; they start well away from the road.
		hill.fields = P.range(3, (n) => {
			const way = n === 1 ? inside : -inside;
			const from = (half / u + 40 + roll() * 70 + (n === 2 ? 210 : 0)) * u * (n === 2 ? spread : 1);
			const long = (110 + roll() * 120) * u * spread;
			const deep = 0.16 + roll() * 0.3;
			return {
				a: way * from,
				b: way * (from + long),
				deep,
				end: deep + 0.2 + roll() * 0.2,
				slant: (roll() - 0.3) * 0.12,
				ripe: roll() > 0.45,
				rows: 5 + Math.floor(roll() * 4)
			};
		});
		const room = Math.min(620, w * 0.75);
		/** A place beside the road, never on it. */
		const beside = () => {
			const x = (roll() * 2 - 1) * room;
			return Math.sign(x || 1) * (half * 1.5 + 8 * u + Math.abs(x));
		};
		const many = Math.round(room / 10);
		hill.tufts = P.range(many, () => [beside(), 0.03 + roll() * 0.95, 0.7 + roll() * 0.7]);
		hill.flowers = P.range(Math.round(many * 0.55), () => {
			const [x, d] = [beside(), 0.05 + roll() * 0.9];
			// Flowers stand together.
			return P.range(4, () => [
				Math.sign(x) * Math.max(half * 1.6, Math.abs(x + (roll() - 0.5) * 46)),
				d + (roll() - 0.5) * 0.06,
				0.8 + roll() * 0.6,
				Math.floor(roll() * 3)
			]);
		}).flat();
	});
	/** Others on the road, a little slower than you: you pass them halfway between two weeks. */
	const others = [];
	for (let meet = now + 1.5; meet < goal - 0.6; meet += 4) others.push(meet);
	for (let meet = now - 2.5; meet > 1; meet -= 4) others.push(meet);

	/* ---- the sky, made once ---- */
	const WIDER = 40;
	const layer = (high, art) => {
		const c = document.createElement('canvas');
		c.width = Math.ceil((w + WIDER * 2) * dpr);
		c.height = Math.ceil(high * dpr);
		const x = c.getContext('2d');
		x.scale(dpr, dpr);
		x.translate(WIDER, 0);
		paintArt(x, art);
		return c;
	};
	const sky = layer(h, look.sky(w, h));
	/** More land between the horizon and the last hill, seen near the finish: low ridges with trees. */
	const between = () => {
		const roll = D.dice(31);
		const needles = ['fondo', 'mountain', 'trail'].includes(goalId);
		return P.range(5, (i) => {
			const y = L.waves(40 + i, [
				[(7 + i) * u, (74 + i * 12) * u],
				[3 * u, 27 * u]
			]);
			const base = top + (146 + i * 38 + i * i * 7) * u;
			const land = blend(look.ground[0], look.rim, 0.3 - i * 0.075);
			const [dark, light] = [0.3, 0.14].map((v) => blend(land, tone(look.wood, 0.3), v + i * 0.09));
			const places = P.range(Math.round(w / ((15 + i * 3) * u)), () => {
				// Trees stand together in small woods with open land between them.
				const x = (roll() * 1.2 - 0.1) * w;
				return [x, base + y(x) + (4 + roll() * 12) * u, (13 + i * 5 + roll() * 9) * u];
			})
				.filter(([x]) => Math.sin(x / (43 * u) + i * 2.1) > -0.35)
				.sort((p, q) => p[1] - q[1]);
			return (
				D.fill(
					L.under((x) => base + y(x), -60, w + 60, h),
					land
				) + (needles ? P.pines(places, dark, light) : P.trees(places, dark, light, dark))
			);
		}).join('');
	};
	// The coast has the sea there.
	const far = layer(
		h,
		look.far({ w, h, y: top, u, wide }) + (goalId === 'holiday' ? '' : between())
	);
	/** The light of the sun that lies over the far land. */
	const glow = ctx.createRadialGradient(w * 0.76, top, 0, w * 0.76, top, Math.max(w * 0.8, 320));
	glow.addColorStop(0, `${look.rim}30`);
	glow.addColorStop(0.3, `${look.rim}30`);
	glow.addColorStop(0.6, `${look.rim}14`);
	glow.addColorStop(1, `${look.rim}00`);

	/* ---- moving ---- */
	const page = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	const stand = (x, y, k, flip = 1) =>
		ctx.setTransform(dpr * k * flip, 0, 0, dpr * k, dpr * x, dpr * y);
	/** The top of a hill as a line over the page, highest where the road crosses it, as in road.js. */
	const topOf = ({ seed }, i, p) => {
		const [y0, amp, long] = i
			? [p.y, 6 + 14 * p.s, 80 + 150 * p.s]
			: [p.y + 3, 8 + 7 * p.s, 90 + 140 * p.s];
		const drop = size.rise * 0.42 * Math.max(0.12, 1 - p.s * 1.15);
		return (x) => {
			const t = (x - mid) / long;
			const side = 1 - Math.exp(-(((x - p.x) / (w * 0.27)) ** 2));
			return (
				y0 + drop * side - amp * side * (Math.sin(t + seed * 2.1) + 0.45 * Math.sin(t * 2.3 + seed))
			);
		};
	};
	/** A strip of the road between two places; `wide` is a share of the road, `off` moves it aside. */
	const strip = (places, at, share, color, off = 0, down = 0) => {
		const sides = [[], []];
		const p = places.map((place) => spot(place, at));
		p.forEach((q, i) => {
			const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]];
			const [dx, dy] = [b.x - a.x, (b.y - a.y) / 0.34];
			const long = Math.hypot(dx, dy) || 1;
			const [ox, oy] = [(-dy / long) * half * q.s, (dx / long) * half * q.s * 0.34];
			const y = q.y + down * q.s;
			sides[0].push([q.x + ox * (off + share), y + oy * (off + share)]);
			sides[1].push([q.x + ox * (off - share), y + oy * (off - share)]);
		});
		ctx.beginPath();
		[...sides[0], ...sides[1].reverse()].forEach(([x, y]) => ctx.lineTo(x, y));
		ctx.closePath();
		ctx.fillStyle = color;
		ctx.fill();
	};
	/** The road over one hill: the part you did is light, the part to go lies in the color of the land. */
	const pave = (from, to, at, s, done) => {
		if (to - from < 0.01) return;
		const long = Math.abs(spot(from, at).y - spot(to, at).y);
		const count = Math.round(clamp(long / 7, 3, 24));
		const places = P.range(count + 1, (i) => from + ((to - from) * i) / count);
		const colors = done ? look.old : look.road;
		const surface = done ? look.old.top : tone(look.road.top, s);
		ctx.globalAlpha = 0.22;
		strip(places, at, 1.28, look.dark, 0.1, 2.6);
		ctx.globalAlpha = 1;
		strip(places, at, 1.24, blend(tone(look.ground, s), look.rim, 0.32));
		strip(places, at, look.trail ? 1.08 : 1.12, colors.edge);
		strip(places, at, look.trail ? 0.94 : 1, surface);
		if (s < 0.3) return;
		// Where the wheels go the road is a little darker.
		ctx.globalAlpha = 0.07 * ease(0.3, 0.55, s);
		for (const side of [-1, 1]) strip(places, at, 0.17, look.dark, side * 0.5);
		ctx.globalAlpha = 1;
		if (look.trail) {
			ctx.globalAlpha = 0.5;
			strip(places, at, 0.13, blend(tone(look.ground, s), look.rim, 0.25));
			ctx.globalAlpha = 1;
			return;
		}
		// The dashes lie still on the road, so they come towards you with it.
		for (let p = Math.ceil(from / 0.16) * 0.16; p + 0.07 < to; p += 0.16)
			strip([p, p + 0.035, p + 0.07], at, 0.045, colors.line);
	};
	/** Where you ride on the road: on the right, and on the left while you pass somebody. */
	const side = (at) =>
		others.reduce((v, meet) => v - 1.02 * (1 - ease(0.14, 0.4, Math.abs(at - meet))), 0.5);
	const turn = (at) => (Math.cos(at * 0.75) * 4.5 * Math.PI) / 180;
	/** Somebody else on the road. */
	const passer = (meet, n, at, y, p) => {
		const place = meet + 0.1 * (at - meet);
		const q = spot(place, at);
		if (q.y > h + 190 * body * q.s) return;
		const x = q.x + half * q.s * 0.52;
		stand(x, q.y + (y(x) - p.y), body * q.s);
		ctx.globalAlpha = ease(goal - 0.3, goal - 0.7, place);
		ctx.rotate(turn(place) * 0.6);
		person[n % 2 ? who : other](ctx, at * strokes * 0.94 + n * 0.37, body * q.s * dpr);
	};
	const hillAt = (i, at, lines) => {
		const hill = hills[i];
		const { p, y, line } = lines[i];
		const ground = tone(look.ground, p.s);
		const floor = lines[i + 1]?.low ?? h + OUT;
		const high = Math.min(...line.map((q) => q[1]));
		if (high > h) return;
		/** A place on this hill: so far beside the road, so deep down its slope. */
		const on = (aside, deep) => {
			const q = spot(hill.place - deep * HILL, at);
			const x = q.x + aside * q.s;
			return [x, q.y + y(x) - p.y, q.s];
		};
		page();
		/** Everything below a line over the hill. */
		const under = (down, color) => {
			ctx.beginPath();
			ctx.moveTo(-OUT, floor);
			for (const [x, v] of line) ctx.lineTo(x, v + down(x));
			ctx.lineTo(w + OUT + 22, floor);
			ctx.closePath();
			ctx.fillStyle = color;
			ctx.fill();
		};
		const light = ctx.createLinearGradient(0, high, 0, high + 90 + 190 * p.s);
		light.addColorStop(0, blend(ground, look.rim, 0.26));
		light.addColorStop(0.4, ground);
		light.addColorStop(1, blend(ground, look.dark, 0.16));
		ctx.globalAlpha = 1;
		under(() => 0, light);
		// Soft folds in the land.
		const long = 60 + 110 * p.s;
		for (const [n, deep] of [
			[0, 26],
			[1, 74]
		]) {
			ctx.globalAlpha = 0.075;
			under(
				(x) => (deep + 16 * Math.sin(x / long + hill.seed * 1.7 + n * 2)) * (0.35 + p.s),
				look.dark
			);
		}
		// The light on the edge of the hill.
		ctx.globalAlpha = 0.55;
		ctx.strokeStyle = look.rim;
		ctx.lineWidth = (1.2 + 1.5 * p.s) * u;
		ctx.beginPath();
		for (const [x, v] of line) ctx.lineTo(x, v);
		ctx.stroke();
		// The fields, with rows that run up the slope.
		if (i && p.s > 0.26)
			for (const f of hill.fields) {
				const [nearby] = on((f.a + f.b) / 2, f.deep);
				if (nearby < -260 * u || nearby > w + 260 * u) continue;
				const share = (k) => f.a + (f.b - f.a) * k;
				const edge = (deep) => P.range(6, (n) => on(share(n / 5), deep + f.slant * (n / 5)));
				const corners = [...edge(f.deep), ...edge(f.end).reverse()];
				ctx.globalAlpha = 0.85 * ease(0.26, 0.4, p.s);
				ctx.fillStyle = f.ripe ? blend(ground, grows.crop, 0.34) : blend(ground, look.dark, 0.16);
				ctx.beginPath();
				for (const [x, v] of corners) ctx.lineTo(x, v);
				ctx.closePath();
				ctx.fill();
				ctx.globalAlpha = (f.ripe ? 0.4 : 0.3) * ease(0.3, 0.5, p.s);
				ctx.strokeStyle = f.ripe ? blend(ground, look.dark, 0.3) : blend(ground, look.rim, 0.4);
				ctx.lineWidth = 2.2 * p.s * u;
				ctx.beginPath();
				for (let n = 1; n < f.rows * 2; n++) {
					const k = n / (f.rows * 2);
					const d = f.slant * k;
					ctx.moveTo(...on(share(k), f.deep + d + 0.012));
					ctx.lineTo(...on(share(k), (f.deep + f.end) / 2 + d));
					ctx.lineTo(...on(share(k), f.end + d - 0.012));
				}
				ctx.stroke();
			}
		const next = hills[i + 1]?.place;
		const lowest = at - (h - me) / step - 0.7;
		const from = Math.max(lowest, next ?? lowest);
		const cut = clamp(now, from, Math.max(from, hill.place));
		pave(cut, hill.place, at, p.s, false);
		pave(from, cut, at, p.s, true);
		if (!i && p.s > 0.3)
			// Black and white blocks where the race ends.
			for (let n = 0; n < 16; n++) {
				const row = n >> 3;
				ctx.globalAlpha = ease(0.3, 0.45, p.s);
				strip(
					[goal - 0.05 - row * 0.022, goal - 0.072 - row * 0.022],
					at,
					0.125,
					(n + row) % 2 ? '#fff' : '#1b2430',
					-0.875 + (n % 8) * 0.25
				);
			}
		// Grass and flowers, close enough to see.
		const close = ease(0.44, 0.66, p.s);
		if (close > 0) {
			ctx.globalAlpha = close;
			ctx.fillStyle = blend(ground, look.rim, 0.2);
			ctx.beginPath();
			for (const [aside, deep, k0] of hill.tufts) {
				const [x, v, s] = on(aside, deep);
				if (x < -10 || x > w + 10 || v > floor + 10) continue;
				const k = s * k0 * u;
				// Five pointed blades on one foot.
				ctx.moveTo(x - 5 * k, v);
				for (const [dx, up, foot] of BLADES) {
					ctx.lineTo(x + dx * k, v - up * k);
					ctx.lineTo(x + foot * k, v - 1.5 * k);
				}
				ctx.lineTo(x + 5 * k, v);
			}
			ctx.fill();
			ctx.globalAlpha = 0.9 * close;
			grows.flowers.forEach((color, c) => {
				ctx.fillStyle = blend(color, ground, 0.12);
				ctx.beginPath();
				for (const [aside, deep, k0, n] of hill.flowers) {
					if (n !== c) continue;
					const [x, v, s] = on(aside, deep);
					if (x < -5 || x > w + 5 || v > floor + 5) continue;
					const r = 1.9 * s * k0 * u;
					ctx.moveTo(x + r, v - 3 * r);
					ctx.arc(x, v - 3 * r, r, 0, TAU);
				}
				ctx.fill();
			});
		}
		// Posts beside the road, with a red light in them.
		if (!look.trail && p.s > 0.3) {
			const alpha = ease(0.3, 0.45, p.s);
			const way = hill.outside * (half * 1.24 + 11 * u);
			for (let deep = 0.06; deep < 0.98; deep += 0.2) {
				const [x, v, s] = on(way, deep);
				const k = s * u;
				ctx.globalAlpha = 0.2 * alpha;
				ctx.fillStyle = look.dark;
				ctx.beginPath();
				ctx.ellipse(x - 4 * k, v + 0.6 * k, 7 * k, 1.8 * k, 0, 0, TAU);
				ctx.fill();
				ctx.globalAlpha = alpha;
				ctx.fillStyle = blend(ground, '#fffaf2', 0.9);
				ctx.beginPath();
				ctx.roundRect(x - 2.1 * k, v - 17 * k, 4.2 * k, 17.6 * k, [2 * k, 2 * k, 0, 0]);
				ctx.fill();
				ctx.fillStyle = '#f0533f';
				ctx.fillRect(x - 2.1 * k, v - 13 * k, 4.2 * k, 3.4 * k);
			}
		}
		// What stands here, each with its shadow on the grass.
		const spots = hill.things.map((thing) => {
			const [x, v, s] = on(thing.aside, thing.deep);
			return [x, v, s, thing.k * (thing.grow ? s : (12 + 64 * s) / 76)];
		});
		ctx.globalAlpha = 0.2;
		ctx.fillStyle = look.dark;
		ctx.beginPath();
		hill.things.forEach((thing, n) => {
			const [x, v, , k] = spots[n];
			if (!thing.wide || x < -120 * u || x > w + 120 * u) return;
			const cx = x - 14 * k;
			ctx.moveTo(cx + thing.wide * k, v + 3 * k);
			ctx.ellipse(cx, v + 3 * k, thing.wide * k, 7.5 * k, 0, 0, TAU);
		});
		ctx.fill();
		hill.things.forEach((thing, n) => {
			const [x, v, s, k] = spots[n];
			if (x < -130 * u || x > w + 130 * u || v > h + 130 * k) return;
			ctx.globalAlpha = thing.flat ? ease(0.24, 0.34, s) : 1;
			stand(x, v, k, thing.flip ?? 1);
			if (thing.draw) thing.draw(ctx, k * dpr);
			else wood(thing.v, k, p.s);
		});
		if (!i) {
			const k = u * (0.16 + 1.12 * p.s);
			ctx.globalAlpha = 1;
			stand(p.x, p.y + 2, k);
			finish(ctx, k * dpr);
		}
		others.forEach((meet, n) => {
			const place = meet + 0.1 * (at - meet);
			if (place <= hill.place && place > (next ?? -9) && Math.abs(place - at) > 0.02)
				passer(meet, n, at, y, p);
		});
		page();
		ctx.globalAlpha = 1;
	};
	/** The stones of the weeks; the week under you has none, because you are there. */
	const weekStones = (at, ahead) => {
		for (let i = weeks.length - 1; i >= 0; i--) {
			const place = i === current ? now : i + 1;
			const p = spot(place, at);
			if (p.d > 0 !== ahead) continue;
			const seen = clamp((Math.abs(p.d) - 0.3) / 0.3, 0, 1);
			if (!seen || p.y > h + 80) continue;
			const { x, foot, high } = stone({ minutes: weeks[i], most, place, at, spot, u, lane });
			const k = high / 36;
			stand(x, foot, k);
			ctx.globalAlpha = seen;
			stones[i < current ? 1 : 0](ctx, k * dpr);
		}
	};
	/** Paints the whole picture for a place on the road. */
	const draw = (at) => {
		page();
		ctx.globalAlpha = 1;
		ctx.fillStyle = look.ground[2];
		ctx.fillRect(0, 0, w, h);
		ctx.drawImage(sky, -WIDER, 0, sky.width / dpr, sky.height / dpr);
		const lift = (1 - (at - 1) / (goal - 1)) * 54;
		ctx.drawImage(far, -WIDER - Math.sin(at * 0.75) * 16, lift, far.width / dpr, far.height / dpr);
		const lines = hills.map((hill, i) => {
			const p = spot(hill.place, at);
			const y = topOf(hill, i, p);
			const line = [];
			for (let x = -OUT; x < w + OUT + 22; x += 22) line.push([x, y(x)]);
			return { p, y, line, low: Math.min(h + OUT, Math.max(...line.map((q) => q[1])) + 4) };
		});
		hills.forEach((_, i) => {
			if (i === 0 || lines[i].p.y < h + 60) hillAt(i, at, lines);
		});
		page();
		ctx.globalAlpha = 1;
		ctx.fillStyle = glow;
		ctx.fillRect(0, 0, w, h);
		weekStones(at, true);
		const p = spot(at, at);
		stand(p.x + side(at) * half, me, body);
		ctx.globalAlpha = 1;
		ctx.rotate(turn(at));
		person[who](ctx, at * strokes, body * dpr);
		weekStones(at, false);
		page();
	};
	return {
		draw,
		lane,
		spot,
		sign: { clear: 12, below: 0 },
		colors: { '--on-sky': look.ink ?? '#1a2b2a', '--sign': blend(look.ground[2], look.dark, 0.4) }
	};
}
