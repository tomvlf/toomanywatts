// SPDX-License-Identifier: Apache-2.0
// The turntable of the Train page: a wooden deck with its plate under the app's record, and over it the
// light on the vinyl, the label and the arm with its needle on the first second of the ride. The sizes
// are those of the app's record (record.ts), so everything lies exactly on it. Only a worker uses this.
import { KIT } from './scene-kit.js';
import { ROUNDWORLD } from './round-world.js';

const { clamp, dot, fbm, glass, glow, lerp, mix, noise, range, rgb } = KIT;
const TAU = 2 * Math.PI;

/** Where the record lies in a box of `w` by `h` pixels. */
const measure = (w, h) => {
	const r = Math.min(w, h) / 2 - 16;
	const [cx, cy] = [w / 2, h / 2 + 6];
	return { r, hub: r * 0.6 - 6, cx, cy, top: cy - r - 44, low: cy + r + 30 };
};
/** How far the deck may reach above and below its box, in pixels of the page. */
const SPARE = 32;
/** An empty canvas with `q` canvas pixels for each pixel of the page. */
const empty = ({ w, h, q }) => {
	const canvas = new OffscreenCanvas(
		Math.max(1, Math.round(w * q)),
		Math.max(1, Math.round((h + 2 * SPARE) * q))
	);
	const ctx = canvas.getContext('2d');
	ctx.scale(q, q);
	ctx.translate(0, SPARE);
	return { canvas, ctx };
};
/** Polished metal around a point: light and dark turn around it. */
const metal = (
	ctx,
	x,
	y,
	tones = ['#fbf7fd', '#9c90a8', '#e3dbe9', '#7c7088', '#f3edf6', '#8d8199']
) => {
	const made = ctx.createConicGradient(-0.9, x, y);
	range(tones.length * 2 + 1, (i) =>
		made.addColorStop(i / (tones.length * 2), tones[i % tones.length])
	);
	return made;
};
/** A soft round shadow that reaches from `r` to `to`. */
const shade = (ctx, x, y, r, to, share) => {
	const made = ctx.createRadialGradient(x, y, r, x, y, to);
	made.addColorStop(0, glass('#12060f', share));
	made.addColorStop(0.5, glass('#12060f', share * 0.36));
	made.addColorStop(1, glass('#12060f', 0));
	ctx.fillStyle = made;
	dot(ctx, x, y, to);
};
/** A knob of metal that stands on the deck. */
const knob = (ctx, x, y, r) => {
	shade(ctx, x + r * 0.16, y + r * 0.34, r * 0.7, r * 1.6, 0.62);
	ctx.fillStyle = '#2c2030';
	dot(ctx, x, y + r * 0.1, r * 1.04);
	ctx.fillStyle = metal(ctx, x, y);
	dot(ctx, x, y, r);
	ctx.fillStyle = mix('#8d8199', '#ffffff', 0.42);
	dot(ctx, x, y, r * 0.74);
	ctx.fillStyle = metal(ctx, x, y, ['#ece5f0', '#c0b5ca', '#e0d8e6', '#b3a8be']);
	dot(ctx, x, y, r * 0.7);
};
/** Walnut from `top` to `low`, worked out pixel by pixel; a pixel is two wide, as the grain is long. */
const walnut = (ctx, w, top, low, q) => {
	const [W, H] = [Math.ceil((w * q) / 2), Math.ceil((low - top) * q)];
	const made = new ImageData(W, H);
	const tones = ['#2e1620', '#552b2c', '#834a38', '#b0714c'].map(rgb);
	for (let Y = 0; Y < H; Y++)
		for (let X = 0; X < W; X++) {
			const [x, y] = [(X * 2) / q, Y / q];
			// The rings of the tree, pulled long and bent a little.
			const bent =
				(noise(x * 0.005, y * 0.011, 3) - 0.5) * 92 + (noise(x * 0.016, y * 0.03, 8) - 0.5) * 12;
			const ring = 0.5 + 0.5 * Math.sin((y + bent) * 0.34);
			const fine = fbm(x * 0.011, (y + bent * 0.4) * 0.9, 5, 3);
			const pore = noise(x * 0.045, y * 2.3, 12) > 0.84 ? 0.16 : 0;
			const sheen = 0.16 * (1 - x / w) + 0.1 * (1 - y / (low - top));
			const t = clamp(0.1 + ring ** 1.6 * 0.3 + (fine - 0.3) * 0.78 + sheen - pore) * 2.999;
			const i = Math.floor(t);
			const at = (Y * W + X) * 4;
			for (let c = 0; c < 3; c++) made.data[at + c] = lerp(tones[i][c], tones[i + 1][c], t - i);
			made.data[at + 3] = 255;
		}
	const sheet = new OffscreenCanvas(W, H);
	sheet.getContext('2d').putImageData(made, 0, 0);
	ctx.drawImage(sheet, 0, top, w, low - top);
};
/** The turntable under the record. */
const deck = (scene) => {
	const { w, h, q } = scene;
	const { r, cx, cy, top, low } = measure(w, h);
	const { canvas, ctx } = empty(scene);
	const round = 22;
	/** The outline of the deck, moved down a little. */
	const board = (down, size = 0) => {
		ctx.beginPath();
		ctx.roundRect(size, top + size + down, w - size * 2, low - top - size * 2, round - size);
	};
	// The side of the wood that you see below, and the deck itself.
	ctx.save();
	ctx.shadowColor = glass('#0c0410', 0.75);
	ctx.shadowBlur = 16 * q;
	ctx.shadowOffsetY = 7 * q;
	board(8);
	ctx.fillStyle = '#1d0c14';
	ctx.fill();
	ctx.restore();
	board(8);
	const front = ctx.createLinearGradient(0, low - 14, 0, low + 8);
	front.addColorStop(0, '#5a2f2b');
	front.addColorStop(1, '#24101a');
	ctx.fillStyle = front;
	ctx.fill();
	ctx.save();
	board(0);
	ctx.clip();
	walnut(ctx, w, top, low, q);
	// Lacquer: the lamp of the room on the upper left.
	const shine = ctx.createRadialGradient(w * 0.14, top + 10, 0, w * 0.14, top + 10, w * 0.95);
	shine.addColorStop(0, glass('#ffe2c0', 0.3));
	shine.addColorStop(0.45, glass('#ffd0a8', 0.07));
	shine.addColorStop(1, glass('#1a0814', 0.42));
	ctx.fillStyle = shine;
	ctx.fillRect(0, top, w, low - top);
	ctx.restore();
	board(0, 0.8);
	const line = ctx.createLinearGradient(0, top, 0, low);
	line.addColorStop(0, glass('#ffdcb8', 0.8));
	line.addColorStop(0.25, glass('#ffdcb8', 0.16));
	line.addColorStop(1, glass('#ffdcb8', 0.3));
	ctx.strokeStyle = line;
	ctx.lineWidth = 1.5;
	ctx.stroke();

	// Start and speed on the left, a lamp that is on, and the slider on the right.
	knob(ctx, 26, low - 28, 12);
	ctx.strokeStyle = '#f0533f';
	ctx.lineWidth = 2;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(26, low - 36);
	ctx.lineTo(26, low - 31);
	ctx.stroke();
	/** A hole in the wood with round ends. */
	const slot = (x, y, wide, high) => {
		ctx.fillStyle = '#16090f';
		ctx.beginPath();
		ctx.roundRect(x, y, wide, high, Math.min(wide, high) / 2);
		ctx.fill();
		ctx.strokeStyle = glass('#ffdcb8', 0.28);
		ctx.lineWidth = 0.8;
		ctx.beginPath();
		ctx.roundRect(x, y + 0.7, wide, high, Math.min(wide, high) / 2);
		ctx.stroke();
	};
	slot(47, low - 19, 17, 8);
	ctx.fillStyle = metal(ctx, 52, low - 15);
	dot(ctx, 52, low - 15, 3.6);
	glow({ ctx }, 74, low - 15, 9, [
		[0, glass('#7df0a8', 0.75)],
		[0.4, glass('#7df0a8', 0.24)],
		[1, glass('#7df0a8', 0)]
	]);
	ctx.fillStyle = '#c9ffdc';
	dot(ctx, 74, low - 15, 2.2);
	slot(w - 27, low - 80, 7, 62);
	ctx.strokeStyle = glass('#ffe6cc', 0.5);
	ctx.lineWidth = 1;
	ctx.beginPath();
	range(9, (i) => {
		ctx.moveTo(w - 37 - (i % 4 ? 0 : 3), low - 76 + i * 6.75);
		ctx.lineTo(w - 32, low - 76 + i * 6.75);
	});
	ctx.stroke();
	ctx.save();
	ctx.shadowColor = glass('#0c0410', 0.7);
	ctx.shadowBlur = 4 * q;
	ctx.shadowOffsetY = 2 * q;
	const grip = ctx.createLinearGradient(0, low - 56, 0, low - 43);
	for (const [at, color] of [
		[0, '#fbf7fd'],
		[0.42, '#c3b8cd'],
		[0.5, '#6f637b'],
		[0.58, '#c3b8cd'],
		[1, '#85798f']
	])
		grip.addColorStop(at, color);
	ctx.fillStyle = grip;
	ctx.beginPath();
	ctx.roundRect(w - 33.5, low - 56, 20, 13, 3);
	ctx.fill();
	ctx.restore();
	// The middle for small records, in its hollow.
	ctx.fillStyle = '#16090f';
	dot(ctx, 25, top + 26, 11);
	ctx.fillStyle = metal(ctx, 25, top + 26);
	dot(ctx, 25, top + 26, 9);
	ctx.fillStyle = '#2c2030';
	dot(ctx, 25, top + 26, 2.6);

	// The plate: a shadow on the wood, a rim of turned metal with its dots, and the dark mat.
	shade(ctx, cx + 3, cy + 8, r + 2, r + 30, 0.72);
	ctx.fillStyle = '#1d1220';
	dot(ctx, cx, cy + 2.4, r + 9);
	ctx.fillStyle = metal(ctx, cx, cy, [
		'#fbf7fd',
		'#a79bb2',
		'#dcd3e3',
		'#81748d',
		'#efe8f3',
		'#968aa2',
		'#f7f2fa',
		'#8a7e96'
	]);
	dot(ctx, cx, cy, r + 8.6);
	ctx.fillStyle = metal(ctx, cx, cy, ['#8b7f97', '#5c5067', '#7d7189', '#4b4056']);
	dot(ctx, cx, cy, r + 6.6);
	const dots = Math.round((TAU * (r + 4)) / 8);
	for (const [color, off, size] of [
		['#21162a', 0.5, 1.5],
		['#f6f0fa', 0, 1.2]
	]) {
		ctx.fillStyle = color;
		ctx.beginPath();
		range(dots, (i) => {
			const a = (i / dots) * TAU;
			const [x, y] = [cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4) + off];
			ctx.moveTo(x + size, y);
			ctx.arc(x, y, size, 0, TAU);
		});
		ctx.fill();
	}
	ctx.fillStyle = '#120815';
	dot(ctx, cx, cy, r + 1.2);
	return canvas;
};

/** The light of the room on the grooves: two bright bands and two weak ones, as on a real record. */
const sheen = (ctx, { r, hub, cx, cy }) => {
	const made = ctx.createConicGradient(0, cx, cy);
	/** How bright the record is in a direction, from 0 to 1. */
	const light = (t) => {
		/** One band of light around a direction, in parts of a turn. */
		const band = (at, wide, strong) => {
			const d = Math.abs(((t - at + 1.5) % 1) - 0.5);
			return strong * Math.exp(-((d / wide) ** 2));
		};
		return (
			band(0.855, 0.03, 0.27) +
			band(0.9, 0.06, 0.1) +
			band(0.355, 0.03, 0.22) +
			band(0.4, 0.06, 0.08) +
			band(0.14, 0.05, 0.05) +
			band(0.64, 0.05, 0.05)
		);
	};
	range(73, (i) =>
		made.addColorStop(i / 72, glass('#f4e6ff', Math.round(light(i / 72) * 1000) / 1000))
	);
	ctx.fillStyle = made;
	ctx.beginPath();
	ctx.arc(cx, cy, r - 0.5, 0, TAU);
	ctx.arc(cx, cy, hub, 0, TAU, true);
	ctx.fill();
	ctx.strokeStyle = glass('#ffffff', 0.2);
	ctx.lineWidth = 1.2;
	ctx.beginPath();
	ctx.arc(cx, cy, r - 1, 0, TAU);
	ctx.stroke();
};
/** The arm, from its foot in the corner to the needle on the edge of the record. */
const arm = (ctx, { cx, cy, r, top, w, q }) => {
	const [px, py] = [w - 34, top + 28];
	const [hx, hy] = [cx + 7, cy - r + 9];
	/** The bent tube, moved a little. */
	const tube = (dx, dy, color, wide) => {
		ctx.strokeStyle = color;
		ctx.lineWidth = wide;
		ctx.lineCap = 'butt';
		ctx.beginPath();
		ctx.moveTo(px + 4 + dx, py + dy);
		ctx.bezierCurveTo(
			px - 34 + dx,
			py - 3 + dy,
			hx + 62 + dx,
			hy - 12 + dy,
			hx + 12 + dx,
			hy - 3 + dy
		);
		ctx.stroke();
	};
	/** Paints with a soft shadow below it. */
	const raised = (far, blur, paint) => {
		ctx.save();
		ctx.shadowColor = glass('#0c0410', 0.7);
		ctx.shadowBlur = blur * q;
		ctx.shadowOffsetX = far * 0.4 * q;
		ctx.shadowOffsetY = far * q;
		paint();
		ctx.restore();
	};
	// The foot.
	shade(ctx, px + 3, py + 6, 15, 31, 0.7);
	ctx.fillStyle = '#21162a';
	dot(ctx, px, py + 2, 20.4);
	ctx.fillStyle = metal(ctx, px, py);
	dot(ctx, px, py, 20);
	ctx.fillStyle = '#33263c';
	dot(ctx, px, py, 15.6);
	ctx.fillStyle = metal(ctx, px, py, ['#6d6078', '#3f3349', '#5d5168', '#352a3e']);
	dot(ctx, px, py, 14.6);
	// The weight behind it: a short cylinder.
	raised(4, 5, () => {
		const round = ctx.createLinearGradient(0, py - 8, 0, py + 9);
		for (const [at, color] of [
			[0, '#9a8ea6'],
			[0.24, '#fdfaff'],
			[0.5, '#b9aec4'],
			[1, '#54485f']
		])
			round.addColorStop(at, color);
		ctx.fillStyle = round;
		ctx.beginPath();
		ctx.roundRect(px + 9, py - 7.5, 19, 16, 3);
		ctx.fill();
		ctx.fillStyle = glass('#2c2030', 0.55);
		for (const x of [13, 22.5]) ctx.fillRect(px + x, py - 7.5, 1.2, 16);
	});
	raised(7, 5, () => tube(0, 0, '#5f536b', 5.4));
	tube(0, -0.2, '#a89cb4', 4.2);
	tube(0, -0.9, '#fdfaff', 1.9);
	// The block that the arm turns in.
	raised(3, 3, () => {
		ctx.fillStyle = metal(ctx, px, py);
		dot(ctx, px, py, 7.6);
	});
	ctx.fillStyle = '#4b3f56';
	dot(ctx, px, py, 3.2);
	ctx.fillStyle = '#fdfaff';
	dot(ctx, px - 0.9, py - 1, 1.1);
	// The head with the needle.
	ctx.save();
	ctx.translate(hx, hy);
	ctx.rotate(-0.157);
	raised(5, 4, () => {
		const body = ctx.createLinearGradient(0, -8, 0, 8);
		for (const [at, color] of [
			[0, '#ffffff'],
			[0.4, '#d8cfe0'],
			[0.62, '#a094ac'],
			[1, '#6d6179']
		])
			body.addColorStop(at, color);
		ctx.fillStyle = body;
		ctx.beginPath();
		ctx.moveTo(17, -6);
		ctx.lineTo(-8, -7.4);
		ctx.quadraticCurveTo(-11.4, -7.4, -11.4, -4);
		ctx.lineTo(-11.4, 4);
		ctx.quadraticCurveTo(-11.4, 7.4, -8, 7.4);
		ctx.lineTo(17, 4);
		ctx.closePath();
		ctx.fill();
	});
	ctx.fillStyle = '#f0533f';
	ctx.beginPath();
	ctx.roundRect(-10.4, -5, 8, 10, 1.6);
	ctx.fill();
	ctx.fillStyle = '#ff9a80';
	ctx.fillRect(-9.4, -4.2, 6, 1.6);
	ctx.fillStyle = '#4b3f56';
	dot(ctx, 3, -2.6, 1.3);
	dot(ctx, 3, 2.2, 1.3);
	dot(ctx, 9.5, -1, 1);
	// The needle itself, and its point on the vinyl.
	ctx.strokeStyle = '#fdfaff';
	ctx.lineWidth = 1.5;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(-7, 6.6);
	ctx.lineTo(-7.8, 11);
	ctx.stroke();
	ctx.restore();
};
/** What lies on the record: the light, the label with its world, and the arm. */
const over = (scene, you) => {
	const { w, h, q } = scene;
	const at = measure(w, h);
	const { canvas, ctx } = empty(scene);
	sheen(ctx, at);
	ctx.save();
	ctx.translate(at.cx, at.cy);
	ROUNDWORLD.label(ctx, { ...scene, hub: at.hub }, you);
	ctx.restore();
	arm(ctx, { ...at, w, q });
	return canvas;
};

/** The turntable of the Train page, in the two layers that the record lies between. */
export const TURNTABLE = { SPARE, deck, over };
