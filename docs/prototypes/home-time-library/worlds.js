// SPDX-License-Identifier: Apache-2.0
// Two pictures of the Time machine. Numbers: a road with last year on the left, in the dusk, and today
// on the right, in the sun. Power: a hill as high as your power, with the strip that you gained.
import { P } from '$lib/ui/art/places.js';
import {
	clamp,
	dice,
	dot,
	fade,
	fbm,
	field,
	flowers,
	glass,
	grass,
	hill,
	house,
	inside,
	lerp,
	mist,
	mix,
	mountain,
	noise,
	oak,
	poplar,
	range,
	rgb,
	ridged,
	sky,
	soft,
	streaks,
	sun,
	under,
	along,
	waves,
	wood
} from './scenery.js';
import { art, sheets } from './sheets.js';
import { sail } from './waters.js';

const wet = (sport) => sport === 'swim' || sport === 'row';
const NIGHT = ['#22102f', '#341a42', '#4f2a58', '#7a4470'];
const GOLD = ['#8a4a26', '#b9692c', '#e39a3c', '#ffc963'];
const SKY = ['#ff9c58', '#ffb86a', '#ffd68f', '#ffecc2'];

/** The far mountains that both pictures share. */
const behind = (g, { w, hz, size, count = 7, high = 110, seed = 4 }) => {
	const roll = dice(seed);
	const many = Math.round(count * Math.max(1, w / 560));
	range(many, (i) => {
		const tall = high * size * (0.5 + roll() * 0.6);
		mountain(g, {
			x: ((i + 0.5) / many + (roll() - 0.5) * 0.08) * w,
			top: hz - tall,
			base: hz + 24 * size,
			left: tall * 1.35,
			right: tall * 1.45,
			seed: seed + i * 5,
			tones: ['#c9776a', '#dd8c6c', '#f0ab78', '#fbc78e'],
			snow: ['#eeb594', '#fff2dc'],
			line: 0.36,
			fog: '#ffd9a0',
			mist: 0.8
		});
	});
};
/** The road of the numbers: where its middle is at a height, and how wide it is there. */
export const border = (v) => {
	const t = (y) => clamp((y - v.top) / (v.h - v.top));
	return {
		x: (y) =>
			v.w *
			(0.42 + 0.045 * Math.sin(t(y) * 8.2 + 0.7) * (1.3 - 0.5 * t(y)) + 0.05 * (1 - t(y)) ** 6),
		wide: (y) => lerp(4, 30, t(y) ** 1.15) * v.size
	};
};
/** Last year and today, side by side. `v.top` is the first hill and `v.row` the height of one number. */
export const paintNumbers = (v, sport) => {
	const { w, h, top, row, n, size } = v;
	const water = wet(sport);
	const s = sheets(v, 1);
	const g = s.next(0);
	const { ctx } = g;
	sky(g, w, top + 20, SKY);
	sun(g, w * 0.78, top - 74 * size, 27 * size, '#fffbe6', '#ffeaa4');
	streaks(g, w, 30, top - 50 * size, '#fff3d6', 6, 8);
	behind(g, { w, hz: top + 4, size, high: 96 });
	mist(g, top + 2, 22 * size, '#ffe0ae', 0.6);
	const lines = range(n + 1, (i) => {
		const own = waves(40 + i * 3, [
			[(i ? 8 : 9) * size, 210 * size],
			[3 * size, 74 * size]
		]);
		return (x) => top + i * row + own(x);
	});
	const way = border(v);
	const roll = dice(sport.length + 11);
	/* ---- today, in the sun ---- */
	const sunny = water
		? [
				['#9fe0dc', '#5dbac4'],
				['#82d2d4', '#48a8ba'],
				['#6fc6cd', '#3b98b0']
			]
		: [
				['#ffd27a', '#f4a94f'],
				['#fbbd62', '#ea9443'],
				['#ffc96c', '#ee9d49']
			];
	lines.forEach((y, i) => {
		hill(g, {
			y,
			colors: sunny[i % 3],
			foot: h + 4,
			edge: water ? '#effffb' : '#fff0b4',
			deep: row * 0.8,
			seed: i + 2,
			spots: 8
		});
		const y0 = (u) => y(w * u);
		if (water) {
			range(26, () => {
				const u = roll();
				const down = roll() ** 1.4 * row * 0.9;
				ctx.fillStyle = glass(roll() > 0.4 ? '#ffffff' : '#2a8aa6', 0.3 + roll() * 0.25);
				dot(ctx, w * u, y0(u) + 6 + down, (4 + roll() * 9) * size, (0.7 + roll() * 0.8) * size);
			});
			if (i === 1 || i === 4)
				sail(
					g,
					w * (i === 1 ? 0.68 : 0.6),
					y0(i === 1 ? 0.68 : 0.6) + 8 * size,
					(26 + i * 4) * size
				);
			if (i === 2)
				[0.58, 0.64].forEach((u, j) =>
					art(
						g,
						w * u,
						y0(u) + 14 * size,
						(0.42 + j * 0.06) * size,
						P.duck(...(j ? ['#8a6a4c', '#c6a27c'] : []))
					)
				);
			return;
		}
		const part = (u0, u1, colors) =>
			field(g, {
				y,
				u0: w * u0,
				u1: w * u1,
				t0: 0.1,
				t1: 0.74,
				deep: row * 0.95,
				mid: w * 0.5,
				open: 0.22,
				colors,
				rows: 9,
				lean: 0.1,
				line: size
			});
		const kind = i % 7;
		if (kind === 0) {
			part(0.62, 0.74, ['#ffe08c', '#f0b355']);
			house(g, w * 0.535, y0(0.535) + 13 * size, 18 * size, { roof: '#d85d43', dark: '#a8432f' });
			[0.5, 0.605, 0.625].forEach((u, j) =>
				poplar(
					g,
					w * u,
					y0(u) + 12 * size,
					(24 + j * 4) * size,
					['#3f5f3f', '#5d7d44', '#8b9f4c', '#c3c562'],
					undefined,
					j,
					0.1
				)
			);
		} else if (kind === 1) {
			part(0.63, 0.72, ['#a8bd5c', '#8aa34b']);
			[0.53, 0.58].forEach((u, j) =>
				oak(g, w * u, y0(u) + (15 + j * 4) * size, (26 + j * 5) * size, GOLD, undefined, j + 1)
			);
		} else if (kind === 2) {
			part(0.5, 0.74, ['#ffe391', '#edb04e']);
			[0.57, 0.66, 0.71].forEach((u, j) => {
				const [x, yy, r] = [w * u, y0(u) + (18 + (j % 2) * 8) * size, 6.4 * size];
				ctx.fillStyle = glass('#5a2c20', 0.25);
				dot(ctx, x - 3, yy, r * 1.5, r * 0.34);
				ctx.fillStyle = '#d98f34';
				ctx.beginPath();
				ctx.roundRect(x - r * 1.3, yy - r * 1.9, r * 2.2, r * 1.9, r * 0.8);
				ctx.fill();
				ctx.fillStyle = '#ffd778';
				dot(ctx, x + r * 0.8, yy - r * 0.96, r * 0.72, r * 0.95);
				ctx.strokeStyle = '#c98433';
				ctx.lineWidth = 0.9 * size;
				ctx.beginPath();
				ctx.ellipse(x + r * 0.8, yy - r * 0.96, r * 0.36, r * 0.5, 0, 0, 7);
				ctx.stroke();
			});
		} else if (kind === 3) {
			[
				[0.55, 1],
				[0.63, -1],
				[0.7, 1]
			].forEach(([u, flip], j) =>
				art(g, w * u, y0(u) + (19 + (j % 2) * 7) * size, 0.46 * size * flip, P.cow())
			);
		} else if (kind === 4) {
			part(0.5, 0.7, ['#e9a04d', '#cf7f3b']);
			[0.735, 0.77].forEach((u, j) =>
				poplar(
					g,
					w * u,
					y0(u) + 22 * size,
					(40 + j * 8) * size,
					['#4d4f35', '#70713c', '#a59647', '#dcbd5d'],
					undefined,
					j + 3,
					0.1
				)
			);
		} else if (kind === 5) oak(g, w * 0.66, y0(0.66) + 26 * size, 50 * size, GOLD, undefined, 7);
		else
			flowers(
				g,
				range(34, () => {
					const u = 0.52 + roll() * 0.26;
					return [w * u, y0(u) + (12 + roll() * 24) * size, (6 + roll() * 8) * size];
				}).sort((a, b) => a[1] - b[1]),
				{ petals: ['#e23b30', '#ff5a3a'], stem: '#8a7a35', size: 2.6 * size }
			);
		grass(g, {
			a: w * 0.46,
			b: w * 0.8,
			y: (x) => y(x) + row * 0.55,
			low: 2,
			high: 7 * size,
			colors: ['#e0913f', '#ffe08c'],
			count: 50,
			seed: i,
			wide: 0.7
		});
	});
	/* ---- last year, in the dusk ---- */
	const shape = new Path2D();
	shape.moveTo(-4, top - 40 * size);
	shape.lineTo(way.x(top), top - 40 * size);
	for (let y = top - 6 * size; y <= h + 6; y += 4) shape.lineTo(way.x(y), y);
	shape.lineTo(-4, h + 6);
	shape.closePath();
	const dusk = water
		? [
				['#3d4a86', '#27306a'],
				['#33407a', '#1f275c'],
				['#39467f', '#232c62']
			]
		: [
				['#5c3560', '#3d2149'],
				['#4d2b55', '#321a3f'],
				['#563159', '#391e45']
			];
	inside(g, shape, () => {
		lines.forEach((y, i) => {
			hill(g, {
				y,
				colors: dusk[i % 3],
				foot: h + 4,
				edge: water ? '#8f9bd6' : '#a8647f',
				deep: row * 0.8,
				seed: i + 31,
				spots: 7
			});
			if (water) {
				range(20, () => {
					const u = roll() * 0.5;
					ctx.fillStyle = glass(roll() > 0.4 ? '#aab4ea' : '#161c4a', 0.24 + roll() * 0.2);
					dot(
						ctx,
						w * u,
						y(w * u) + 6 + roll() ** 1.4 * row * 0.9,
						(4 + roll() * 9) * size,
						(0.7 + roll() * 0.8) * size
					);
				});
				return;
			}
			wood(g, {
				y: (x) => y(x) + 8 * size,
				a: w * 0.19,
				b: w * 0.45,
				gap: 15 * size,
				low: (13 + i) * size,
				high: (24 + i * 2.4) * size,
				tones: NIGHT,
				seed: i * 3 + 2,
				deep: row * 0.5,
				free: (x) => x < way.x(y(x) + 20) - way.wide(y(x) + 20) - 8 * size && roll() > 0.3
			});
			if (i === 1 || i === 4) {
				const x = w * (i === 1 ? 0.26 : 0.225);
				house(g, x, y(x) + 22 * size, 19 * size, {
					wall: '#7a5076',
					side: '#4b2b55',
					roof: '#3a1f47',
					dark: '#291337',
					pane: '#ffd977'
				});
			}
		});
	});
	/* ---- between them: a road, or a line of buoys ---- */
	if (water) {
		for (let y = lines[0](way.x(top)); y < h + 20;) {
			const r = way.wide(y) * 0.24 + 1.4 * size;
			const x = way.x(y);
			ctx.fillStyle = glass('#0e1a48', 0.3);
			dot(ctx, x - r * 0.3, y + r * 0.7, r * 1.35, r * 0.4);
			ctx.fillStyle = '#d9472f';
			dot(ctx, x, y, r, r * 0.86);
			ctx.fillStyle = '#ff7a4d';
			dot(ctx, x + r * 0.22, y - r * 0.18, r * 0.66, r * 0.52);
			ctx.fillStyle = glass('#ffffff', 0.7);
			dot(ctx, x + r * 0.36, y - r * 0.4, r * 0.2, r * 0.13);
			y += r * 3.1;
		}
	} else {
		const ribbon = (from, to, color) => {
			const p = new Path2D();
			const start = lines[0](way.x(top)) - 1;
			p.moveTo(way.x(start) + from * way.wide(start), start);
			for (let y = start; y <= h + 6; y += 3) p.lineTo(way.x(y) + from * way.wide(y), y);
			for (let y = h + 6; y >= start; y -= 3) p.lineTo(way.x(y) + to * way.wide(y), y);
			p.closePath();
			ctx.fillStyle = color;
			ctx.fill(p);
			return p;
		};
		ribbon(-0.72, 0.72, glass('#2a1230', 0.22));
		const all = ribbon(-0.6, 0.6, '#8b7083');
		inside(g, all, () => {
			// The road dips behind every hill and comes into the light on top of the next.
			for (const y of lines.slice(1)) {
				const at = y(w * 0.43);
				ctx.fillStyle = fade(g, at - row * 0.42, at, [glass('#3a2142', 0), glass('#3a2142', 0.55)]);
				ctx.fillRect(w * 0.25, at - row * 0.42, w * 0.4, row * 0.42);
				ctx.fillStyle = fade(g, at, at + row * 0.4, [glass('#ffe2bf', 0.5), glass('#ffe2bf', 0)]);
				ctx.fillRect(w * 0.25, at, w * 0.4, row * 0.4);
			}
		});
		ribbon(-0.52, -0.46, '#fff3dd');
		ribbon(0.46, 0.52, '#fff3dd');
		for (let y = top + 8; y < h;) {
			const long = way.wide(y) * 0.5 + 2;
			const p = new Path2D();
			const q = way.wide(y) * 0.032 + 0.3;
			p.moveTo(way.x(y) - q, y);
			p.lineTo(way.x(y) + q, y);
			p.lineTo(way.x(y + long) + q, y + long);
			p.lineTo(way.x(y + long) - q, y + long);
			ctx.fillStyle = '#fff3dd';
			ctx.fill(p);
			y += long * 2.1;
		}
	}
	return {
		v,
		list: s.list,
		road: 1,
		ink: '#4a1626',
		floor: water ? '#232c62' : '#391e45',
		line: lines[0],
		way
	};
};

/** The side of a hill under any line, with gullies that run down. Worked out pixel by pixel. */
const flank = (g, { line, foot, tones, fog, seed = 3, size }) => {
	const { ctx, q } = g;
	const top = Math.min(...range(60, (i) => line((g.w * i) / 59)));
	const [W, H] = [Math.ceil(g.w * q), Math.ceil((foot - top) * q)];
	const made = new ImageData(W, H);
	const [deep, shade, mid, light] = tones.map(rgb);
	const haze = rgb(fog);
	for (let X = 0; X < W; X++) {
		const x = X / q;
		const y0 = line(x);
		for (let Y = Math.max(0, Math.floor((y0 - top) * q)); Y < H; Y++) {
			const y = top + Y / q;
			const v = clamp((y - y0) / (foot - y0));
			const a =
				(x / size) * 0.017 + (noise((x / size) * 0.009 + 4, v * 3.6, seed) - 0.5) * 1.5 - v * 0.5;
			const slope = ridged(a + 0.16, v * 1.5, seed + 2) - ridged(a - 0.16, v * 1.5, seed + 2);
			const l =
				-slope * 1.9 +
				(fbm((x / size) * 0.03, (y / size) * 0.05, seed + 5, 3) - 0.5) * 0.9 +
				0.1 -
				v * 0.4;
			const [s1, s2, s3] = [soft(-0.6, -0.48, l), soft(-0.1, 0.02, l), soft(0.42, 0.54, l)];
			const i = (Y * W + X) * 4;
			const far = 0.55 * v ** 2;
			for (let c = 0; c < 3; c++)
				made.data[i + c] = lerp(
					lerp(lerp(lerp(deep[c], shade[c], s1), mid[c], s2), light[c], s3),
					haze[c],
					far
				);
			made.data[i + 3] = 255;
		}
	}
	const sheet = new OffscreenCanvas(W, H);
	sheet.getContext('2d').putImageData(made, 0, 0);
	inside(g, under(line, 0, g.w, foot, 2), () => ctx.drawImage(sheet, 0, top, g.w, H / q));
};
/** Power: `v.now` and `v.then` give the height of both lines at a place. */
export const paintPower = (v, sport) => {
	const { w, h, size } = v;
	const water = wet(sport);
	const s = sheets(v, 1);
	let g = s.next(0);
	const hz = h - 128 * size;
	if (water) sky(g, w, hz + 20, ['#4fb3c9', '#8fd3d6', '#d3eede', '#fff3d2']);
	else sky(g, w, hz + 20, SKY);
	sun(g, w * 0.8, v.sky + 52 * size, 25 * size, '#fffbe6', water ? '#fff6cf' : '#ffeaa4');
	streaks(g, w, v.sky, hz - 90 * size, '#fffaf0', 8, 8);
	if (water) {
		const far = ['#6fa9b8', '#84bbc2', '#a5d0cb', '#cbe5d6'];
		range(6, (i) =>
			mountain(g, {
				x: (0.3 + i * 0.15) * w,
				top: hz - (46 + ((i * 37) % 50)) * size,
				base: hz + 20,
				left: 110 * size,
				right: 120 * size,
				seed: 5 + i,
				tones: far,
				fog: '#e6f4e2',
				mist: 0.8,
				steep: 1
			})
		);
	} else {
		behind(g, { w, hz, size, high: 120, seed: 9 });
		art(g, w * 0.55, v.sky + 62 * size, 0.62 * size, P.hotAir());
	}
	// What you gained: a strip of ripe corn, or of light water.
	const strip = water ? ['#e9fffb', '#9fe3de', '#62c4cc'] : ['#ffe48f', '#ffc24d', '#f3a236'];
	hill(g, { y: v.now, colors: strip, foot: h, deep: 30 * size, spots: 0 });
	if (!water) {
		grass(g, {
			a: 0,
			b: w,
			y: (x) => lerp(v.now(x), v.then(x), 0.25) + 4,
			low: 4 * size,
			high: 9 * size,
			colors: ['#ffe9a3', '#e8a034', '#fff3c4'],
			count: w * 1.5,
			seed: 3,
			wide: 0.9
		});
		flank(g, {
			line: v.then,
			foot: h - 30 * size,
			tones: ['#6a2436', '#8f3540', '#c2563f', '#e88a50'],
			fog: '#5b2140',
			size
		});
	} else {
		hill(g, {
			y: v.then,
			colors: ['#3fa9bb', '#1f7d9c', '#115a7e', '#0b3c5f'],
			foot: h,
			deep: 110 * size,
			edge: '#d8fbf6',
			spots: 16,
			seed: 4
		});
		const roll = dice(14);
		range(Math.round(w / 2.6), () => {
			const x = roll() * w;
			const y = lerp(v.then(x) + 8, h, roll());
			g.ctx.fillStyle = glass(roll() > 0.45 ? '#b8f1ee' : '#0b3c5f', 0.16 + roll() * 0.2);
			dot(g.ctx, x, y, (5 + roll() * 16) * size, (0.7 + roll() * 1.1) * size, 0.06);
		});
	}
	const edge = (y, color, wide) => {
		g.ctx.strokeStyle = color;
		g.ctx.lineWidth = wide;
		g.ctx.lineJoin = 'round';
		g.ctx.stroke(along(y, -4, w + 4, 2));
	};
	edge(v.then, water ? glass('#ffffff', 0.55) : glass('#5b1a30', 0.55), 1.6);
	if (!water) {
		// The path on top of today's hill.
		edge((x) => v.now(x) + 1.5 * size, '#a86f4a', 8 * size);
		edge((x) => v.now(x) + 0.6 * size, '#ffeccb', 5.6 * size);
	} else edge(v.now, '#ffffff', 2.6 * size);
	s.road = s.list.length;
	g = s.next(1);
	if (sport === 'swim') {
		// The water lies over the swimmer, so you see him through it.
		const p = under((x) => v.now(x) + 1, -4, w + 4, h);
		g.ctx.fillStyle = glass('#62c4cc', 0.34);
		g.ctx.fill(p);
	}
	if (water) return { v, list: s.list, road: s.road, ink: '#06333f', floor: '#0b3c5f' };
	// Dark woods at the foot of the hill.
	const low = waves(33, [
		[9 * size, 180 * size],
		[4 * size, 60 * size]
	]);
	[
		[104, '#7c2c42', ['#4b1830', '#64233a', '#8d3a46', '#b9583f'], 22, 40],
		[74, '#531c38', ['#34102a', '#471a34', '#682a40', '#8d3f45'], 30, 54],
		[44, '#391233', ['#220a20', '#31102a', '#491c38', '#64293f'], 36, 60]
	].forEach(([up, color, tones, a, b], i) => {
		const y = (x) => h - up * size + low(x + i * 300) * (1 - i * 0.2);
		wood(g, {
			y,
			gap: (11 + i * 4) * size,
			low: a * size,
			high: b * size,
			tones,
			seed: i + 4,
			deep: 10 * size
		});
		hill(g, {
			y: (x) => y(x) + 8 * size,
			colors: [color, mix(color, '#2a0d28', 0.5)],
			foot: h + 4,
			spots: 0,
			deep: 40 * size
		});
	});
	g.ctx.fillStyle = fade(g, h - 40 * size, h, [glass('#2a0d28', 0), '#2a0d28']);
	g.ctx.fillRect(0, h - 40 * size, w, 44 * size);
	return { v, list: s.list, road: s.road, ink: '#4a1626', floor: '#2a0d28' };
};
