// SPDX-License-Identifier: Apache-2.0
// Streets: people who cheer, old houses with gables, the arch of a start, and a front door.
import { KIT } from './scene-kit.js';

const { dice, dot, fade, glass, glow, lerp, mix, poly, range, bush } = KIT;

const SKINS = [
	['#f6c8a4', '#d99a74'],
	['#e8b08a', '#c48460'],
	['#b87a54', '#8f5636'],
	['#8a563a', '#663a26'],
	['#fbd8ba', '#e0aa86']
];
const SHIRTS = [
	'#e5402f',
	'#1d8388',
	'#f6b53c',
	'#6f5bd0',
	'#ffffff',
	'#3b7fc4',
	'#ef7f5a',
	'#4c9a58'
];
const HAIR = ['#3a241c', '#6b4127', '#c98f48', '#20181a', '#8b8b92', '#a34f2c'];
/** One person from the waist up; `s` is pixels per cm. */
const person = (g, x, y, s, roll, dim) => {
	const { ctx, sun } = g;
	const [skin, dark] = SKINS[Math.floor(roll() * 5)];
	const shirt = SHIRTS[Math.floor(roll() * 8)];
	const hair = HAIR[Math.floor(roll() * 6)];
	const cheer = roll();
	const tall = s * (0.88 + roll() * 0.2);
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(tall, tall);
	ctx.rotate((roll() - 0.5) * 0.08);
	/** An arm or a leg through these points. */
	const limb = (points, wide, color) => {
		ctx.strokeStyle = color;
		ctx.lineWidth = wide;
		ctx.lineCap = ctx.lineJoin = 'round';
		ctx.beginPath();
		points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
		ctx.stroke();
	};
	const shade = mix(shirt, '#2a1b3a', 0.26);
	// Arms: up and clapping, one waving, or down.
	const arms =
		cheer < 0.36
			? [
					[-1, 1],
					[1, 1]
				]
			: cheer < 0.62
				? [
						[1, 1],
						[-1, 0]
					]
				: [
						[-1, 0],
						[1, 0]
					];
	for (const [side, up] of arms) {
		const way = up
			? [
					[side * 15, -128],
					[side * 25, -150],
					[side * (19 + roll() * 9), -176]
				]
			: [
					[side * 16, -126],
					[side * 22, -100],
					[side * 17, -74]
				];
		limb(way, 8, side * sun > 0 ? shirt : shade);
		limb(way.slice(1), 6, side * sun > 0 ? skin : dark);
		if (up) {
			ctx.fillStyle = skin;
			dot(ctx, way[2][0], way[2][1] - 4, 4.6, 5.6);
		}
	}
	ctx.fillStyle = shade;
	ctx.beginPath();
	ctx.moveTo(-17, -40);
	ctx.quadraticCurveTo(-21, -120, -16, -130);
	ctx.quadraticCurveTo(-8, -137, 0, -137);
	ctx.quadraticCurveTo(8, -137, 16, -130);
	ctx.quadraticCurveTo(21, -120, 17, -40);
	ctx.fill();
	ctx.fillStyle = shirt;
	ctx.beginPath();
	ctx.moveTo(-5 * sun, -40);
	ctx.quadraticCurveTo(-7 * sun, -120, -4 * sun, -136);
	ctx.quadraticCurveTo(10 * sun, -137, 16 * sun, -130);
	ctx.quadraticCurveTo(21 * sun, -120, 17 * sun, -40);
	ctx.fill();
	ctx.fillStyle = dark;
	ctx.fillRect(-4.6, -143, 9.2, 10);
	// The head: hair behind, face, hair on top.
	const long = roll() > 0.55;
	ctx.fillStyle = hair;
	dot(ctx, 0, -157, 10.6, 12.4);
	if (long) {
		ctx.beginPath();
		ctx.moveTo(-10.6, -157);
		ctx.quadraticCurveTo(-13, -140, -10, -132);
		ctx.lineTo(10, -132);
		ctx.quadraticCurveTo(13, -140, 10.6, -157);
		ctx.fill();
	}
	ctx.fillStyle = dark;
	dot(ctx, 0, -153.6, 8.6, 10.4);
	ctx.fillStyle = skin;
	dot(ctx, 1.4 * sun, -153.8, 7.4, 9.8);
	ctx.fillStyle = hair;
	ctx.beginPath();
	ctx.ellipse(0, -160, 9.8, 7.4, 0, Math.PI, 0);
	ctx.quadraticCurveTo(4, -163.4, -2, -161.4);
	ctx.quadraticCurveTo(-7, -160.6, -9.8, -157);
	ctx.fill();
	ctx.fillStyle = '#2b1a18';
	dot(ctx, -3, -153.6, 0.95, 1.2);
	dot(ctx, 3.8, -153.6, 0.95, 1.2);
	ctx.fillStyle = cheer < 0.62 ? '#8c2f2a' : '#a85a48';
	ctx.beginPath();
	ctx.ellipse(0.4, -149.2, 3, cheer < 0.62 ? 2.6 : 1, 0, 0, Math.PI);
	ctx.fill();
	if (roll() > 0.72) {
		ctx.fillStyle = SHIRTS[Math.floor(roll() * 4)];
		ctx.beginPath();
		ctx.ellipse(0, -161, 10, 8, 0, Math.PI, 0);
		ctx.fill();
		ctx.fillRect(sun > 0 ? 0 : -15, -162, 15, 2.2);
	}
	ctx.restore();
	if (dim) {
		ctx.save();
		ctx.restore();
	}
};
/** People side by side; `size` is pixels per cm, `y` is where they stand. */
const crowd = (g, { y, a, b, size, seed, dim = 0, gap = 37 }) => {
	const roll = dice(seed);
	const level = typeof y === 'function' ? y : () => y;
	for (let x = a; x < b; x += gap * size * (0.8 + roll() * 0.4))
		person(g, x, level(x) + roll() * 6 * size, size, roll, dim);
};
/** An old house with a stepped or round gable, seen from the front. */
const gable = (g, x, foot, wide, high, [wall, dark], seed) => {
	const { ctx } = g;
	const roll = dice(seed + 30);
	const top = foot - high;
	const neck = top + high * 0.27;
	const kind = seed % 3;
	const outline = new Path2D();
	outline.moveTo(x, foot);
	outline.lineTo(x, neck);
	if (kind === 0) {
		const n = 4;
		for (let i = 0; i < n; i++) {
			outline.lineTo(x + (wide / 2) * (i / n), lerp(neck, top, i / n));
			outline.lineTo(x + (wide / 2) * (i / n), lerp(neck, top, (i + 1) / n));
		}
		for (let i = n; i > 0; i--) {
			outline.lineTo(x + wide - (wide / 2) * ((i - 1) / n), lerp(neck, top, i / n));
			outline.lineTo(x + wide - (wide / 2) * ((i - 1) / n), lerp(neck, top, (i - 1) / n));
		}
	} else if (kind === 1) {
		outline.quadraticCurveTo(x + wide * 0.2, neck, x + wide * 0.22, lerp(neck, top, 0.5));
		outline.quadraticCurveTo(x + wide * 0.26, top, x + wide * 0.5, top);
		outline.quadraticCurveTo(x + wide * 0.74, top, x + wide * 0.78, lerp(neck, top, 0.5));
		outline.quadraticCurveTo(x + wide * 0.8, neck, x + wide, neck);
	} else {
		outline.lineTo(x + wide * 0.5, top);
		outline.lineTo(x + wide, neck);
	}
	outline.lineTo(x + wide, foot);
	outline.closePath();
	ctx.fillStyle = fade(g, top, foot, [mix(wall, '#ffffff', 0.16), wall, mix(wall, dark, 0.5)]);
	ctx.fill(outline);
	ctx.save();
	ctx.clip(outline);
	ctx.fillStyle = glass(dark, 0.55);
	ctx.fillRect(x, top, wide * 0.1, high);
	ctx.fillStyle = glass('#ffffff', 0.6);
	ctx.fillRect(x, neck - 1.5, wide, 3);
	// Windows with a light frame and the sky in the glass.
	const rows = Math.max(2, Math.round((foot - neck) / (wide * 0.62)));
	for (let r = -1; r < rows; r++) {
		const cols = r < 0 ? 1 : 3;
		for (let c = 0; c < cols; c++) {
			const ww = wide * 0.19;
			const hh = ((foot - neck) / rows) * 0.58;
			const wx = r < 0 ? x + wide / 2 - ww / 2 : x + wide * (0.12 + c * 0.285);
			const wy = r < 0 ? lerp(neck, top, 0.45) : neck + ((foot - neck) / rows) * (r + 0.24);
			ctx.fillStyle = glass(dark, 0.6);
			ctx.fillRect(wx - 2.4, wy - 1, ww + 4.8, hh + 4);
			ctx.fillStyle = '#fffaf0';
			ctx.fillRect(wx - 1.6, wy - 1.6, ww + 3.2, hh + 3.2);
			ctx.fillStyle = fade(g, wy, wy + hh, ['#3f6a86', '#7fb2cc']);
			ctx.fillRect(wx, wy, ww, hh);
			ctx.fillStyle = glass('#ffffff', 0.34);
			poly(
				g,
				[
					[wx, wy + hh * 0.5],
					[wx + ww * 0.7, wy],
					[wx + ww, wy],
					[wx, wy + hh * 0.8]
				],
				glass('#ffffff', 0.3)
			);
			ctx.fillStyle = '#fffaf0';
			ctx.fillRect(wx + ww / 2 - 0.6, wy, 1.2, hh);
			ctx.fillRect(wx, wy + hh * 0.42, ww, 1.2);
			if (roll() > 0.7 && r >= 0) {
				ctx.fillStyle = '#3f8a4a';
				ctx.fillRect(wx - 2, wy + hh - 1, ww + 4, 3.4);
				range(4, (i) => {
					ctx.fillStyle = ['#ff6a5a', '#ffd34d'][i % 2];
					dot(ctx, wx + (ww * i) / 3, wy + hh - 1, 2);
				});
			}
		}
	}
	ctx.restore();
	ctx.strokeStyle = '#fffaf0';
	ctx.lineWidth = 2;
	ctx.stroke(outline);
};
/** The arch over the start with flags on a line. */
const startArch = (g, v) => {
	const { ctx } = g;
	const { k } = v;
	const [a, b] = [Math.max(6, v.cx - 190 * k), Math.min(v.w - 6, v.cx + 190 * k)];
	const top = Math.max(v.sky + 10, v.base - 238 * k);
	const high = 34 * k;
	// Two posts of crossed bars.
	for (const x of [a, b]) {
		ctx.strokeStyle = '#55636f';
		ctx.lineWidth = 1.5 * k;
		ctx.beginPath();
		for (let y = top; y < v.base - 24 * k; y += 11 * k) {
			ctx.moveTo(x - 5 * k, y);
			ctx.lineTo(x + 5 * k, y + 11 * k);
			ctx.moveTo(x + 5 * k, y);
			ctx.lineTo(x - 5 * k, y + 11 * k);
		}
		ctx.stroke();
		ctx.fillStyle = '#dfe6ea';
		ctx.fillRect(x - 6.4 * k, top, 2.8 * k, v.base - 20 * k - top);
		ctx.fillStyle = '#b4c0c8';
		ctx.fillRect(x + 3.8 * k, top, 2.8 * k, v.base - 20 * k - top);
	}
	ctx.fillStyle = glass('#12202c', 0.25);
	ctx.fillRect(a - 8 * k, top + high, b - a + 16 * k, 3 * k);
	ctx.fillStyle = fade(g, top, top + high, ['#f4553f', '#e03a2a', '#b92a20']);
	ctx.fillRect(a - 8 * k, top, b - a + 16 * k, high);
	const size = 4.4 * k;
	for (let i = 0; i * size < b - a + 16 * k; i++)
		for (const row of [0, 1]) {
			ctx.fillStyle = (i + row) % 2 ? '#1b2730' : '#ffffff';
			ctx.fillRect(
				a - 8 * k + i * size,
				top + high - size * (2 - row),
				Math.min(size, b + 8 * k - (a - 8 * k + i * size)),
				size
			);
		}
	ctx.fillStyle = '#ffffff';
	ctx.font = `850 ${18 * k}px Figtree, sans-serif`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.letterSpacing = `${5 * k}px`;
	ctx.fillText('START', (a + b) / 2 + 2.5 * k, top + (high - size * 2) / 2 + 1.5 * k);
	ctx.letterSpacing = '0px';
	// Flags on a line below it.
	const y0 = top + high + 4 * k;
	/** The rope with flags: it hangs between the posts. */
	const line = (u) => [lerp(a, b, u), y0 + 16 * k * 4 * u * (1 - u)];
	ctx.strokeStyle = '#55636f';
	ctx.lineWidth = 0.8 * k;
	ctx.beginPath();
	range(20, (i) => (i ? ctx.lineTo(...line(i / 19)) : ctx.moveTo(...line(0))));
	ctx.stroke();
	const flags = Math.round((b - a) / (17 * k));
	range(flags, (i) => {
		const [x, y] = line((i + 0.5) / flags);
		const color = ['#e5402f', '#f6b53c', '#1d8388', '#ffffff', '#6f5bd0'][i % 5];
		poly(
			g,
			[
				[x - 5.4 * k, y],
				[x + 5.4 * k, y],
				[x + 0.6 * k, y + 13 * k]
			],
			color
		);
		poly(
			g,
			[
				[x - 5.4 * k, y],
				[x - 1 * k, y],
				[x + 0.6 * k, y + 13 * k]
			],
			mix(color, '#1b2730', 0.2)
		);
	});
};
/** A brick wall with a front door, a window with a cat, plants and a lamp. */
const wallWithDoor = (g, v) => {
	const { ctx } = g;
	const { k } = v;
	const foot = v.base - 12 * k;
	ctx.fillStyle = fade(g, 0, foot, ['#f7d3b4', '#f0c19c', '#e2a983']);
	ctx.fillRect(-4, -4, v.w + 8, foot + 8);
	const roll = dice(5);
	const [bw, bh] = [25 * k, 8.4 * k];
	for (let r = 0, y = foot - bh; y > -bh; r++, y -= bh)
		for (let x = -bw * (r % 2 ? 1 : 0.5); x < v.w; x += bw) {
			const t = roll();
			ctx.fillStyle =
				t > 0.82
					? glass('#c9835f', 0.42)
					: t > 0.55
						? glass('#fbe3cb', 0.4)
						: glass('#dd9f78', 0.24);
			ctx.fillRect(x + 0.7, y + 0.7, bw - 1.5, bh - 1.5);
			ctx.fillStyle = glass('#ffffff', 0.16);
			ctx.fillRect(x + 0.7, y + 0.7, bw - 1.5, 1);
		}
	// Shade of a tree that stands behind us.
	for (let i = 0; i < 70; i++) {
		ctx.fillStyle = glass('#8a4a3a', 0.07);
		dot(
			ctx,
			v.w * (0.62 + roll() * 0.5),
			roll() * v.base * 0.62,
			(8 + roll() * 20) * k * 0.7,
			(5 + roll() * 11) * k * 0.7,
			roll() * 3
		);
	}
	const door = { x: v.cx - 64 * k, w: 88 * k, h: 190 * k };
	const top = foot - door.h;
	/** A filled rectangle. */
	const frame = (x, y, w, h, color) => {
		ctx.fillStyle = color;
		ctx.fillRect(x, y, w, h);
	};
	// A round window over the door.
	const mid = door.x + door.w / 2;
	ctx.fillStyle = glass('#7a3a2a', 0.25);
	ctx.beginPath();
	ctx.arc(mid - 5 * k, top + 4 * k, door.w / 2 + 11 * k, Math.PI, 0);
	ctx.fill();
	ctx.fillStyle = '#fffaf1';
	ctx.beginPath();
	ctx.arc(mid, top, door.w / 2 + 10 * k, Math.PI, 0);
	ctx.fill();
	ctx.fillStyle = fade(g, top - 46 * k, top, ['#ffd677', '#fff0bd']);
	ctx.beginPath();
	ctx.arc(mid, top, door.w / 2, Math.PI, 0);
	ctx.fill();
	ctx.strokeStyle = '#fffaf1';
	ctx.lineWidth = 3 * k;
	ctx.beginPath();
	range(5, (i) => {
		const a = Math.PI * (1 + i / 4);
		ctx.moveTo(mid, top);
		ctx.lineTo(mid + Math.cos(a) * door.w * 0.5, top + Math.sin(a) * door.w * 0.5);
	});
	ctx.stroke();
	frame(door.x - 15 * k, top - 2 * k, door.w + 20 * k, door.h + 4 * k, glass('#7a3a2a', 0.25));
	frame(door.x - 10 * k, top - 4 * k, door.w + 20 * k, door.h + 4 * k, '#fffaf1');
	frame(door.x - 10 * k, top - 4 * k, 3.4 * k, door.h + 4 * k, '#e0cfc0');
	ctx.fillStyle = fade(g, top, foot, ['#1f8a8c', '#147076', '#0d565f']);
	ctx.fillRect(door.x, top, door.w, door.h);
	/** One panel of the door, of wood or of glass. */
	const panel = (x, y, w, h, glassy) => {
		frame(x, y, w, h, '#0b4a53');
		frame(x + 2 * k, y + 2 * k, w - 2 * k, h - 2 * k, '#35a3a2');
		ctx.fillStyle = glassy
			? fade(g, y, y + h, ['#ffe7a6', '#bfe0e2', '#7fb9c4'])
			: fade(g, y, y + h, ['#188087', '#11646c']);
		ctx.fillRect(x + 2 * k, y + 2 * k, w - 4 * k, h - 4 * k);
	};
	for (const c of [0, 1]) {
		const x = door.x + (9 + c * 37) * k;
		panel(x, top + 12 * k, 33 * k, 62 * k, true);
		poly(
			g,
			[
				[x + 2 * k, top + 52 * k],
				[x + 31 * k, top + 18 * k],
				[x + 31 * k, top + 30 * k],
				[x + 2 * k, top + 64 * k]
			],
			glass('#ffffff', 0.45)
		);
		panel(x, top + 92 * k, 33 * k, 34 * k);
		panel(x, top + 134 * k, 33 * k, 42 * k);
	}
	frame(door.x + 26 * k, top + 79 * k, 36 * k, 7 * k, '#e9b64a');
	frame(door.x + 26 * k, top + 79 * k, 36 * k, 2.4 * k, '#ffdd8a');
	ctx.fillStyle = '#8f6a1e';
	ctx.fillRect(door.x + 30 * k, top + 82.4 * k, 28 * k, 1.3 * k);
	ctx.fillStyle = '#ffdd8a';
	dot(ctx, door.x + 80 * k, top + 98 * k, 3.4 * k);
	// The step and the pavement.
	ctx.fillStyle = fade(g, foot - 3 * k, v.h, ['#d8c4b4', '#bfa896', '#a08c7e']);
	ctx.fillRect(-4, foot, v.w + 8, v.h);
	frame(door.x - 20 * k, foot - 8 * k, door.w + 40 * k, 6 * k, '#efe2d5');
	frame(door.x - 20 * k, foot - 2 * k, door.w + 40 * k, 7 * k, '#b9a392');
	ctx.strokeStyle = glass('#7d6658', 0.5);
	ctx.lineWidth = 1;
	ctx.beginPath();
	const rows = [0, 12, 30, 56, 92, 140].map((d) => foot + d * k);
	rows.forEach((y, r) => {
		ctx.moveTo(-4, y);
		ctx.lineTo(v.w + 4, y);
		const next = rows[r + 1];
		if (next)
			for (let i = -9; i < 10; i++) {
				const x = v.cx + (i + (r % 2) / 2) * 46 * k;
				ctx.moveTo(v.cx + (x - v.cx) * (1 + r * 0.16), y);
				ctx.lineTo(v.cx + (x - v.cx) * (1 + (r + 1) * 0.16), next);
			}
	});
	ctx.stroke();
	// The window with shutters, flowers and the cat.
	const win = { x: door.x + door.w + 42 * k, y: top + 26 * k, w: 76 * k, h: 82 * k };
	/** A shutter with its slats. */
	const shutter = (x) => {
		frame(x, win.y - 3 * k, 24 * k, win.h + 6 * k, '#11646c');
		for (let i = 0; i < 12; i++)
			frame(x + 3 * k, win.y + (2 + i * 6.7) * k, 18 * k, 2.4 * k, '#2a9294');
	};
	frame(win.x - 30 * k, win.y, win.w + 64 * k, win.h + 9 * k, glass('#7a3a2a', 0.2));
	shutter(win.x - 27 * k);
	shutter(win.x + win.w + 3 * k);
	frame(win.x - 3 * k, win.y - 3 * k, win.w + 6 * k, win.h + 6 * k, '#fffaf1');
	ctx.fillStyle = fade(g, win.y, win.y + win.h, ['#ffe6a8', '#ffd48a']);
	ctx.fillRect(win.x, win.y, win.w, win.h);
	// Curtains, then a cat that looks out.
	ctx.fillStyle = '#fff6ea';
	for (const side of [0, 1]) {
		const x = side ? win.x + win.w : win.x;
		const s = side ? -1 : 1;
		ctx.beginPath();
		ctx.moveTo(x, win.y);
		ctx.lineTo(x + s * 34 * k, win.y);
		ctx.quadraticCurveTo(x + s * 26 * k, win.y + 34 * k, x + s * 8 * k, win.y + 58 * k);
		ctx.lineTo(x, win.y + win.h);
		ctx.fill();
	}
	const [cx, cy] = [win.x + 38 * k, win.y + win.h];
	ctx.fillStyle = '#e88a34';
	ctx.beginPath();
	ctx.moveTo(cx - 13 * k, cy);
	ctx.quadraticCurveTo(cx - 13 * k, cy - 26 * k, cx, cy - 28 * k);
	ctx.quadraticCurveTo(cx + 13 * k, cy - 26 * k, cx + 13 * k, cy);
	ctx.fill();
	dot(ctx, cx, cy - 32 * k, 10 * k, 8.8 * k);
	for (const s of [-1, 1])
		poly(
			g,
			[
				[cx + s * 9.4 * k, cy - 34 * k],
				[cx + s * 8.6 * k, cy - 46 * k],
				[cx + s * 2 * k, cy - 39 * k]
			],
			'#e88a34'
		);
	ctx.fillStyle = '#fff3e2';
	dot(ctx, cx, cy - 28.6 * k, 4.6 * k, 3.4 * k);
	dot(ctx, cx, cy - 12 * k, 5 * k, 10 * k);
	ctx.fillStyle = '#3a2016';
	dot(ctx, cx - 4 * k, cy - 33.4 * k, 1.3 * k, 1.8 * k);
	dot(ctx, cx + 4 * k, cy - 33.4 * k, 1.3 * k, 1.8 * k);
	poly(
		g,
		[
			[cx - 1.3 * k, cy - 30.6 * k],
			[cx + 1.3 * k, cy - 30.6 * k],
			[cx, cy - 29 * k]
		],
		'#c9584a'
	);
	frame(win.x + win.w / 2 - 1.4 * k, win.y, 2.8 * k, win.h * 0.42, '#fffaf1');
	frame(win.x, win.y + win.h * 0.4, win.w, 2.6 * k, '#fffaf1');
	frame(win.x - 5 * k, win.y + win.h + 2 * k, win.w + 10 * k, 15 * k, '#a8593a');
	frame(win.x - 5 * k, win.y + win.h + 2 * k, win.w + 10 * k, 3 * k, '#cf7a52');
	range(17, (i) => {
		const x = win.x + (i / 16) * win.w;
		const y = win.y + win.h + (1 - (i % 3) * 3) * k;
		ctx.fillStyle = i % 2 ? '#3f8a4a' : '#5dab58';
		dot(ctx, x, y + 2 * k, 4.6 * k, 4 * k);
	});
	range(15, (i) => {
		const x = win.x + ((i + 0.5) / 15) * win.w;
		const y = win.y + win.h - (2 + (i % 4) * 2.3) * k;
		ctx.fillStyle = ['#f0453a', '#ff8a70', '#ffd34d'][i % 3];
		dot(ctx, x, y, 3.2 * k, 3 * k);
		ctx.fillStyle = glass('#ffffff', 0.45);
		dot(ctx, x + k, y - k, 1.1 * k);
	});
	// A lamp, a house number and two plants.
	const lx = door.x - 32 * k;
	glow(g, lx, top + 30 * k, 52 * k, [
		[0, glass('#ffe49a', 0.6)],
		[1, glass('#ffe49a', 0)]
	]);
	poly(
		g,
		[
			[lx - 8 * k, top + 18 * k],
			[lx + 8 * k, top + 18 * k],
			[lx + 5.4 * k, top + 42 * k],
			[lx - 5.4 * k, top + 42 * k]
		],
		'#fff0bf'
	);
	poly(
		g,
		[
			[lx - 11 * k, top + 19 * k],
			[lx, top + 7 * k],
			[lx + 11 * k, top + 19 * k]
		],
		'#223038'
	);
	frame(lx - 6 * k, top + 42 * k, 12 * k, 3 * k, '#223038');
	/** A pot with a round bush. */
	const pot = (x, y, s, seed) => {
		poly(
			g,
			[
				[x - 15 * s, y - 27 * s],
				[x + 15 * s, y - 27 * s],
				[x + 11 * s, y],
				[x - 11 * s, y]
			],
			'#b5603c'
		);
		poly(
			g,
			[
				[x + 2 * s, y - 27 * s],
				[x + 15 * s, y - 27 * s],
				[x + 11 * s, y],
				[x + 2 * s, y]
			],
			'#d8835a'
		);
		frame(x - 17 * s, y - 31 * s, 34 * s, 7 * s, '#dd8a60');
		bush(g, x, y - 40 * s, 31 * s, ['#1d5c40', '#2d7d4b', '#52a557', '#97cf68'], seed);
	};
	pot(door.x - 34 * k, foot + 3 * k, k, 2);
	pot(v.cx + 130 * k, foot + 6 * k, k * 1.1, 6);
};

/** Everything other drawings take from here. */
export const STREET = { crowd, gable, startArch, wallWithDoor };
