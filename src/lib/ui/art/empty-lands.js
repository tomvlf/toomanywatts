// SPDX-License-Identifier: Apache-2.0
// The landscapes of pages that have nothing to show yet, and of the page that does not exist: a road
// lights up in the night, you meet yourself, the road ends at a lake, and a crossing without names on
// its signpost. Only a worker uses this.
import { KIT } from './scene-kit.js';
import { EMPTYROOM } from './empty-room.js';
import { GROUND } from './scene-places.js';
import { L } from './lands.js';
import { P } from './places.js';
import { SHEETS } from './scene-sheets.js';
import { SHORES } from './scene-waters.js';
import { SIDES } from './sides.js';
import { THINGS } from './goal-things.js';

const { birds, cloud, clamp, dice, dot, fade, field, flowers, glass, glow, grass, hedge, hill } =
	KIT;
const { house, inside, lerp, mist, mountain, oak, pine, poly, poplar, posts, range, road } = KIT;
const { shadow, sky, streaks, sun, village, waves, wood } = KIT;
const { beds, front } = GROUND;
const { art } = SHEETS;

/** A block with round corners. */
const block = (g, x, y, w, h, r, color) => {
	g.ctx.fillStyle = color;
	g.ctx.beginPath();
	g.ctx.roundRect(x, y, w, h, r);
	g.ctx.fill();
};
/** A row of mountains; each is [share of the width, height, number]. */
const chain = (
	g,
	{ base, tones, snow, line = 0.34, fog, mist: haze = 0.6, steep = 0.86 },
	list
) => {
	for (const [u, high, seed] of list)
		mountain(g, {
			x: g.w * u,
			top: base - high,
			base: base + 26,
			left: high * 1.5,
			right: high * 1.6,
			seed,
			tones,
			snow,
			line,
			fog,
			mist: haze,
			steep
		});
};
/** A copy of a picture of you with other light on it: `paint` colors only what is you. */
const inLight = (picture, paint) => {
	const canvas = new OffscreenCanvas(picture.width, picture.height);
	const ctx = canvas.getContext('2d');
	ctx.drawImage(picture, 0, 0);
	ctx.globalCompositeOperation = 'source-atop';
	paint(ctx, canvas.width, canvas.height);
	return canvas;
};

/* ---- the heatmap: the road behind you glows, the road ahead is still dark ---- */
/** The tree tones of the night. */
const NIGHT = ['#0e0620', '#1a0d33', '#2c1a4d', '#4a3170'];
/** The town far away, with light in its windows and over its roofs. */
const town = (g, x, y, wide) => {
	glow(g, x, y, wide * 0.72, [
		[0, glass('#ff9a5a', 0.62)],
		[0.5, glass('#f0657a', 0.22)],
		[1, glass('#f0657a', 0)]
	]);
	const roll = dice(17);
	range(3, (row) =>
		range(20 - row * 3, (i) => {
			const w = (wide / 20) * (0.7 + roll() * 0.6);
			const at = x + ((i + 0.5) / (20 - row * 3) - 0.5) * wide * (1 - row * 0.1);
			const high = (9 + roll() ** 2 * 30) * (1 - Math.abs(at - x) / wide) * (1.1 - row * 0.2);
			const foot = y + 4 + row * 3;
			g.ctx.fillStyle = fade(
				g,
				foot - high,
				foot,
				[
					['#452864', '#8a4470'],
					['#37205a', '#6a3767'],
					['#2b184b', '#4d2a5c']
				][row]
			);
			g.ctx.fillRect(at - w / 2, foot - high, w, high + 4);
			range(Math.round((w * high) / 20), () => {
				if (roll() > 0.62) return;
				g.ctx.fillStyle = roll() > 0.3 ? '#ffd88a' : '#ffab6a';
				g.ctx.fillRect(
					at + (roll() - 0.5) * w * 0.74,
					foot - high * (0.1 + roll() * 0.8),
					1.2,
					1.4
				);
			});
		})
	);
};
/** The night with the first road that lights up. */
const night = (g, v, [you]) => {
	const { ctx, w, h } = g;
	const hz = h - (v.wide ? 262 : 306);
	const s = v.wide ? 0.88 : 1;
	sky(g, w, hz + 40, ['#120a2c', '#1f1245', '#3b1f63', '#7a3a72']);
	// A band of very small stars, and the larger ones.
	const roll = dice(8);
	range(Math.round(w * 0.9), () => {
		const u = roll();
		const off = (roll() + roll() + roll() - 1.5) * 90;
		const y = lerp(hz * 0.95, -40, u) + off;
		if (y > hz - 50) return;
		ctx.fillStyle = glass('#d9c8ff', 0.1 + roll() * 0.4);
		dot(ctx, u * w, y, 0.3 + roll() * 0.5);
	});
	THINGS.stars(g, w, [6, hz - 40], Math.round(w / 4.5), 9);
	// The moon stays clear of the words.
	const moon = v.wide
		? [w * 0.84, Math.min(hz * 0.34, 66)]
		: [w * 0.79, Math.min(v.low + 52, hz - 96)];
	glow(g, moon[0], moon[1], 92, [
		[0, glass('#fff1c9', 0.42)],
		[0.3, glass('#fff1c9', 0.13)],
		[1, glass('#fff1c9', 0)]
	]);
	ctx.fillStyle = '#fff3d2';
	dot(ctx, moon[0], moon[1], 18);
	ctx.fillStyle = glass('#dcbf8c', 0.7);
	for (const [x, y, r] of [
		[-6, -4, 4.4],
		[5, 4, 3.2],
		[-2, 9, 2.2],
		[7, -7, 1.8]
	])
		dot(ctx, moon[0] + x, moon[1] + y, r, r * 0.9);
	chain(
		g,
		{
			base: hz,
			tones: ['#2a1650', '#3a2066', '#57327f', '#7d4f9c'],
			snow: ['#6b57a8', '#c9b8ee'],
			fog: '#6b3470',
			line: 0.3,
			mist: 0.7
		},
		[
			[0.34, 62, 11],
			[0.62, 50, 21],
			[0.1, 104, 5],
			[1.0, 92, 3]
		]
	);
	town(g, w * 0.72, hz + 8, Math.min(w * 0.44, 260));
	mist(g, hz + 8, 26, '#a04f7c', 0.45);
	const [far, mid, near] = [4, 13, 22].map((seed, i) =>
		waves(seed, [
			[9 - i, 70 + i * 12],
			[4, 26 + i * 5]
		])
	);
	hill(g, {
		y: (x) => hz + 12 + far(x),
		colors: ['#4a2a70', '#341c58'],
		foot: h,
		edge: '#8a5396',
		deep: 50,
		seed: 3
	});
	hill(g, {
		y: (x) => hz + 54 * s + mid(x),
		colors: ['#3d2366', '#2a174c'],
		foot: h,
		edge: '#6f4a92',
		deep: 70,
		seed: 5
	});
	hill(g, {
		y: (x) => hz + 130 * s + near(x),
		colors: ['#321c58', '#201040'],
		foot: h,
		edge: '#57387f',
		deep: 90,
		seed: 7
	});
	/** A road on the map, from far left to the town. */
	const way = L.way(
		[
			[-0.12, 26, 34],
			[0.24, 50, 28],
			[0.56, 88, 22],
			[0.84, 128, 15],
			[0.94, 166, 10],
			[0.74, 198, 7],
			[0.42, 214, 5],
			[0.27, 238, 3.4],
			[0.42, 260, 2.2],
			[0.62, 274, 1.4]
		].map(([u, up, wide]) => [w * u, h - up * s * 1.02, wide * s * 0.84]),
		150
	);
	const here = v.wide ? 42 : 38;
	const [at, next] = [way[here], way[here + 3]];
	const lit = way.slice(0, here + 5);
	const dark = way.slice(here + 3);
	/** Whether a thing of size `r` stands clear of the road. */
	const free = (x, y, r) =>
		way.every((p) => Math.abs(p.x - x) > r + p.w * 1.3 || Math.abs(p.y - y) > r * 0.4 + 8);
	// Roads that you have not ridden yet.
	for (const list of [
		[
			[-0.02, hz + 62 * s],
			[0.2, hz + 48 * s],
			[0.34, hz + 66 * s],
			[0.42, hz + 90 * s]
		],
		[
			[1.02, hz + 70 * s],
			[0.86, hz + 58 * s],
			[0.74, hz + 76 * s],
			[0.74, hz + 104 * s]
		],
		[
			[0.3, h + 10],
			[0.52, h - 30],
			[0.8, h - 44],
			[1.04, h - 76]
		]
	]) {
		const line = new Path2D(
			L.ribbon(
				L.way(
					list.map(([u, y]) => [w * u, y, 1.3 + (1.9 * (y - hz)) / (h - hz)]),
					40
				),
				1,
				0.6
			)
		);
		ctx.fillStyle = glass('#8a6ac0', 0.5);
		ctx.fill(line);
	}
	// Woods, and two houses where somebody is still awake.
	range(Math.round(w / 5.5), () => [roll() * w, hz + (24 + roll() * 224) * s])
		.map(([x, y]) => [x, y, (11 + roll() * 9) * (0.7 + (1.3 * (y - hz)) / (h - hz))])
		.filter(([x, y, t]) => y < h - 14 && free(x, y, t * 0.34 + 4))
		.sort((a, b) => a[1] - b[1])
		.forEach(([x, y, t], i) => pine(g, x, y, t, NIGHT, i));
	for (const [u, down, size] of [
		[0.13, 78, 16],
		[0.21, 84, 14]
	]) {
		glow(g, w * u, hz + down * s - 5, 34, [
			[0, glass('#ffc46a', 0.4)],
			[1, glass('#ffc46a', 0)]
		]);
		house(g, w * u, hz + down * s, size, {
			wall: '#6a4a8c',
			side: '#432a66',
			roof: '#2b174c',
			dark: '#1d0e38',
			pane: '#ffdc82'
		});
	}
	// The road ahead, still dark.
	ctx.fillStyle = '#170a30';
	ctx.fill(new Path2D(L.ribbon(dark, 1.16, 0.55)));
	ctx.fillStyle = '#5a3d86';
	ctx.fill(new Path2D(L.ribbon(dark, 1, 0.55)));
	ctx.fillStyle = '#9a7ccb';
	ctx.fill(new Path2D(L.dashes(dark, 5)));
	// The road behind you gives light to the land beside it.
	ctx.save();
	ctx.globalCompositeOperation = 'screen';
	lit.forEach((p, i) => {
		if (i % 4) return;
		ctx.save();
		ctx.translate(p.x, p.y);
		ctx.scale(1, 0.5);
		glow(g, 0, 0, p.w * 6.4, [
			[0, glass('#ff8a3c', 0.3)],
			[0.4, glass('#f0563c', 0.12)],
			[1, glass('#f0563c', 0)]
		]);
		ctx.restore();
	});
	ctx.restore();
	/** The lit road, `wide` times as wide; it ends in a point under your front wheel. */
	const band = (wide, ends) =>
		new Path2D(
			L.ribbon(
				lit.map((p, i) => ({ ...p, w: p.w * Math.min(1, (lit.length - 0.4 - i) / ends) })),
				wide,
				0.55
			)
		);
	for (const [wide, ends, color, a] of [
		[1.5, 9, '#ff7a35', 0.3],
		[1.24, 6, '#ff8c3a', 0.5],
		[1.08, 4, '#ff9f42', 1],
		[0.9, 4, '#ffc95f', 1],
		[0.62, 4, '#ffe9a0', 1],
		[0.3, 4, '#fffbe6', 1]
	]) {
		ctx.fillStyle = glass(color, a);
		ctx.fill(band(wide, ends));
	}
	// Sparks that rise from it.
	range(46, () => {
		const p = lit[Math.floor(roll() * (lit.length - 6))];
		const up = roll() ** 2 * 46;
		ctx.fillStyle = glass(roll() > 0.5 ? '#ffe9a0' : '#ffae57', 0.9 - up / 70);
		dot(ctx, p.x + (roll() - 0.5) * 30, p.y - up, 0.5 + roll() * 1.1);
	});
	const k = 0.84 * (v.wide ? 0.95 : 1);
	const slope = (at.y - next.y) / (next.x - at.x);
	if (you) {
		ctx.save();
		ctx.translate(at.x, at.y + 1);
		ctx.rotate(-Math.atan(slope));
		ctx.scale(k, k);
		// The lamp on the handlebar, or on the cap of a runner, throws its light on the road ahead.
		const runs = v.sport === 'run';
		const [lx, ly] = runs ? [20, -166] : [52, -96];
		const beam = ctx.createLinearGradient(lx, 0, lx + 180, 0);
		beam.addColorStop(0, glass('#fff6d0', 0.72));
		beam.addColorStop(0.5, glass('#fff6d0', 0.2));
		beam.addColorStop(1, glass('#fff6d0', 0));
		ctx.fillStyle = beam;
		ctx.beginPath();
		ctx.moveTo(lx, ly);
		ctx.lineTo(lx + 184, ly - 36 + (runs ? 40 : 0));
		ctx.lineTo(lx + 184, 8);
		ctx.closePath();
		ctx.fill();
		const dim = inLight(you, (c, W, H) => {
			c.fillStyle = glass('#1c0c46', 0.34);
			c.fillRect(0, 0, W, H);
			const warm = c.createLinearGradient(0, H, 0, H * 0.3);
			warm.addColorStop(0, glass('#ff9a3c', 0.55));
			warm.addColorStop(0.5, glass('#ff8a4a', 0.14));
			warm.addColorStop(1, glass('#ff8a4a', 0));
			c.fillStyle = warm;
			c.fillRect(0, 0, W, H);
		});
		SIDES.draw(ctx, runs ? 'run' : 'steady', dim);
		glow(g, lx, ly + 1, runs ? 9 : 13, [
			[0, '#ffffff'],
			[0.3, glass('#fff3c0', 0.9)],
			[1, glass('#fff3c0', 0)]
		]);
		if (!runs)
			glow(g, -40, -84, 15, [
				[0, '#ffb0a0'],
				[0.25, glass('#ff3b30', 0.9)],
				[1, glass('#ff3b30', 0)]
			]);
		ctx.restore();
	}
	grass(g, {
		y: () => h + 2,
		low: 8,
		high: 24,
		colors: ['#0e0620', '#1a0d33', '#2c1a4d'],
		count: w * 0.8,
		seed: 3,
		wide: 1.5
	});
};

/* ---- the Time machine: you in the dusk, and you in a month in the sun ---- */
/** The road with a small post for every day of the month. */
const meeting = (g, v, [me, later]) => {
	const { ctx, w, h } = g;
	const k = v.wide ? 0.9 : Math.min(0.86, w / 430);
	const base = h - (v.wide ? 62 : 74);
	const hz = base - (v.wide ? 92 : 132);
	const view = { ...v, k, base, cx: w / 2, slope: 0, roll: 0, hz, y: () => base };
	sky(g, w, hz + 30, ['#ffae62', '#ffc77d', '#ffdda0', '#fff0c8']);
	const [sx, sy] = [w * 0.8, hz - (v.wide ? 52 : 74)];
	sun(g, sx, sy, 30, '#fffdf0', '#fff0b8');
	streaks(g, w, 24, hz - 60, '#fff3d6', 4, 9);
	if (!v.wide) {
		cloud(g, w * 0.2, hz - 150, 62, '#fff3da', '#f6c48e', 3);
		cloud(g, w * 0.62, hz - 190, 50, '#fff3da', '#f6c48e', 8);
	}
	birds(
		g,
		[
			[w * 0.3, hz - 128],
			[w * 0.3 + 17, hz - 135],
			[w * 0.3 + 25, hz - 122]
		],
		'#a8583c',
		0.9
	);
	chain(
		g,
		{
			base: hz,
			tones: ['#a85a68', '#c8736a', '#eba077', '#ffc890'],
			snow: ['#e6b0a0', '#fff6e6'],
			fog: '#ffd49a',
			mist: 0.66
		},
		[
			[0.36, 78, 12],
			[0.72, 66, 5],
			[0.16, 112, 3],
			[1.0, 96, 9],
			[0.54, 128, 8]
		]
	);
	mist(g, hz + 4, 26, '#ffe3b0', 0.6);
	const [far, mid] = [
		waves(5, [
			[8, 64],
			[3, 25]
		]),
		waves(16, [
			[6, 84],
			[2, 30]
		])
	];
	/** The hills far away, in the last sun. */
	const y1 = (x) => hz + 18 + far(x);
	hill(g, {
		y: y1,
		colors: ['#f7b566', '#dd8a4e', '#b9644a'],
		foot: h,
		edge: '#ffe09a',
		deep: 60,
		seed: 4
	});
	field(g, {
		y: y1,
		u0: w * 0.56,
		u1: w * 0.78,
		t0: 0.1,
		t1: 0.7,
		deep: 54,
		colors: ['#ffdf88', '#eeb04e'],
		rows: 9,
		line: 0.9
	});
	field(g, {
		y: y1,
		u0: w * 0.84,
		u1: w * 1.02,
		t0: 0.12,
		t1: 0.8,
		deep: 54,
		colors: ['#cfd06a', '#a9b04e'],
		rows: 8,
		line: 0.9
	});
	const gold = ['#8a4a26', '#b9692c', '#e39a3c', '#ffc963'];
	wood(g, {
		y: (x) => y1(x) + 4,
		a: w * 0.5,
		b: w * 1.04,
		gap: 24,
		low: 16,
		high: 26,
		tones: gold,
		kind: oak,
		seed: 5,
		deep: 12
	});
	house(g, w * 0.7, y1(w * 0.7) + 15, 21, { roof: '#d85d43', dark: '#a8432f' });
	poplar(g, w * 0.7 + 24, y1(w * 0.7) + 17, 42, ['#3f5f3f', '#5d7d44', '#8b9f4c', '#c3c562']);
	poplar(
		g,
		w * 0.7 + 33,
		y1(w * 0.7) + 18,
		34,
		['#3f5f3f', '#5d7d44', '#8b9f4c', '#c3c562'],
		undefined,
		3
	);
	wood(g, {
		y: (x) => y1(x) + 5,
		a: -10,
		b: w * 0.46,
		gap: 13,
		low: 20,
		high: 40,
		tones: ['#4c2238', '#743348', '#a8544c', '#dc8a58'],
		seed: 8,
		deep: 26
	});
	/** The field beside the road. */
	const y2 = (x) => lerp(hz, base - 13 * k, 0.62) + mid(x);
	hill(g, {
		y: y2,
		colors: ['#f2a85c', '#cf7a48', '#a65642'],
		foot: h,
		edge: '#ffdc92',
		deep: 60,
		seed: 9
	});
	range(3, (i) => {
		const x = w * (0.4 + i * 0.075);
		const y = y2(x) + 16 + (i % 2) * 7;
		shadow(g, x, y, 9);
		art(g, x, y, 0.72, P.bale('#ffe09a', '#f2b257', '#b9692f'));
	});
	grass(g, {
		y: () => base - 15 * k,
		low: 4,
		high: 11,
		colors: ['#b9653c', '#e39a50', '#ffcf7a'],
		count: w * 1.1,
		seed: 6,
		wide: 1
	});
	road(g, { ...view, tones: ['#7c5260', '#a87a78', '#d9a994'], line: '#fff6e6' });
	// A small post for every day of the month.
	range(30, (i) => {
		const x = 9 + (i * (w - 18)) / 29;
		const foot = base - 14.5 * k;
		const high = 17 * k;
		ctx.fillStyle = '#fffaf0';
		ctx.fillRect(x - 1.6, foot - high, 3.2, high);
		ctx.fillStyle = '#d6b9a4';
		ctx.fillRect(x - 1.6, foot - high, 1.5, high);
		ctx.fillStyle = '#e8402f';
		ctx.fillRect(x - 1.6, foot - high * 0.94, 3.2, high * 0.24);
	});
	front(g, view, {
		ground: ['#c56a42', '#8a4038', '#5d2a36'],
		blades: ['#a8503a', '#6b2f38', '#eb9a54', '#ffcb7a']
	});
	flowers(g, beds(view, 12, 4, 10, 18), {
		petals: ['#e8402f', '#ff7a4a'],
		stem: '#8a4a34',
		size: 2.7
	});
	// Today is still in the dusk; it rises from the ground without an edge against the sky.
	const shade = new OffscreenCanvas(Math.ceil(w), Math.ceil(h));
	const s = shade.getContext('2d');
	const dusk = s.createLinearGradient(0, 0, w * 0.66, 0);
	dusk.addColorStop(0, glass('#3a1a52', 0.62));
	dusk.addColorStop(0.5, glass('#4a1f54', 0.34));
	dusk.addColorStop(1, glass('#4a1f54', 0));
	s.fillStyle = dusk;
	s.fillRect(0, 0, w, h);
	s.globalCompositeOperation = 'destination-in';
	const rise = s.createLinearGradient(0, hz - 70, 0, hz + 70);
	rise.addColorStop(0, glass('#000000', 0));
	rise.addColorStop(1, '#000000');
	s.fillStyle = rise;
	s.fillRect(0, 0, w, h);
	ctx.drawImage(shade, 0, 0);
	grass(g, {
		y: () => h + 3,
		low: 7,
		high: 20,
		colors: ['#3f1f38', '#6b2f38', '#a8503a', '#d9804a'],
		count: w * 0.9,
		seed: 7,
		wide: 1.4
	});
	// Over there the sun shines on you.
	const runs = v.sport === 'run';
	const places = runs
		? [0.26, 0.74]
		: v.beside
			? [0.34, 0.82]
			: v.wide
				? [0.24, 0.78]
				: [0.235, 0.765];
	const [x0, x1] = places.map((u) => w * u);
	glow(g, x1, base - 84 * k, 128 * k, [
		[0, glass('#fffbe6', 0.95)],
		[0.5, glass('#fff3c4', 0.5)],
		[1, glass('#fff3c4', 0)]
	]);
	if (later) {
		ctx.save();
		ctx.translate(x1, base);
		ctx.scale(-k, k);
		const bright = inLight(later, (c, W, H) => {
			c.fillStyle = glass('#fff6dc', 0.4);
			c.fillRect(0, 0, W, H);
		});
		ctx.globalAlpha = 0.86;
		SIDES.draw(ctx, runs ? 'stands' : 'wait', bright);
		ctx.restore();
	}
	const roll = dice(4);
	range(34, () => {
		const a = roll() * Math.PI * 2;
		const far2 = (30 + roll() * 92) * k;
		ctx.fillStyle = glass('#ffffff', 0.4 + roll() * 0.6);
		dot(ctx, x1 + Math.cos(a) * far2, base - 90 * k + Math.sin(a) * far2 * 0.9, 0.6 + roll() * 1.5);
	});
	if (me) {
		const low = inLight(me, (c, W, H) => {
			c.fillStyle = glass('#3a1a52', 0.2);
			c.fillRect(0, 0, W, H);
		});
		SIDES.ride(ctx, { ...view, cx: x0 }, { figure: runs ? 'run' : 'steady', picture: low });
	}
};

/* ---- a page that does not exist: the road ends at a lake ---- */
/** The sign for a road without an end on the other side, `h` pixels high. */
const signpost = (g, x, y, h) => {
	const { ctx } = g;
	shadow(g, x, y, h * 0.13);
	const pole = ctx.createLinearGradient(x - h * 0.02, 0, x + h * 0.02, 0);
	pole.addColorStop(0, '#8b9aa2');
	pole.addColorStop(0.6, '#f0f5f6');
	pole.addColorStop(1, '#b6c3c9');
	ctx.fillStyle = pole;
	ctx.fillRect(x - h * 0.016, y - h * 0.8, h * 0.032, h * 0.8);
	const s = h * 0.3;
	block(g, x - s / 2 + 1.5, y - h + 2, s, s, s * 0.12, glass('#1b3d4a', 0.3));
	block(g, x - s / 2, y - h, s, s, s * 0.12, '#ffffff');
	block(
		g,
		x - s * 0.45,
		y - h + s * 0.05,
		s * 0.9,
		s * 0.9,
		s * 0.09,
		fade(g, y - h, y - h + s, ['#3f86de', '#1f55ab'])
	);
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(x - s * 0.085, y - h + s * 0.4, s * 0.17, s * 0.44);
	ctx.fillStyle = fade(g, y - h + s * 0.18, y - h + s * 0.42, ['#ff5a45', '#d02a1c']);
	ctx.fillRect(x - s * 0.29, y - h + s * 0.18, s * 0.58, s * 0.22);
	poly(
		g,
		[
			[x - s * 0.42, y - h + s * 0.08],
			[x + s * 0.1, y - h + s * 0.08],
			[x - s * 0.42, y - h + s * 0.66]
		],
		glass('#ffffff', 0.2)
	);
};
/** A barrier across the road: two red and white boards on feet, with a lamp on each side. */
const barrier = (g, x, y, s) => {
	const { ctx } = g;
	shadow(g, x, y, 32 * s, '#1c1030', 0.26);
	for (const side of [-1, 1]) {
		const at = x + side * 19 * s;
		block(g, at - 1.9 * s, y - 42 * s, 3.8 * s, 42 * s, 1, '#5f6f78');
		block(g, at - 1.9 * s, y - 42 * s, 1.7 * s, 42 * s, 1, '#9fb0b8');
		block(g, at - 8 * s, y - 3.4 * s, 16 * s, 3.8 * s, 1.6 * s, '#46545c');
		glow(g, at, y - 46 * s, 11 * s, [
			[0, glass('#ffc24a', 0.8)],
			[1, glass('#ffc24a', 0)]
		]);
		ctx.fillStyle = '#f59a1c';
		dot(ctx, at, y - 46 * s, 3.9 * s);
		ctx.fillStyle = '#ffe08a';
		dot(ctx, at - 1 * s, y - 47.2 * s, 1.6 * s);
	}
	for (const up of [37, 20]) {
		const board = new Path2D();
		board.roundRect(x - 27 * s, y - up * s, 54 * s, 12 * s, 1.6 * s);
		ctx.fillStyle = '#ffffff';
		ctx.fill(board);
		inside(g, board, () => {
			range(5, (i) =>
				poly(
					g,
					[
						[x + (-30 + i * 13) * s, y - up * s],
						[x + (-23.5 + i * 13) * s, y - up * s],
						[x + (-27.5 + i * 13) * s, y - (up - 12) * s],
						[x + (-34 + i * 13) * s, y - (up - 12) * s]
					],
					'#e8402f'
				)
			);
			ctx.fillStyle = fade(g, y - up * s, y - (up - 12) * s, [
				glass('#ffffff', 0.34),
				glass('#5a1420', 0.24)
			]);
			ctx.fillRect(x - 28 * s, y - up * s, 56 * s, 12 * s);
		});
	}
};
/** The lake with the broken road, and you before the barrier. */
const ending = (g, v, [you]) => {
	const { ctx, w, h } = g;
	const k = v.wide ? 0.9 : 0.94;
	const base = h - (v.wide ? 74 : 92);
	const hz = base - (v.wide ? 128 : 168);
	const end = v.beside ? clamp(v.right + 236, w * 0.6, w - 52) : w * (v.wide ? 0.58 : 0.63);
	const me = v.wide ? end - 138 : 90;
	const view = { ...v, k, base, cx: me, slope: 0, roll: 0, hz, y: () => base };
	sky(g, w, hz + 20, ['#8ed8d6', '#b5e8dc', '#dcf5e6', '#fbfbe8']);
	sun(g, w * 0.82, hz - (v.wide ? 84 : 92), 21, '#fffef4', '#fff8cf');
	cloud(g, w * 0.66, hz - 116, 56, '#ffffff', '#bfe3de', 4);
	cloud(g, w * 0.1, hz - 84, 64, '#ffffff', '#bfe3de', 7);
	birds(
		g,
		[
			[w * 0.44, hz - 82],
			[w * 0.44 + 16, hz - 89],
			[w * 0.44 + 24, hz - 76]
		],
		'#4f8a86',
		0.9
	);
	chain(
		g,
		{
			base: hz,
			tones: ['#4f8a92', '#6ea7a2', '#9cc9b2', '#c9e6c0'],
			snow: ['#b9d9de', '#ffffff'],
			fog: '#dff3e2',
			mist: 0.7
		},
		[
			[0.36, 64, 12],
			[0.74, 72, 5],
			[0.14, 104, 4],
			[0.56, 82, 9],
			[0.96, 116, 15]
		]
	);
	mist(g, hz + 2, 24, '#f2fbe8', 0.6);
	const shore = waves(6, [
		[6, 58],
		[2, 22]
	]);
	/** The far side of the lake. */
	const y1 = (x) => hz + 4 + shore(x);
	hill(g, {
		y: y1,
		colors: ['#8fce86', '#5eab6c'],
		foot: hz + 44,
		edge: '#d5f2a8',
		deep: 36,
		seed: 4
	});
	wood(g, {
		y: (x) => y1(x) + 5,
		gap: 11,
		low: 16,
		high: 36,
		tones: ['#1f5f52', '#2f7d5c', '#58a765', '#9ad27c'],
		seed: 6,
		deep: 8,
		// An open place for the house and the road, and no dark trees behind words that lie on them.
		free: (x) => (x < w * 0.64 || (x > w * 0.77 && x < w * 0.8)) && !(v.beside && x < v.right + 20)
	});
	house(g, w * 0.72, hz + 33, 19, { roof: '#e0634a', dark: '#a8432f' });
	// Over there the road goes on.
	ctx.fillStyle = '#fffaf0';
	ctx.fill(
		new Path2D(
			L.ribbon(
				L.way(
					[
						[w * 0.86, hz + 42, 5],
						[w * 0.9, hz + 32, 3.4],
						[w * 0.82, hz + 24, 2.4],
						[w * 0.88, hz + 15, 1.6],
						[w * 0.96, hz + 7, 1]
					],
					40
				),
				1,
				0.6
			)
		)
	);
	v.seen = [];
	const top = hz + 42;
	SHEETS.water(g, v, {
		top,
		foot: h + 4,
		colors: ['#a9e3da', '#5cbcc4', '#2f8fa6', '#1f6f90'],
		mirror: 0.5,
		seed: 6
	});
	if (v.wide) SHORES.sail(g, w * 0.9, hz + 66, 34);
	art(g, w * (v.wide ? 0.84 : 0.82), base - 44, 1.35, P.duck());
	art(g, w * 0.93, base - 54, 1.05, P.duck('#8a6a45', '#c6a27c'));
	// The bank: its side of earth first, then the meadow with the road on it.
	const mid = waves(15, [
		[5, 76],
		[2, 30]
	]);
	/** The far edge of the meadow. */
	const y2 = (x) => base - 46 + mid(x) * 0.5;
	/** The bank, moved down by `down` and made wider by `out`. */
	const bank = (down, out) => {
		const p = new Path2D();
		p.moveTo(-6, h + 8);
		range(20, (i) => p.lineTo(-6 + ((end + 6) * i) / 19, y2(-6 + ((end + 6) * i) / 19) + down));
		for (const [x, y] of [
			[20, -34],
			[33, -14],
			[37, 8],
			[52, 32],
			[66, 58],
			[88, h - base + 8]
		])
			p.lineTo(end + x + out, base + y + down);
		p.closePath();
		return p;
	};
	ctx.fillStyle = glass('#123f58', 0.4);
	ctx.fill(bank(10, 8));
	ctx.fillStyle = '#8a5f3c';
	ctx.fill(bank(6, 4));
	ctx.fillStyle = '#c2925e';
	ctx.fill(bank(3, 1));
	inside(g, bank(0, 0), () => {
		hill(g, {
			y: y2,
			colors: ['#a6dc78', '#6dba5c', '#4d9f55'],
			foot: h,
			edge: '#dcf7a4',
			deep: 50,
			seed: 8
		});
		grass(g, {
			y: (x) => y2(x) + 8,
			low: 3,
			high: 9,
			colors: ['#58a855', '#8fd067', '#c8ee8c'],
			count: w,
			seed: 4,
			wide: 1
		});
		road(g, { ...view, tones: ['#5d6c76', '#84949c', '#b4c1c4'], line: '#ffffff', b: end + 4 });
		posts(g, { ...view, b: end - 30 });
		front(g, view, {
			ground: ['#7cc862', '#4b9f54', '#2f7f4c'],
			blades: ['#4b9f54', '#2f7f4c', '#8fd067', '#c8ee8c']
		});
		grass(g, {
			y: () => h + 3,
			low: 7,
			high: 20,
			colors: ['#1f6a4a', '#2f8450', '#5cb257', '#a9dc70'],
			count: w * 0.8,
			seed: 7,
			wide: 1.4
		});
	});
	// The road is broken off: loose pieces at the edge.
	const roll = dice(3);
	range(13, (i) => {
		const x = end - 4 + roll() * 27;
		const y = base + lerp(-13, 26, i / 13);
		const r = 2.4 + roll() * 3.4;
		ctx.fillStyle = '#4d5b64';
		dot(ctx, x + 0.8, y + 1, r * 1.1, r * 0.66);
		ctx.fillStyle = ['#84949c', '#9aa9af', '#b4c1c4'][i % 3];
		ctx.beginPath();
		range(6, (j) => {
			const a = (j / 6) * Math.PI * 2 + roll() * 0.5;
			ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.66);
		});
		ctx.fill();
	});
	signpost(g, end + 9, base - 16, 118);
	barrier(g, end - 14, base + 6, 0.98);
	SIDES.ride(ctx, view, { figure: 'wait', picture: you });
	// What you ask yourself.
	ctx.save();
	ctx.translate(me + 40, base - 184 * k);
	ctx.rotate(0.18);
	ctx.font = '850 36px Figtree, system-ui, sans-serif';
	ctx.textAlign = 'center';
	ctx.lineJoin = 'round';
	ctx.strokeStyle = '#ffffff';
	ctx.lineWidth = 6;
	ctx.strokeText('?', 0, 0);
	ctx.fillStyle = '#1d6a5c';
	ctx.fillText('?', 0, 0);
	ctx.restore();
	flowers(g, beds({ ...view, w: end }, 14, 4, 9, 17), {
		petals: ['#ff5a4a', '#ffd34f', '#ffffff'],
		stem: '#3f8f4c',
		size: 2.6
	});
	SHEETS.reeds(g, { ...v, k: 1.7 }, () => h - 4, [[0.86, 1.01]], 62, 8);
};

/* ---- no routes yet: a crossing, and a signpost without names ---- */
/** One board of the signpost with an arrow end; `way` is the side it points to. */
const board = (g, x, y, way, long, [light, mid, dark], ink) => {
	const { ctx } = g;
	const [a, b] = [x - way * 7, x + way * long];
	/** The outline of the board, moved by [dx, dy]. */
	const shape = (dx, dy) => {
		const p = new Path2D();
		p.moveTo(a + dx, y - 7 + dy);
		p.lineTo(b + dx, y - 7 + dy);
		p.lineTo(b + way * 9 + dx, y + dy);
		p.lineTo(b + dx, y + 7 + dy);
		p.lineTo(a + dx, y + 7 + dy);
		p.closePath();
		return p;
	};
	ctx.fillStyle = glass('#16352b', 0.3);
	ctx.fill(shape(1.5, 2.4));
	ctx.fillStyle = dark;
	ctx.fill(shape(0, 1.2));
	ctx.fillStyle = fade(g, y - 7, y + 7, [light, mid]);
	ctx.fill(shape(0, 0));
	ctx.lineCap = 'round';
	ctx.strokeStyle = glass('#ffffff', 0.6);
	ctx.lineWidth = 0.9;
	ctx.beginPath();
	ctx.moveTo(a + way * 2, y - 5.6);
	ctx.lineTo(b - way, y - 5.6);
	ctx.stroke();
	ctx.fillStyle = '#5b3a22';
	dot(ctx, x, y - 2.6, 1.1);
	dot(ctx, x, y + 2.6, 1.1);
	ctx.strokeStyle = ink;
	ctx.lineWidth = 2.6;
	ctx.setLineDash([5, 5.4]);
	ctx.beginPath();
	ctx.moveTo(x + way * 13, y + 0.4);
	ctx.lineTo(b - way * 4, y + 0.4);
	ctx.stroke();
	ctx.setLineDash([]);
};
/** The crossing in the last light of the day. */
const crossing = (g, v, [you]) => {
	const { ctx, w, h } = g;
	const y0 = h * (v.wide ? 0.6 : 0.62);
	sky(g, w, y0 + 10, ['#ffc23f', '#ffd25f', '#ffe48f', '#fff4cc']);
	const top = Math.min(v.low + 34, y0 - 92);
	sun(g, w * 0.78, lerp(top, y0 - 60, 0.3), 23, '#fffdf0', '#fff3b8');
	streaks(g, w, top - 20, y0 - 60, '#fff6d8', 6, 7);
	cloud(g, w * 0.5, lerp(top, y0 - 60, 0.62), 58, '#fff8e2', '#f3cf7c', 4);
	birds(
		g,
		[
			[w * 0.3, top + 24],
			[w * 0.3 + 16, top + 17],
			[w * 0.3 + 24, top + 30]
		],
		'#9a6420',
		0.9
	);
	chain(
		g,
		{
			base: y0 - 26,
			tones: ['#c98a3c', '#dba14a', '#f0c069', '#ffdd90'],
			fog: '#ffe7a6',
			mist: 0.9,
			steep: 1.1
		},
		[
			[0.2, 46, 4],
			[0.46, 38, 9],
			[0.72, 52, 12],
			[1.0, 40, 6]
		]
	);
	const [far, mid, near] = [
		waves(4, [
			[7, 70],
			[3, 27]
		]),
		waves(19, [
			[6, 82],
			[3, 31]
		]),
		waves(7, [
			[3, 66],
			[2, 25]
		])
	];
	/** Three lines of land, from far to near. */
	const [ya, yb, yc] = [(x) => y0 - 30 + far(x), (x) => y0 - 6 + mid(x), (x) => y0 + 20 + near(x)];
	hill(g, { y: ya, colors: ['#f2c455', '#d9a040'], foot: h, edge: '#ffeaa0', deep: 40, seed: 3 });
	for (const [a, b, color, line] of [
		[0.08, 0.24, '#ffe28a', '#dfae48'],
		[0.3, 0.44, '#b9c65c', '#93a94a'],
		[0.56, 0.7, '#ffd873', '#e0a63f'],
		[0.78, 0.96, '#cfcf66', '#a9b04c']
	])
		field(g, {
			y: ya,
			u0: w * a,
			u1: w * b,
			t0: 0.08,
			t1: 0.9,
			deep: 30,
			colors: [color, line],
			rows: 8,
			line: 0.7
		});
	village(g, w * 0.88, ya(w * 0.88) + 7, 20, { roof: '#d8693f', dark: '#a8482c' }, 3);
	range(8, (i) =>
		poplar(
			g,
			w * 0.03 + i * 11,
			ya(w * 0.03 + i * 11) + 4,
			22 + ((i * 5) % 4) * 2,
			['#6f7a34', '#8f9a3c', '#b9b94c', '#e0d768'],
			undefined,
			i
		)
	);
	art(g, w * 0.42, ya(w * 0.42) + 3, 0.56, P.mill('#a8642c', '#7c4420', '#fff3cf'));
	hill(g, {
		y: yb,
		colors: ['#a9cf62', '#78b255', '#4f984f'],
		foot: h,
		edge: '#e9f59a',
		deep: 44,
		seed: 6
	});
	wood(g, {
		y: (x) => yb(x) + 5,
		gap: 19,
		low: 13,
		high: 24,
		tones: ['#4f6a2c', '#6f8f38', '#a3b348', '#dcd667'],
		kind: oak,
		seed: 4,
		deep: 12
	});
	hill(g, {
		y: yc,
		colors: ['#8ed069', '#4fa557', '#2f8450', '#1f6a4a'],
		foot: h + 4,
		edge: '#d9f59a',
		deep: 90,
		seed: 9
	});
	// Four roads meet: yours comes from the front.
	const [cx, cy] = [w * 0.5, y0 + 66];
	const arms = [
		[
			[w * 0.33, y0 + 44, 7],
			[w * 0.2, y0 + 30, 3.8],
			[w * 0.08, y0 + 17, 2]
		],
		[
			[w * 0.55, y0 + 42, 7],
			[w * 0.5, y0 + 28, 3.6],
			[w * 0.57, y0 + 14, 1.8]
		],
		[
			[w * 0.7, y0 + 52, 8],
			[w * 0.86, y0 + 40, 5],
			[w * 1.03, y0 + 30, 3]
		]
	].map((list) => L.way([[cx, cy, 13], ...list], 50));
	const stem = L.way(
		[
			[cx - 8, h + 24, 46],
			[cx - 3, lerp(cy, h, 0.5), 27],
			[cx, cy, 13],
			[cx + 1, cy - 8, 9]
		],
		60
	);
	const all = [...arms, stem];
	/** Whether a thing of size `r` stands clear of every road. */
	const free = (x, y, r) =>
		all.every((list) =>
			list.every((p) => Math.abs(p.x - x) > r + p.w * 1.1 || Math.abs(p.y - y) > 8)
		);
	for (const [wide, color, down] of [
		[1.24, '#256b46', 2],
		[1.12, '#c99a5c', 0.6],
		[1, '#f2d9a2', 0]
	]) {
		ctx.fillStyle = color;
		for (const list of all)
			ctx.fill(
				new Path2D(
					L.ribbon(
						list.map((p) => ({ ...p, y: p.y + down })),
						wide,
						0.5
					)
				)
			);
	}
	// Where the wheels go the sand is lighter, and grass grows between them.
	for (const list of all) {
		for (const side of [-1, 1]) {
			ctx.fillStyle = glass('#fff6d8', 0.75);
			ctx.fill(
				new Path2D(
					L.ribbon(
						list.map((p) => ({ x: p.x + side * p.w * 0.46, y: p.y, w: p.w * 0.2 })),
						1,
						0.5
					)
				)
			);
		}
	}
	const roll = dice(14);
	range(Math.round(w * 0.9), () => {
		const list = all[Math.floor(roll() ** 0.6 * 4)];
		const p = list[Math.floor(roll() * list.length)];
		ctx.fillStyle = glass(roll() > 0.5 ? '#b98a50' : '#fffaf0', 0.5);
		dot(
			ctx,
			p.x + (roll() - 0.5) * p.w * 1.7,
			p.y + (roll() - 0.5) * 3,
			p.w * 0.03 + 0.3,
			p.w * 0.018 + 0.2
		);
	});
	house(g, w * 0.41, y0 + 29, 19, { roof: '#d8573c', dark: '#a33d2c' });
	house(g, w * 0.9, y0 + 27, 20, { roof: '#c9683c', dark: '#94452a', wall: '#ffe9c4' });
	range(18, () => [roll() * w, y0 + 24 + roll() * 46, 20 + roll() * 16])
		.filter(
			([x, y, t]) => free(x, y, t * 0.36 + 4) && [0.41, 0.9].every((u) => Math.abs(x - w * u) > 27)
		)
		.sort((a, b) => a[1] - b[1])
		.forEach(([x, y, t], i) =>
			oak(g, x, y, t, ['#1f6650', '#2f8658', '#62b155', '#b3dc68'], undefined, i)
		);
	hedge(
		g,
		[
			[w * 0.76, y0 + 72],
			[w * 0.88, y0 + 66],
			[w * 1.03, y0 + 62]
		],
		7,
		['#1f6650', '#2f8658', '#62b155', '#b3dc68']
	);
	for (const [u, down, size, way] of [
		[0.07, 84, 0.86, 1],
		[0.93, 92, 0.92, -1]
	]) {
		shadow(g, w * u, y0 + down, 17);
		art(g, w * u, y0 + down, size * way, P.cow());
	}
	grass(g, {
		y: (x) => y0 + 72 + near(x) * 2,
		low: 3,
		high: 8,
		colors: ['#3f9a4c', '#8fd067', '#c8ee8c'],
		a: -6,
		b: w * 0.3,
		count: w * 0.5,
		seed: 8,
		wide: 1
	});
	grass(g, {
		y: (x) => y0 + 78 + near(x) * 2,
		low: 3,
		high: 8,
		colors: ['#3f9a4c', '#8fd067', '#c8ee8c'],
		a: w * 0.68,
		b: w + 6,
		count: w * 0.5,
		seed: 9,
		wide: 1
	});
	// The signpost.
	const [px, py] = [w * (v.wide ? 0.72 : 0.745), lerp(y0 + 66, h, v.wide ? 0.52 : 0.56)];
	shadow(g, px, py, 17, '#123c2c', 0.34);
	const post = ctx.createLinearGradient(px - 4, 0, px + 4, 0);
	post.addColorStop(0, '#6b4226');
	post.addColorStop(0.6, '#b98250');
	post.addColorStop(1, '#8a5a34');
	ctx.fillStyle = post;
	ctx.fillRect(px - 3.8, py - 116, 7.6, 116);
	poly(
		g,
		[
			[px - 5, py - 115],
			[px, py - 122],
			[px + 5, py - 115]
		],
		'#7c4d2c'
	);
	const white = ['#fffaf0', '#f0dcae', '#b9975c'];
	board(g, px, py - 102, -1, 46, white, '#c9a24a');
	board(g, px, py - 82, 1, v.wide ? 56 : 50, white, '#c9a24a');
	board(g, px, py - 62, -1, 38, ['#ff7a5c', '#e0402f', '#9c2a20'], '#ffd9cc');
	grass(g, {
		a: px - 12,
		b: px + 12,
		y: () => py + 3,
		low: 6,
		high: 15,
		colors: ['#2f8450', '#5cb257', '#a9dc70'],
		count: 26,
		seed: 5,
		wide: 1.3
	});
	const k = 0.88;
	SIDES.ride(
		ctx,
		{ ...v, k, cx: w * (v.wide ? 0.34 : 0.25), base: h - 24, slope: 0, roll: 0 },
		{ figure: 'wait', picture: you }
	);
	for (const [a, b, seed] of [
		[-6, cx - 54, 3],
		[cx + 44, w + 6, 6]
	]) {
		grass(g, {
			a,
			b,
			y: () => h + 3,
			low: 8,
			high: 22,
			colors: ['#1f6a4a', '#2f8450', '#5cb257', '#a9dc70'],
			count: (b - a) * 1.1,
			seed,
			wide: 1.5
		});
	}
	flowers(
		g,
		range(Math.round(w / 34), (i) => [
			cx + 62 + i * 17 + roll() * 9,
			h + 1,
			12 + roll() * 12
		]).filter(([x]) => x < w),
		{ petals: ['#ff5a3c', '#ff8a4a'], stem: '#3f8f4c', size: 3 }
	);
};

/** Every picture, and how large a page it is made for: on a phone and on a wide page. */
const PICTURES = {
	room: [EMPTYROOM.room, [390, 590], [720, 430]],
	night: [night, [390, 590], [720, 430]],
	meeting: [meeting, [390, 560], [720, 430]],
	ending: [ending, [390, 590], [720, 430]],
	crossing: [crossing, [390, 380], [480, 400]]
};
/**
 * Paints the picture `name` for a page of `w` by `h` pixels. The words end at `low` and `right`; when
 * there is no room under them, you stand on their right.
 */
const paint = ({ name, w, h, q, low, right, sport }, pictures) => {
	const [draw, phone, page] = PICTURES[name];
	// A tall page, such as a tablet held upright, gets the picture of a phone, only larger.
	const wide = name === 'crossing' ? w > 430 : w > 600 && w > h * 1.15;
	const [fw, fh] = wide ? page : phone;
	const size = clamp(Math.min(w / fw, h / fh), 0.4, 3);
	const v = {
		w: w / size,
		h: h / size,
		q: q * size,
		low: low / size,
		right: right / size,
		wide,
		sport,
		sky: 0,
		tall: 1,
		peaks: [],
		beside: wide && (h - low) / size < 230
	};
	const sheets = SHEETS.sheets(v, 1);
	draw(sheets.next(0), v, pictures);
	return sheets.list[0].canvas;
};

/** The pictures for pages with nothing to show. */
export const EMPTYLANDS = { paint };
