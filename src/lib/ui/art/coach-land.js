// SPDX-License-Identifier: Apache-2.0
// The road to a goal over land, for a cyclist or a runner. Hill after hill comes towards you, with
// fields, flowers, fences and trees that each lie at their own place on the ground. Everything stands
// where the app's own road (road.ts) puts it and is painted on one canvas in one go, without
// rounding, so nothing can lag behind or jump.
import { MOVING } from './moving.js';
import { D } from './draw.js';
import { P } from './places.js';
import { L } from './lands.js';
import { WATERS } from './waters.js';
import { GOALS } from './goals.js';
import { ROAD } from './road.js';

const { blend, stone } = ROAD;
const TAU = 2 * Math.PI;
/** Keeps a number between two limits. */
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
 * Makes the scene on the canvas `ctx`, which is `size` large with `dpr` pixels to one of the page.
 * `press` collects the drawings that are painted in advance; `draw(at)` works once they are there, and
 * then paints everything for a person at that place. `figure` is the one on the road and `you` paints
 * their stroke.
 */
const scene = (
	ctx,
	press,
	{ goalId, size, dpr, spot: onRoad, goal, weeks, current, now, started, wide, figure, you }
) => {
	/** From 0 to 1: how far the land behind the finish has come up. */
	const risen = (at) => ease(goal - 2.6, goal - 0.3, at);
	/**
	 * Where a place is on the screen. What lies behind the finish stays hidden below the last hill and
	 * comes up when you get to the top, as it does on a real climb.
	 */
	const spot = (place, at) => {
		const p = onRoad(place, at);
		if (place <= goal) return p;
		const crest = onRoad(goal, at);
		// The sides of the last hill lie lower than its top; the land behind starts below those too.
		const side = size.rise * 0.42 * Math.max(0.12, 1 - crest.s * 1.15);
		const low = crest.y + Math.min(1, place - goal) * (70 * p.s + side);
		return { ...p, y: low + (p.y - low) * risen(at) };
	};
	const look = GOALS[goalId];
	const grows = GROWS[goalId];
	const coast = goalId === 'holiday';
	const { w, h, top, me, mid, step } = size;
	/** How large things are drawn: the land is wider on a computer. */
	const u = wide ? 1.3 : 1;
	/** Pixels per centimetre of the one on the road. */
	const body = 0.62 * u;
	/** How wide the road is, next to the one in road.js. */
	const lane = look.trail ? 1.7 : 2.15;
	const half = 10.5 * u * lane;
	const { strokes } = MOVING.FIGURES[figure];
	const most = Math.max(1, ...weeks);
	/** Whether a week is over; after the last day of the plan they all are. */
	const behind = (i) => (current === null ? started && i + 1 < now : i < current);

	/* ---- what stands on the hills ---- */
	const make = (art, box, k = 1.25, color) => press.add(art, box, k * u * dpr, color);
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
		// The picture is as wide as its trees: empty edges cost as much to copy as leaves.
		const side = Math.ceil(((count - 1) / 2) * 29 + 36);
		return LEVELS.map((s) => make(art, [-side, -108, side * 2, 122], 1.2, tone(look.wood, s)));
	});
	/** Draws a group of trees in the color of its distance. */
	const wood = (v, k, s) => {
		const at = clamp((s - LEVELS[0]) / 0.18, 0, LEVELS.length - 1);
		// Far away a tree is a few pixels high, and nobody sees its color change.
		const low = s < 0.42 ? Math.round(at) : Math.floor(at);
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
	/** On the coast the arch is red, because a blue one is lost against the sea. */
	const colors = { '#1f8fa8': '#e8483f', '#15697d': '#b0221a', '#e8483f': '#1f6fa8' };
	const arch = coast
		? look.finish().replace(/#(1f8fa8|15697d|e8483f)/g, (c) => colors[c])
		: look.finish();
	const finish = make(arch, [-150, -170, 300, 200], 1.25);
	const shirts = ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8', '#ffffff'];
	const crowd = [3, 9].map((seed) =>
		make(
			L.people(-46, 46, seed, shirts, 1.9, () => 0),
			[-60, -44, 120, 50],
			1.1
		)
	);
	/** What stands on the beach: [aside, how far from the water, drawing, size]. */
	const seaside = coast
		? (() => {
				const shade = [
					['#e8483f', '#fff6ea'],
					['#fbb13c', '#fff6ea'],
					['#1f8fa8', '#fff6ea']
				].map(([a, b]) => make(WATERS.parasol(a, b), [-24, -40, 60, 46], 0.9));
				const roll = D.dice(12);
				const list = P.range(22, (i) => [
					(i - 10.5) * 33 + roll() * 16,
					9 + roll() * 14,
					i % 4 === 3 ? crowd[i % 2] : shade[i % 3],
					i % 4 === 3 ? 0.5 : 0.62 + roll() * 0.12
				]);
				return list.sort((a, b) => a[1] - b[1]);
			})()
		: [];
	const grassy = tone(look.wood, 0.7);
	const stones = [
		make(milestone('#f0533f', '#c93a2c', grassy), [-26, -40, 52, 48], 1.7),
		make(milestone('#3d8f6b', '#2c6f52', grassy), [-26, -40, 52, 48], 1.7)
	];
	const spread = Math.max(1, w / 430);
	/**
	 * The hills from far to near, each with everything that lies or stands on it. Two lie behind the
	 * finish, so the land and the road go on there; on the coast the last one is the beach.
	 */
	const places = [
		{ place: goal + (coast ? 1.9 : 2.3), seed: 3.1, j: 93, behind: true, beach: coast },
		{ place: goal + 1.05, seed: 1.7, j: 94, behind: true },
		{ place: goal, seed: 0.4, j: 0, last: true }
	];
	for (let j = Math.floor((goal - 0.9) / HILL); j >= 0; j--)
		places.push({ place: j * HILL + 0.35, seed: j, j });
	const hills = places.map((hill) => {
		const roll = D.dice(40 + hill.j);
		/** The stones of the weeks stand on the inside of a bend; houses and fences outside. */
		const inside = Math.sin(hill.place * 0.75) > 0 ? -1 : 1;
		const list = [];
		if (hill.last) {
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
		const things = list.sort((a, b) => a.deep - b.deep);
		// Two fields with rows; they start well away from the road.
		const fields = P.range(3, (n) => {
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
		const tufts = P.range(many, () => [beside(), 0.03 + roll() * 0.95, 0.7 + roll() * 0.7]);
		const flowers = P.range(Math.round(many * 0.55), () => {
			const [x, d] = [beside(), 0.05 + roll() * 0.9];
			// Flowers stand together.
			return P.range(4, () => [
				Math.sign(x) * Math.max(half * 1.6, Math.abs(x + (roll() - 0.5) * 46)),
				d + (roll() - 0.5) * 0.06,
				0.8 + roll() * 0.6,
				Math.floor(roll() * 3)
			]);
		}).flat();
		return { ...hill, outside: -inside, things, fields, tufts, flowers };
	});

	/* ---- the sky, made once ---- */
	const WIDER = 40;
	/** A drawing as large as the page, painted once; only its place changes after that. */
	const layer = (art, solid) => press.sheet(art, [-WIDER, 0, w + WIDER * 2, h], dpr, solid);
	const sky = layer(
		D.fill(`M${-WIDER} 0H${w + WIDER}V${h}H${-WIDER}z`, look.ground[2]) + look.sky(w, h),
		true
	);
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
	/** The sea between the horizon and the beach: light, small waves, boats and a headland. */
	const sea = () => {
		const roll = D.dice(17);
		const y0 = top + 62 * u;
		const deep = size.rise * 0.62;
		/** Short strokes that grow towards you. */
		const strokes = (count, x, width, color, alpha) =>
			D.line(
				P.range(count, () => {
					const t = roll();
					const long = (5 + 26 * t) * u;
					return `M${D.n(x + (roll() - 0.5) * width * (0.5 + t) - long / 2)} ${D.n(y0 + (8 + t * deep) * 1)}h${D.n(long)}`;
				}).join(''),
				color,
				D.n(1.7 * u),
				`opacity="${alpha}"`
			);
		const head = y0 + deep * 0.34;
		return (
			D.fill(`M-60 ${D.n(y0 + deep * 0.3)}H${w + 60}V${h}H-60z`, '#2b9db0', 'opacity=".35"') +
			D.fill(`M-60 ${D.n(y0 + deep * 0.55)}H${w + 60}V${h}H-60z`, '#3fb0ba', 'opacity=".35"') +
			strokes(Math.round(w / 9), w * 0.5, w * 1.3, '#bfeaea', 0.4) +
			strokes(46, w * 0.72, 90 * u, '#ffe9a6', 0.75) +
			P.group(w * 0.3, y0 + deep * 0.2, 0.95 * u, WATERS.sail('#7a2c3e', '#fffaf2', '#fbb13c')) +
			P.group(w * 0.9, y0 + deep * 0.12, 0.7 * u, WATERS.sail('#fff6ea', '#fffaf2', '#e8483f')) +
			P.group(w * 0.53, y0 + deep * 0.34, 1.25 * u, WATERS.sail('#e8483f', '#fffaf2', '#ffd9a0')) +
			/* The headland on the left, with a lighthouse. */
			D.fill(
				`M-60 ${D.n(head - 26 * u)}C${D.n(w * 0.04)} ${D.n(head - 30 * u)} ${D.n(w * 0.1)} ${D.n(head - 14 * u)} ${D.n(w * 0.2)} ${D.n(head)}H-60z`,
				blend(look.ground[0], look.rim, 0.1)
			) +
			D.fill(
				`M-60 ${D.n(head - 8 * u)}C${D.n(w * 0.06)} ${D.n(head - 12 * u)} ${D.n(w * 0.12)} ${D.n(head - 5 * u)} ${D.n(w * 0.2)} ${D.n(head)}H-60z`,
				blend(look.ground[0], look.ground[1], 0.5)
			) +
			P.group(w * 0.09, head - 12 * u, 0.8 * u, WATERS.lighthouse(look.ground[1]))
		);
	};
	const far = layer(look.far({ w, h, y: top, u, wide }) + (coast ? sea() : between()));
	/** The light of the sun that lies over the land, fading out around it. */
	const reach = Math.max(w * 0.8, 320);
	const low = Math.min(h, top + reach);
	const sunlight = D.id('light');
	const glow = press.sheet(
		`<defs><radialGradient id="${sunlight}">${[
			[0, 0.19],
			[0.3, 0.19],
			[0.6, 0.08],
			[1, 0]
		]
			.map(([o, a]) => `<stop offset="${o}" stop-color="${look.rim}" stop-opacity="${a}"/>`)
			.join('')}</radialGradient></defs>` +
			`<circle cx="${D.n(w * 0.76)}" cy="${D.n(top)}" r="${D.n(reach)}" fill="url(#${sunlight})"/>`,
		[0, 0, w, low],
		// As fine as the canvas: a small picture that is stretched takes longer to copy.
		dpr
	);

	/* ---- moving ---- */
	const page = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	/** Puts the canvas where a thing stands, in the units of its drawing. */
	const stand = (x, y, k, flip = 1) =>
		ctx.setTransform(dpr * k * flip, 0, 0, dpr * k, dpr * x, dpr * y);
	/** The top of a hill as a line over the page, highest where the road crosses it, as in road.js. */
	const topOf = ({ seed, last }, p) => {
		const [y0, amp, long] = last
			? [p.y + 3, 8 + 7 * p.s, 90 + 140 * p.s]
			: [p.y, 6 + 14 * p.s, 80 + 150 * p.s];
		const drop = size.rise * 0.42 * Math.max(0.12, 1 - p.s * 1.15);
		return (x) => {
			const t = (x - mid) / long;
			const side = 1 - Math.exp(-(((x - p.x) / (w * 0.27)) ** 2));
			return (
				y0 + drop * side - amp * side * (Math.sin(t + seed * 2.1) + 0.45 * Math.sin(t * 2.3 + seed))
			);
		};
	};
	/** Adds a strip of the road between two places to the path; `share` is its width, `off` moves it aside. */
	const along = (places, at, share, off = 0, down = 0) => {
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
		[...sides[0], ...sides[1].reverse()].forEach(([x, y], i) =>
			i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
		);
		ctx.closePath();
	};
	/** Paints one strip of the road. */
	const strip = (places, at, share, color, off = 0, down = 0) => {
		ctx.beginPath();
		along(places, at, share, off, down);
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
		ctx.beginPath();
		for (const side of [-1, 1]) along(places, at, 0.17, side * 0.5);
		ctx.fillStyle = look.dark;
		ctx.fill();
		ctx.globalAlpha = 1;
		if (look.trail) {
			ctx.globalAlpha = 0.5;
			strip(places, at, 0.13, blend(tone(look.ground, s), look.rim, 0.25));
			ctx.globalAlpha = 1;
			return;
		}
		// The dashes lie still on the road, so they come towards you with it.
		ctx.beginPath();
		for (let p = Math.ceil(from / 0.16) * 0.16; p + 0.07 < to; p += 0.16)
			along([p, p + 0.035, p + 0.07], at, 0.045);
		ctx.fillStyle = colors.line;
		ctx.fill();
	};
	/** You ride on the right of the road, this share of its half from the middle. */
	const SIDE = 0.5;
	/** How far a bike leans into the bend at this place, in radians. */
	const turn = (at) => (Math.cos(at * 0.75) * 4.5 * Math.PI) / 180;
	/** The beach behind the finish on the coast: shallow water, two lines of foam, sand and parasols. */
	const beachAt = (i, at, lines) => {
		// It starts below the lowest edge of the last hill, so it comes up from behind it.
		const hidden = lines[hills.findIndex((hill) => hill.last)].low + 40 * u;
		const real = onRoad(hills[i].place, at);
		const p = { ...real, y: hidden + (real.y - hidden) * risen(at) };
		const floor = Math.max(p.y, lines[i + 1].low);
		/** The edge of the water, in a wide bay. */
		const edge = (x) =>
			p.y + 20 * u * ((x - w * 0.56) / w) ** 2 + 2.4 * u * Math.sin(x / (46 * u) + 1) - 2 * u;
		/** Fills the beach from so far below the edge of the water down to the last hill. */
		const band = (down, color, alpha = 1) => {
			ctx.globalAlpha = alpha;
			ctx.beginPath();
			ctx.moveTo(-OUT, floor);
			for (let x = -OUT; x < w + OUT + 12; x += 12) ctx.lineTo(x, edge(x) + down(x));
			ctx.lineTo(w + OUT + 12, floor);
			ctx.closePath();
			ctx.fillStyle = color;
			ctx.fill();
		};
		page();
		band((x) => (-22 + 3 * Math.sin(x / (30 * u))) * u, '#58b9c2', 0.55);
		band((x) => (-12 + 2 * Math.sin(x / (22 * u) + 2)) * u, '#8ed6d2', 0.75);
		band((x) => (-5.4 + 1.4 * Math.sin(x / (17 * u))) * u, '#ffffff', 0.9);
		band((x) => (-3 + 1.4 * Math.sin(x / (17 * u) + 0.5)) * u, '#8ed6d2', 0.9);
		band((x) => (-1.4 + Math.sin(x / (13 * u) + 1)) * u, '#ffffff', 0.9);
		const sand = ctx.createLinearGradient(0, p.y, 0, p.y + 90 * u);
		sand.addColorStop(0, '#f0c08c');
		sand.addColorStop(0.16, '#ffe2b0');
		sand.addColorStop(1, '#f3bd8d');
		band(() => 0, sand);
		ctx.globalAlpha = 1;
		for (const [aside, deep, art, k] of seaside) {
			const x = p.x + aside * u * spread * 0.8;
			if (x < -60 * u || x > w + 60 * u) continue;
			stand(x, edge(x) + deep * u, k * u);
			art(ctx, k * u * dpr);
		}
		page();
	};
	/** Paints one hill with everything on it, for the place where you are. */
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
		if (!hill.last && p.s > 0.26)
			for (const f of hill.fields) {
				const [nearby] = on((f.a + f.b) / 2, f.deep);
				if (nearby < -260 * u || nearby > w + 260 * u) continue;
				/** A place across the field, from 0 at one side to 1 at the other. */
				const share = (k) => f.a + (f.b - f.a) * k;
				/** The line of the field at one depth. */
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
		const cut = clamp(started ? now : from, from, Math.max(from, hill.place));
		pave(cut, hill.place, at, p.s, false);
		pave(from, cut, at, p.s, true);
		if (hill.last && p.s > 0.3)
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
			const posts = [0.06, 0.26, 0.46, 0.66, 0.86]
				.map((deep) => on(way, deep))
				.filter(([x, v]) => x > -20 && x < w + 20 && v < floor + 30);
			/** Paints one part of every post in one go. */
			const each = (color, strong, part) => {
				ctx.globalAlpha = strong * alpha;
				ctx.fillStyle = color;
				ctx.beginPath();
				for (const [x, v, s] of posts) part(x, v, s * u);
				ctx.fill();
			};
			each(look.dark, 0.2, (x, v, k) => {
				ctx.moveTo(x + 3 * k, v + 0.6 * k);
				ctx.ellipse(x - 4 * k, v + 0.6 * k, 7 * k, 1.8 * k, 0, 0, TAU);
			});
			each(blend(ground, '#fffaf2', 0.9), 1, (x, v, k) =>
				ctx.roundRect(x - 2.1 * k, v - 17 * k, 4.2 * k, 17.6 * k, [2 * k, 2 * k, 0, 0])
			);
			each('#f0533f', 1, (x, v, k) => ctx.rect(x - 2.1 * k, v - 13 * k, 4.2 * k, 3.4 * k));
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
			if (!thing.wide || x < -120 * u || x > w + 120 * u || v - 12 * k > floor) return;
			const cx = x - 14 * k;
			ctx.moveTo(cx + thing.wide * k, v + 3 * k);
			ctx.ellipse(cx, v + 3 * k, thing.wide * k, 7.5 * k, 0, 0, TAU);
		});
		ctx.fill();
		hill.things.forEach((thing, n) => {
			const [x, v, s, k] = spots[n];
			// Not beside the page, and not hidden behind the next hill.
			if (x < -130 * u || x > w + 130 * u || v - 132 * k > floor) return;
			ctx.globalAlpha = thing.flat ? ease(0.24, 0.34, s) : 1;
			stand(x, v, k, thing.flip ?? 1);
			if (thing.draw) thing.draw(ctx, k * dpr);
			else wood(thing.v, k, p.s);
		});
		if (hill.last) {
			const k = u * (0.16 + 1.12 * p.s);
			ctx.globalAlpha = 1;
			stand(p.x, p.y + 2, k);
			finish(ctx, k * dpr);
		}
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
			stones[behind(i) ? 1 : 0](ctx, k * dpr);
		}
	};
	/** Paints the whole picture for a place on the road. */
	const draw = (at) => {
		page();
		ctx.globalAlpha = 1;
		const lines = hills.map((hill) => {
			const p = spot(hill.place, at);
			const y = topOf(hill, p);
			const line = [];
			for (let x = -OUT; x < w + OUT + 22; x += 22) line.push([x, y(x)]);
			return { p, y, line, low: Math.min(h + OUT, Math.max(...line.map((q) => q[1])) + 4) };
		});
		// The sky and the far land, as far down as the first hill that stands in front of them.
		const first = lines[hills.findIndex((hill) => !(hill.behind && at < goal - 2.6))];
		const lift = (1 - (at - 1) / (goal - 1)) * 54;
		sky(ctx, 0, 0, 0, first.low);
		far(ctx, -Math.sin(at * 0.75) * 16, lift, 0, first.low - lift);
		hills.forEach((hill, i) => {
			if (hill.behind && at < goal - 2.6) return;
			if (hill.beach) beachAt(i, at, lines);
			else if (hill.last || lines[i].p.y < h + 60) hillAt(i, at, lines);
		});
		page();
		ctx.globalAlpha = 1;
		glow(ctx);
		weekStones(at, true);
		const p = spot(at, at);
		stand(p.x + SIDE * half, me, body);
		ctx.globalAlpha = 1;
		ctx.rotate(turn(at));
		you(ctx, at * strokes, body * dpr);
		weekStones(at, false);
		page();
	};
	return {
		draw,
		lane,
		spot,
		label: null,
		sign: { clear: 12, below: 0 }
	};
};

/** The road to a goal over land. */
export const LANDROAD = { scene };
