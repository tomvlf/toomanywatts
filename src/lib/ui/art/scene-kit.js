// SPDX-License-Identifier: Apache-2.0
// The brushes for the landscapes of Home, the Time machine and the Library: mountains, hills, trees,
// fields, grass, roads and water on a canvas. Every brush takes `g`: the canvas to paint on (`ctx`),
// its sharpness (`q`, canvas pixels per pixel) and the side of the sun (1 right, -1 left).
const TAU = 2 * Math.PI;
/** Keeps a number between two limits. */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** The value at the share `t` of the way from `a` to `b`. */
const lerp = (a, b, t) => a + (b - a) * t;
/** From 0 to 1 between two values, with a soft start and end. */
const ease = (a, b, v) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
/** A list of `count` things, each made from its number. */
const range = (count, make) => Array.from({ length: Math.max(0, count) }, (_, i) => make(i));
/** Numbers from 0 to 1 that look random and are the same every time. */
const dice = (seed) => {
	let s = Math.imul(seed + 11, 2654435761) >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};
const seen = new Map();
/** The red, green and blue of a color such as #ff8800. */
const rgb = (hex) => {
	let c = seen.get(hex);
	if (!c) {
		const v = parseInt(hex.slice(1), 16);
		c = [v >> 16, (v >> 8) & 255, v & 255];
		seen.set(hex, c);
	}
	return c;
};
/** The color between two colors. */
const mix = (a, b, t) => {
	const [x, y] = [rgb(a), rgb(b)];
	const v = x.map((c, i) => Math.round(lerp(c, y[i], clamp(t))));
	return `#${((1 << 24) | (v[0] << 16) | (v[1] << 8) | v[2]).toString(16).slice(1)}`;
};
/** A color you can see through. */
const glass = (hex, a) => `rgb(${rgb(hex).join(' ')}/${a})`;

/* ---- noise ---- */
/** A table of numbers from 0 to 1, because the mountains look up millions of them. */
const TABLE = (() => {
	const roll = dice(77);
	return Float32Array.from({ length: 65536 }, roll);
})();
/** Soft noise from 0 to 1. */
const noise = (x, y, s = 0) => {
	const i = Math.floor(x);
	const j = Math.floor(y);
	let f = x - i;
	let h = y - j;
	f = f * f * (3 - 2 * f);
	h = h * h * (3 - 2 * h);
	const a = (i + s * 57) & 255;
	const b = (a + 1) & 255;
	const c = ((j + s * 131) & 255) << 8;
	const d = ((j + s * 131 + 1) & 255) << 8;
	const top = TABLE[a | c] + (TABLE[b | c] - TABLE[a | c]) * f;
	return top + (TABLE[a | d] + (TABLE[b | d] - TABLE[a | d]) * f - top) * h;
};
/** Soft noise in layers, each finer and weaker than the one before, from 0 to 1. */
const fbm = (x, y, s = 0, steps = 4) => {
	let sum = 0;
	let size = 1;
	let all = 0;
	for (let i = 0; i < steps; i++) {
		sum += size * noise(x, y, s + i * 17);
		all += size;
		x *= 2.03;
		y *= 2.03;
		size *= 0.5;
	}
	return sum / all;
};
/** Sharp ridges: 1 on a ridge, 0 in a gully. */
const ridged = (x, y, s) => {
	let sum = 0;
	let size = 1;
	let all = 0;
	for (let i = 0; i < 3; i++) {
		sum += size * (1 - Math.abs(2 * noise(x, y, s + i * 13) - 1));
		all += size;
		x *= 2.1;
		y *= 1.9;
		size *= 0.52;
	}
	return sum / all;
};
/** A line that waves: `parts` holds [height, length] pairs in pixels. */
const waves = (seed, parts) => {
	const roll = dice(seed);
	const own = parts.map(([high, long]) => [high, long, roll() * 500]);
	return (x) =>
		own.reduce(
			(sum, [high, long, from], i) => sum + high * (2 * noise((x + from) / long, i, seed) - 1),
			0
		);
};

/* ---- shapes ---- */
/** The outline of everything under a line, down to `foot`. */
const under = (y, a, b, foot, step = 3) => {
	const p = new Path2D();
	p.moveTo(a, foot);
	for (let x = a; x < b; x += step) p.lineTo(x, y(x));
	p.lineTo(b, y(b));
	p.lineTo(b, foot);
	p.closePath();
	return p;
};
/** The points of a line `y` from `a` to `b`, one every `step` pixels. */
const along = (y, a, b, step = 3) => {
	const p = new Path2D();
	p.moveTo(a, y(a));
	for (let x = a + step; x < b; x += step) p.lineTo(x, y(x));
	p.lineTo(b, y(b));
	return p;
};
/** A gradient from top to bottom: colors, or [share, color] pairs. */
const fade = ({ ctx }, y0, y1, colors) => {
	const made = ctx.createLinearGradient(0, y0, 0, y1);
	colors.forEach((c, i) =>
		Array.isArray(c) ? made.addColorStop(c[0], c[1]) : made.addColorStop(i / (colors.length - 1), c)
	);
	return made;
};
/** A round light that fades out. */
const glow = ({ ctx }, x, y, r, colors) => {
	const made = ctx.createRadialGradient(x, y, 0, x, y, r);
	for (const [share, color] of colors) made.addColorStop(share, color);
	ctx.fillStyle = made;
	ctx.fillRect(x - r, y - r, r * 2, r * 2);
};
/** A filled oval. */
const dot = (ctx, x, y, rx, ry = rx, turn = 0) => {
	ctx.beginPath();
	ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU);
	ctx.fill();
};
/** Fills the shape between these points. */
const shape = (ctx, points, color) => {
	ctx.fillStyle = color;
	ctx.beginPath();
	points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
	ctx.closePath();
	ctx.fill();
};
/** The same, with the tools of a picture. */
const poly = (g, points, color) => shape(g.ctx, points, color);
/** Paints with everything outside a shape left alone. */
const inside = ({ ctx }, path, paint) => {
	ctx.save();
	ctx.clip(path);
	paint();
	ctx.restore();
};

/* ---- the sky ---- */
const sky = (g, w, foot, colors) => {
	g.ctx.fillStyle = fade(g, 0, foot, colors);
	g.ctx.fillRect(-2, -2, w + 4, foot + 4);
};
/** A sun with a wide soft light around it. */
const sun = (g, x, y, r, color, halo) => {
	glow(g, x, y, r * 6, [
		[0, glass(halo, 0.75)],
		[0.25, glass(halo, 0.34)],
		[0.6, glass(halo, 0.1)],
		[1, glass(halo, 0)]
	]);
	g.ctx.fillStyle = color;
	dot(g.ctx, x, y, r);
};
/** A heaped cloud: a flat foot, round heads, light on the side of the sun. */
const cloud = (g, x, y, size, light, dark, seed = 1) => {
	const { ctx } = g;
	const roll = dice(seed);
	const puffs = range(9, (i) => {
		const u = (i + 0.5) / 9 - 0.5;
		const r = size * (0.13 + 0.15 * (1 - Math.abs(u) * 2) ** 0.8) * (0.8 + roll() * 0.45);
		return [x + u * size * 1.25, y - r * 0.62, r];
	});
	const body = new Path2D();
	for (const [px, py, r] of puffs) {
		body.moveTo(px + r, py);
		body.arc(px, py, r, 0, TAU);
	}
	ctx.save();
	// The foot is flat.
	ctx.beginPath();
	ctx.rect(x - size, y - size, size * 2, size);
	ctx.clip();
	ctx.fillStyle = fade(g, y - size * 0.42, y, [light, mix(light, dark, 0.35), dark]);
	ctx.fill(body);
	ctx.clip(body);
	ctx.fillStyle = glass(light, 0.9);
	for (const [px, py, r] of puffs) dot(ctx, px + r * 0.2 * g.sun, py - r * 0.34, r * 0.8);
	ctx.fillStyle = glass(dark, 0.5);
	for (const [px, py, r] of puffs)
		dot(ctx, px - r * 0.2 * g.sun, py + r * 0.52, r * 0.72, r * 0.34);
	ctx.restore();
};
/** Long thin clouds of the evening. */
const streaks = (g, w, y0, y1, color, seed, count = 9) => {
	const roll = dice(seed);
	for (let i = 0; i < count; i++) {
		const [x, y, long] = [roll() * w, lerp(y0, y1, roll()), (0.16 + roll() * 0.34) * w];
		const high = 1.6 + roll() * 3.4;
		g.ctx.fillStyle = glass(color, 0.25 + roll() * 0.4);
		dot(g.ctx, x, y, long / 2, high);
		dot(g.ctx, x + long * 0.16, y - high, long * 0.27, high * 0.8);
	}
};
/** A few birds far away. */
const birds = ({ ctx }, list, color, size = 1) => {
	ctx.strokeStyle = color;
	ctx.lineWidth = 1.5 * size;
	ctx.lineCap = 'round';
	ctx.beginPath();
	for (const [x, y] of list) {
		ctx.moveTo(x - 7 * size, y - 2 * size);
		ctx.quadraticCurveTo(x - 3 * size, y - 4.5 * size, x, y);
		ctx.quadraticCurveTo(x + 3.5 * size, y - 5 * size, x + 7.5 * size, y - 3 * size);
	}
	ctx.stroke();
};

/* ---- mountains ---- */
const soft = (a, b, v) => {
	const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
	return t * t * (3 - 2 * t);
};
/**
 * One mountain, worked out pixel by pixel: gullies run down from the top, one side lies in the light,
 * snow stays high up and mist hangs at the foot. `tones` go from dark to light.
 */
const mountain = (
	g,
	{
		x,
		top,
		base,
		left,
		right,
		seed = 1,
		tones,
		snow,
		line = 0.3,
		fog,
		mist = 0.55,
		rough = 1,
		steep = 0.86
	}
) => {
	const { ctx, q } = g;
	const high = base - top;
	const from = Math.max(g.x0 ?? -4, x - left);
	const to = Math.min(g.x1 ?? g.w + 4, x + right);
	if (to <= from || high <= 2) return;
	const up = high * 0.07 * rough;
	const [W, H] = [Math.ceil((to - from) * q), Math.ceil((high + up) * q)];
	const made = new ImageData(W, H);
	const { data } = made;
	const [deep, shade, mid, light] = tones.map(rgb);
	const [cold, white] = (snow ?? ['#000000', '#000000']).map(rgb);
	const haze = rgb(fog);
	const half = (left + right) / 2;
	const wild = 64 / Math.max(40, high);
	for (let X = 0; X < W; X++) {
		const px = from + X / q;
		const t = Math.abs(px - x) / (px < x ? left : right);
		if (t >= 1) continue;
		const bumps =
			(fbm(px * 0.05 * wild, seed * 3.7, seed, 5) - 0.5) *
			0.34 *
			rough *
			Math.sin(Math.min(1, t * 1.15 + 0.04) * Math.PI);
		const line0 = top + high * (t ** steep + bumps);
		for (let Y = Math.max(0, Math.floor((line0 - top + up) * q) - 1); Y < H; Y++) {
			const y = top - up + Y / q;
			const cover = clamp((y - line0) * q + 0.5);
			if (!cover) continue;
			const v = clamp((y - top) / high);
			const u = (px - x) / ((v * 0.95 + 0.14) * half);
			const warp = (noise(u * 2.6 + 9, v * 5, seed + 1) - 0.5) * 1.5;
			const a = u * 4.2 + warp;
			const slope = ridged(a + 0.16, v * 1.8, seed + 2) - ridged(a - 0.16, v * 1.8, seed + 2);
			const main = (u - (noise(v * 3.4, 2, seed + 3) - 0.5) * 0.9 * (0.25 + v)) * g.sun;
			const grain = (noise(px * 0.16 * wild * 2, y * 0.3 * wild * 2, seed + 5) - 0.5) * 0.32;
			const l = clamp(main * 2.4, -0.62, 0.62) - slope * g.sun * 1.5 + grain;
			const s1 = soft(-0.72, -0.6, l);
			const s2 = soft(-0.1, 0.02, l);
			const s3 = soft(0.5, 0.62, l);
			const edge = line * (0.55 + 1.05 * noise(u * 7 + 3, v * 4, seed + 6)) + l * 0.05;
			const snowy = snow ? 1 - soft(edge - 0.012, edge + 0.012, v) : 0;
			const sun = soft(-0.16, -0.04, l);
			const far = mist * v ** 1.7;
			const i = (Y * W + X) * 4;
			for (let c = 0; c < 3; c++) {
				let k = lerp(lerp(lerp(deep[c], shade[c], s1), mid[c], s2), light[c], s3);
				if (snowy) k = lerp(k, lerp(cold[c], white[c], sun), snowy);
				data[i + c] = lerp(k, haze[c], far);
			}
			data[i + 3] = cover * 255;
		}
	}
	const sheet = new OffscreenCanvas(W, H);
	sheet.getContext('2d').putImageData(made, 0, 0);
	ctx.drawImage(sheet, from, top - up, W / q, H / q);
};

/* ---- hills ---- */
/** A hill: lighter at its top, with a bright edge and soft spots of light and shade. */
const hill = (
	g,
	{ y, colors, foot, a = -4, b = g.w + 4, edge, seed = 1, spots = 12, deep = 90 }
) => {
	const { ctx } = g;
	const path = under(y, a, b, foot);
	const highest = Math.min(...range(40, (i) => y(lerp(a, b, i / 39))));
	ctx.fillStyle = fade(g, highest, Math.min(foot, highest + deep * 2.2), colors);
	ctx.fill(path);
	inside(g, path, () => {
		const roll = dice(seed + 70);
		for (let i = 0; i < spots; i++) {
			const px = lerp(a, b, roll());
			const size = deep * (0.5 + roll());
			ctx.fillStyle = glass(i % 2 ? colors[0] : colors.at(-1), 0.16);
			dot(ctx, px, y(px) + deep * (0.15 + roll()), size, size * 0.2, -0.06 + roll() * 0.12);
		}
		if (edge) {
			ctx.strokeStyle = edge;
			ctx.lineWidth = 2.6;
			ctx.globalAlpha = 0.75;
			ctx.stroke(along(y, a, b));
			ctx.globalAlpha = 1;
		}
	});
	return path;
};
/**
 * A field that lies on a hill, in perspective: `u0` to `u1` along the top of the hill, `t0` to `t1` down
 * from it, over `deep` pixels. The rows come together behind the top.
 */
const field = (
	g,
	{
		y,
		u0,
		u1,
		t0 = 0.05,
		t1 = 0.6,
		deep,
		mid = g.w / 2,
		open = 0.7,
		colors,
		rows = 8,
		lean = 0,
		line = 1
	}
) => {
	const { ctx } = g;
	/** A place on the field: `u` across it, and `t` from the far edge to the near one. */
	const at = (u, t) => {
		const x = mid + (u - mid) * (1 + t * open) + lean * t * deep;
		return [x, y(mid + (u - mid) * (1 + t * 0.1)) + deep * t ** 1.25];
	};
	const edge = [
		...range(13, (i) => at(lerp(u0, u1, i / 12), t0)),
		...range(13, (i) => at(lerp(u1, u0, i / 12), t1))
	];
	shape(ctx, edge, colors[0]);
	ctx.strokeStyle = colors[1];
	ctx.lineWidth = line;
	ctx.beginPath();
	for (let r = 1; r < rows; r++) {
		const u = lerp(u0, u1, r / rows);
		ctx.moveTo(...at(u, t0));
		for (let i = 1; i <= 5; i++) ctx.lineTo(...at(u, lerp(t0, t1, i / 5)));
	}
	ctx.stroke();
	return at;
};
/** A hedge: a row of round bushes along a line of points. */
const hedge = (g, points, size, tones, seed = 3) => {
	const roll = dice(seed);
	for (let i = 1; i < points.length; i++) {
		const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
		const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (size * 0.75)));
		for (let s = 0; s < steps; s++) {
			const [x, y] = [lerp(x0, x1, s / steps), lerp(y0, y1, s / steps)];
			const r = size * (0.55 + roll() * 0.4);
			g.ctx.fillStyle = tones[0];
			dot(g.ctx, x, y - r * 0.5, r, r * 0.8);
			g.ctx.fillStyle = tones[2] ?? tones[1];
			dot(g.ctx, x + r * 0.18 * g.sun, y - r * 0.78, r * 0.62, r * 0.42);
		}
	}
};
/** Mist that lies in a valley. */
const mist = (g, y, high, color, share = 0.7) => {
	g.ctx.fillStyle = fade(g, y - high, y + high, [
		glass(color, 0),
		glass(color, share),
		glass(color, 0)
	]);
	g.ctx.fillRect(-4, y - high, g.w + 8, high * 2);
};

/* ---- trees ---- */
/** The shadow that a thing of this width throws on the ground, away from the sun. */
const shadow = (g, x, y, wide, color = '#1c1030', share = 0.2) => {
	g.ctx.fillStyle = glass(color, share);
	dot(g.ctx, x - wide * 0.42 * g.sun, y, wide, Math.max(1, wide * 0.13));
};
/** The crown of a tree: four layers of leaves, each smaller, lighter and closer to the sun. */
const crown = (g, x, y, rx, ry, tones, roll, many = 1) => {
	const { ctx, sun: s } = g;
	tones.forEach((color, n) => {
		const size = 1 - n * 0.17;
		const count = Math.round([15, 13, 11, 8][n] * many);
		ctx.fillStyle = color;
		ctx.beginPath();
		for (let i = 0; i < count; i++) {
			const a = (i / count) * TAU + roll() * 0.7;
			const far = (i % 4 ? 0.72 : 0.3) * size;
			const r = Math.min(rx, ry) * (0.34 - n * 0.045) * (0.8 + roll() * 0.5);
			const px = x + Math.cos(a) * rx * far + s * rx * 0.11 * n;
			const py = y + Math.sin(a) * ry * far - ry * 0.13 * n;
			ctx.moveTo(px + r, py);
			ctx.ellipse(px, py, r, r * 0.9, 0, 0, TAU);
		}
		ctx.fill();
		if (!n) dot(ctx, x, y, rx * 0.74, ry * 0.74);
		// Loose leaves along the edge of each layer.
		if (rx > 9)
			for (let i = 0; i < count * 2; i++) {
				const a = roll() * TAU;
				const [px, py] = [
					x + Math.cos(a) * rx * (1.02 * size) + s * rx * 0.11 * n,
					y + Math.sin(a) * ry * (1.02 * size) - ry * 0.13 * n
				];
				dot(ctx, px, py, rx * 0.06 * (0.6 + roll()), rx * 0.04 * (0.6 + roll()), roll() * 3);
			}
	});
};
/** A tree trunk with its branches and a lit side. */
const trunk = (g, x, y, high, wide, [dark, light]) => {
	const s = g.sun;
	shape(
		g.ctx,
		[
			[x - wide * 0.8, y],
			[x - wide * 0.36, y - high * 0.3],
			[x - wide * 0.3, y - high],
			[x + wide * 0.3, y - high],
			[x + wide * 0.36, y - high * 0.3],
			[x + wide * 0.8, y]
		],
		dark
	);
	shape(
		g.ctx,
		[
			[x + wide * 0.1 * s, y],
			[x + wide * 0.05 * s, y - high],
			[x + wide * 0.3 * s, y - high],
			[x + wide * 0.36 * s, y - high * 0.3],
			[x + wide * 0.78 * s, y]
		],
		light
	);
};
/** A broad tree, `h` pixels high, with its foot on [x, y]. */
const oak = (g, x, y, h, tones, wood = ['#5a3b2e', '#8a5f45'], seed = 1) => {
	const roll = dice(seed);
	shadow(g, x, y, h * 0.42);
	trunk(g, x, y + h * 0.01, h * 0.45, h * 0.075, wood);
	crown(g, x, y - h * 0.62, h * (0.34 + roll() * 0.06), h * 0.36, tones, roll);
};
/** A round bush of leaves in four tones, from dark to light. */
const bush = (g, x, y, r, tones, seed = 1) => {
	const roll = dice(seed);
	shadow(g, x, y, r * 1.1, undefined, 0.16);
	crown(g, x, y - r * 0.6, r, r * 0.68, tones, roll, 0.8);
};
/** A tall narrow tree: a poplar or a cypress. */
const poplar = (g, x, y, h, tones, wood = ['#5a4438', '#8a6b55'], seed = 1, wide = 0.13) => {
	const { ctx, sun: s } = g;
	const roll = dice(seed);
	shadow(g, x, y, h * 0.2);
	trunk(g, x, y, h * 0.2, h * 0.032, wood);
	tones.forEach((color, n) => {
		ctx.fillStyle = color;
		ctx.beginPath();
		const count = 30 - n * 5;
		for (let i = 0; i < count; i++) {
			const t = (i + 0.5) / count;
			const r = h * wide * Math.sin(Math.PI * (0.1 + 0.9 * (1 - t)) ** 0.85) * (1 - n * 0.2);
			const px = x + s * h * wide * 0.16 * n + (roll() - 0.5) * r * 0.9;
			const py = y - h * (0.09 + 0.84 * t);
			const own = r * (0.62 + roll() * 0.3);
			const long = h * (0.062 + roll() * 0.03);
			ctx.moveTo(px + own, py);
			ctx.ellipse(px, py, own, long, s * 0.12, 0, TAU);
		}
		ctx.fill();
	});
};
/** A pine with hanging branches, dark on one side. */
const pine = (g, x, y, h, tones, seed = 1) => {
	const { ctx, sun: s } = g;
	const roll = dice(seed);
	if (h > 16) shadow(g, x, y, h * 0.22);
	shape(
		ctx,
		[
			[x - h * 0.02, y],
			[x - h * 0.014, y - h * 0.25],
			[x + h * 0.014, y - h * 0.25],
			[x + h * 0.02, y]
		],
		tones[0]
	);
	const layers = h > 40 ? 8 : h > 18 ? 6 : 4;
	const wide = h * (0.19 + roll() * 0.04);
	for (let i = 0; i < layers; i++) {
		const t = i / layers;
		const low = y - h * (0.08 + 0.84 * t ** 0.92);
		const r = wide * (1 - t) ** 0.86 + h * 0.016;
		const top = low - h * (0.24 - t * 0.09);
		const jag = range(7, (j) => {
			const u = j / 6;
			return [
				x - r + u * r * 2,
				low + (j % 2 ? -h * 0.03 : h * 0.012 * roll()) - Math.abs(u - 0.5) * -h * 0.022
			];
		});
		shape(ctx, [[x, top], ...jag], tones[1]);
		shape(
			ctx,
			[
				[x, top],
				[x + r * 0.1 * s, low - h * 0.02],
				...(s > 0 ? jag.slice(4) : jag.slice(0, 3).reverse())
			],
			tones[2]
		);
		if (tones[3] && h > 24)
			shape(
				ctx,
				[
					[x + r * 0.16 * s, top + (low - top) * 0.45],
					[x + r * 0.5 * s, low - h * 0.035],
					[x + r * 0.96 * s, low + h * 0.004]
				],
				tones[3]
			);
	}
};
/** A birch: a white stem with dark marks and thin hanging leaves. */
const birch = (g, x, y, h, tones, seed = 1) => {
	const { ctx, sun: s } = g;
	const roll = dice(seed);
	shadow(g, x, y, h * 0.3);
	const bend = (roll() - 0.5) * h * 0.08;
	/** A piece of the white stem, from one height to another. */
	const stem = (from, to, wide, lean) => {
		ctx.lineCap = 'round';
		for (const [color, size, off] of [
			['#cdbfc6', 1, 0],
			['#fffaf6', 0.62, 0.18]
		]) {
			ctx.strokeStyle = color;
			ctx.lineWidth = wide * size;
			ctx.beginPath();
			ctx.moveTo(x + off * wide * s, from);
			ctx.quadraticCurveTo(x + off * wide * s, lerp(from, to, 0.5), x + lean + off * wide * s, to);
			ctx.stroke();
		}
	};
	stem(y, y - h * 0.9, h * 0.034, bend);
	ctx.strokeStyle = '#4b3a44';
	ctx.lineWidth = h * 0.007;
	ctx.beginPath();
	for (let i = 0; i < 9; i++) {
		const t = 0.04 + (i / 9) * 0.62;
		const px = x + bend * t * t - h * 0.016 * (i % 2 ? 1 : -0.2);
		ctx.moveTo(px, y - h * t);
		ctx.lineTo(px + h * 0.014, y - h * t - h * 0.002);
	}
	ctx.stroke();
	for (let n = 0; n < tones.length; n++) {
		ctx.fillStyle = tones[n];
		ctx.beginPath();
		const count = Math.round((h > 60 ? 62 : 26) * (1 - n * 0.17));
		for (let i = 0; i < count; i++) {
			const t = roll();
			const r = h * 0.2 * Math.sin(Math.PI * (0.14 + t * 0.8));
			const a = roll() * TAU;
			const px = x + bend * 0.6 + Math.cos(a) * r * Math.sqrt(roll()) + s * n * h * 0.014;
			const py = y - h * (0.38 + 0.62 * t) - n * h * 0.012;
			ctx.moveTo(px + h * 0.02, py);
			ctx.ellipse(
				px,
				py,
				h * 0.022 * (0.7 + roll() * 0.8),
				h * 0.034 * (0.7 + roll() * 0.7),
				0.2 * (roll() - 0.5),
				0,
				TAU
			);
		}
		ctx.fill();
	}
};
/** A row of trees on a line, from far to near. */
const wood = (
	g,
	{ y, a = 0, b = g.w, gap, low, high, tones, seed = 1, deep = 4, kind = pine, free = () => true }
) => {
	const roll = dice(seed);
	const list = [];
	for (let x = a; x < b; x += gap * (0.6 + roll() * 0.8)) {
		if (free(x))
			list.push([x, y(x) + roll() * deep, lerp(low, high, roll()), Math.floor(roll() * 999)]);
	}
	list.sort((p, r) => p[1] - r[1]);
	for (const [x, py, h, s] of list)
		kind(g, x, py, h, tones, ...(kind === oak || kind === poplar ? [undefined, s] : [s]));
};

/* ---- near the ground ---- */
/** Blades of grass: `count` of them between two places, each a thin bent point. */
const grass = (g, { a = -6, b = g.w + 6, y, low, high, colors, count, seed = 1, wide = 1.6 }) => {
	const { ctx } = g;
	const roll = dice(seed);
	const paths = colors.map(() => new Path2D());
	for (let i = 0; i < count; i++) {
		const x = lerp(a, b, roll());
		const h = lerp(low, high, roll() ** 1.6);
		const lean = (roll() - 0.42) * h * 0.6;
		const p = paths[Math.floor(roll() * colors.length)];
		const foot = y(x) + roll() * 3;
		const half = wide * (0.6 + roll() * 0.6);
		p.moveTo(x - half, foot);
		p.quadraticCurveTo(x - half * 0.3 + lean * 0.2, foot - h * 0.6, x + lean, foot - h);
		p.quadraticCurveTo(x + half + lean * 0.25, foot - h * 0.5, x + half, foot);
	}
	paths.forEach((p, i) => {
		ctx.fillStyle = colors[i];
		ctx.fill(p);
	});
};
/** Flowers on stems. `list` holds [x, y, height]. */
const flowers = (
	g,
	list,
	{ petals, heart = '#3b2a20', stem = '#3f7a42', size = 3, kind = 'round' }
) => {
	const { ctx } = g;
	list.forEach(([x, y, h], i) => {
		ctx.strokeStyle = stem;
		ctx.lineWidth = Math.max(0.8, size * 0.24);
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.quadraticCurveTo(x + h * 0.06, y - h * 0.5, x + h * 0.12, y - h);
		ctx.stroke();
		const [px, py] = [x + h * 0.12, y - h];
		const color = petals[i % petals.length];
		if (kind === 'spike') {
			for (let j = 0; j < 7; j++) {
				ctx.fillStyle = j % 2 ? color : mix(color, '#ffffff', 0.22);
				dot(ctx, px + ((j % 2) - 0.5) * size * 0.7, py + j * size * 0.72, size * 0.62, size * 0.5);
			}
			return;
		}
		ctx.fillStyle = mix(color, '#2a0a10', 0.18);
		dot(ctx, px, py + size * 0.18, size, size * 0.78);
		ctx.fillStyle = color;
		dot(ctx, px - size * 0.36, py - size * 0.1, size * 0.72, size * 0.66);
		dot(ctx, px + size * 0.4, py - size * 0.14, size * 0.7, size * 0.64);
		ctx.fillStyle = mix(color, '#ffffff', 0.3);
		dot(ctx, px + size * 0.3 * g.sun, py - size * 0.34, size * 0.36, size * 0.26);
		ctx.fillStyle = heart;
		dot(ctx, px, py + size * 0.05, size * 0.22);
	});
};
/**
 * A road from the side, as the one who rides on it lies: `y` is where the wheels touch it and `k` is
 * pixels per cm. The land starts again on both sides of it.
 */
const road = (
	g,
	{ y, k, tones, line = '#ffffff', a = -4, b = g.w + 4, kind = 'asphalt', seed = 4 }
) => {
	const { ctx } = g;
	/** A strip along the road, between two depths below the wheels. */
	const band = (from, to, color, alpha = 1) => {
		const p = new Path2D();
		p.moveTo(a, y(a) + from * k);
		for (let x = a; x <= b; x += 4) p.lineTo(x, y(x) + from * k);
		for (let x = b; x >= a; x -= 4) p.lineTo(x, y(x) + to * k);
		p.closePath();
		ctx.globalAlpha = alpha;
		ctx.fillStyle = color;
		ctx.fill(p);
		ctx.globalAlpha = 1;
		return p;
	};
	const [dark, mid, light] = tones;
	const whole = band(-13, 10, mid);
	band(-13, -5, light, 0.55);
	band(3, 10, dark, 0.5);
	inside(g, whole, () => {
		// Where wheels go the road is a little smoother and lighter.
		band(-2.2, 1.6, light, 0.5);
		const roll = dice(seed);
		for (let i = 0; i < (b - a) * 0.9; i++) {
			const x = lerp(a, b, roll());
			const t = roll();
			ctx.fillStyle = glass(roll() > 0.5 ? dark : '#ffffff', 0.16 + roll() * 0.14);
			const s = k * (0.35 + t * 0.55) * (kind === 'sand' ? 1.5 : 1);
			dot(ctx, x, y(x) + lerp(-12.5, 9.5, t) * k, s * 1.5, s * 0.5);
		}
	});
	if (kind === 'asphalt') {
		band(-11.6, -10.9, line, 0.9);
		band(6.9, 8, line, 0.95);
	}
	band(10, 12.2, mix(dark, '#000000', 0.25));
};
/** The posts beside the road; `gap` and the height are in cm. */
const posts = (g, { y, k, a = 0, b = g.w, gap = 190, from = 60 }) => {
	const { ctx } = g;
	for (let x = a + from * k; x < b; x += gap * k) {
		const foot = y(x) - 14 * k;
		const [wide, high] = [4.4 * k, 34 * k];
		shadow(g, x, foot, wide * 1.6);
		ctx.fillStyle = '#e9eef0';
		ctx.fillRect(x - wide / 2, foot - high, wide, high);
		ctx.fillStyle = '#b9c4ca';
		ctx.fillRect(g.sun > 0 ? x - wide / 2 : x, foot - high, wide / 2, high);
		ctx.fillStyle = '#22303a';
		ctx.fillRect(x - wide / 2, foot - high * 0.82, wide, high * 0.2);
		ctx.fillStyle = '#ff5a3c';
		ctx.fillRect(x - wide * 0.24, foot - high * 0.78, wide * 0.48, high * 0.12);
	}
};

/* ---- houses ---- */
/** A house from its corner: a wall in the light, a wall in the shade and a roof. Size `s` is its height. */
const house = (
	g,
	x,
	y,
	s,
	{
		wall = '#fff3dd',
		side = '#d9bfa4',
		roof = '#d9583f',
		dark = '#a63c30',
		pane = '#6d8ea0',
		wide = 1.5,
		chimney = true
	} = {}
) => {
	const { ctx, sun: sun0 } = g;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s * sun0, s);
	ctx.fillStyle = glass('#1c1030', 0.2);
	dot(ctx, -0.5, 0, 1.1, 0.1);
	// The gable is in the shade, the long wall in the light.
	shape(
		ctx,
		[
			[-0.62, 0],
			[-0.62, -0.5],
			[-0.3, -0.86],
			[0.02, -0.5],
			[0.02, 0]
		],
		side
	);
	shape(
		ctx,
		[
			[0.02, 0],
			[0.02, -0.5],
			[wide - 0.1, -0.5],
			[wide - 0.1, 0]
		],
		wall
	);
	shape(
		ctx,
		[
			[-0.3, -0.92],
			[0.07, -0.47],
			[wide - 0.02, -0.47],
			[wide - 0.36, -0.92]
		],
		roof
	);
	shape(
		ctx,
		[
			[-0.3, -0.92],
			[-0.69, -0.46],
			[-0.64, -0.44],
			[-0.3, -0.84],
			[0.04, -0.44],
			[0.08, -0.47]
		],
		dark
	);
	if (chimney) {
		shape(
			ctx,
			[
				[wide * 0.5, -0.86],
				[wide * 0.5, -1.1],
				[wide * 0.5 + 0.15, -1.1],
				[wide * 0.5 + 0.15, -0.8]
			],
			side
		);
		shape(
			ctx,
			[
				[wide * 0.5 - 0.02, -1.08],
				[wide * 0.5 - 0.02, -1.14],
				[wide * 0.5 + 0.17, -1.14],
				[wide * 0.5 + 0.17, -1.08]
			],
			dark
		);
	}
	ctx.fillStyle = pane;
	for (const wx of range(Math.max(1, Math.round(wide * 1.6)), (i) => 0.18 + i * 0.44))
		if (wx < wide - 0.4) ctx.fillRect(wx, -0.37, 0.2, 0.2);
	ctx.fillRect(-0.4, -0.38, 0.18, 0.18);
	ctx.fillStyle = dark;
	ctx.fillRect(wide - 0.4, -0.3, 0.17, 0.3);
	ctx.restore();
};
/** A village around a church, `s` pixels high. */
const village = (g, x, y, s, colors, seed = 2) => {
	const roll = dice(seed);
	const list = range(7, (i) => [
		x + (i - 3) * s * 0.52 + roll() * s * 0.2,
		y + roll() * s * 0.16 - s * 0.1,
		s * (0.3 + roll() * 0.13)
	]);
	list.sort((a, b) => a[1] - b[1]);
	list.slice(0, 3).forEach(([px, py, h]) => house(g, px, py, h, colors));
	const { ctx } = g;
	ctx.save();
	ctx.translate(x + s * 0.1, y);
	ctx.scale(s * g.sun, s);
	const { wall = '#fff3dd', side = '#d9bfa4', dark = '#a63c30', roof = '#d9583f' } = colors ?? {};
	shape(
		ctx,
		[
			[-0.1, 0],
			[-0.1, -0.66],
			[0, -0.66],
			[0, 0]
		],
		side
	);
	shape(
		ctx,
		[
			[0, 0],
			[0, -0.66],
			[0.13, -0.66],
			[0.13, 0]
		],
		wall
	);
	shape(
		ctx,
		[
			[-0.13, -0.64],
			[0.01, -1.12],
			[0.03, -0.64]
		],
		dark
	);
	shape(
		ctx,
		[
			[0.01, -1.12],
			[0.01, -0.64],
			[0.16, -0.64]
		],
		roof
	);
	ctx.restore();
	list.slice(3).forEach(([px, py, h]) => house(g, px, py, h, colors));
};

/** Everything other drawings take from here. */
export const KIT = {
	TAU,
	clamp,
	lerp,
	ease,
	range,
	dice,
	rgb,
	mix,
	glass,
	noise,
	fbm,
	ridged,
	waves,
	under,
	fade,
	glow,
	dot,
	poly,
	inside,
	sky,
	sun,
	cloud,
	streaks,
	birds,
	soft,
	mountain,
	hill,
	field,
	hedge,
	mist,
	shadow,
	oak,
	bush,
	poplar,
	pine,
	birch,
	wood,
	grass,
	flowers,
	road,
	posts,
	house,
	village
};
