// SPDX-License-Identifier: Apache-2.0
// The Activities page before the first activity: a room with your bike, the cat, and three frames on
// the wall that wait for a picture. Only a worker uses this.
import { KIT } from './scene-kit.js';
import { ROOMS } from './round-rooms.js';
import { SIDES } from './sides.js';

const { clamp, dice, dot, fade, glass, glow, inside, lerp, poly, range } = KIT;
const { block, plant, shelf } = ROOMS;
/** The picture of the cat in cm around its feet; the file also has one with its eyes closed. */
const CAT = [-25, -38, 46, 42];

/** The outline of a shape with these corners. */
const outline = (points) => {
	const p = new Path2D();
	points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
	p.closePath();
	return p;
};
/** The boards of the wall, with a little light on one side of each joint. */
const boards = (g, x0, top, foot, gap, dark, light) => {
	range(Math.ceil(g.w / gap) + 1, (i) => {
		const x = x0 + i * gap;
		g.ctx.fillStyle = glass(dark, 0.34);
		g.ctx.fillRect(x, top, 1.1, foot - top);
		g.ctx.fillStyle = glass(light, 0.6);
		g.ctx.fillRect(x + 1.1, top, 0.9, foot - top);
	});
};
/** The wall in the light of a window that you do not see, with panels along its foot. */
const walls = (g, { rail, floor }) => {
	const { ctx, w } = g;
	ctx.fillStyle = fade(g, 0, rail, ['#bcd6ca', '#d3e5d8', '#dfeddd']);
	ctx.fillRect(-4, -4, w + 8, rail + 8);
	boards(g, w * 0.5 - Math.ceil(w / 88) * 44, 0, rail, 44, '#8fb5a4', '#ffffff');
	glow(g, w * 0.1, -20, w * 0.9 + 120, [
		[0, glass('#fffbe2', 0.75)],
		[0.5, glass('#fffbe2', 0.24)],
		[1, glass('#fffbe2', 0)]
	]);
	ctx.fillStyle = fade(g, rail, floor, ['#a9cabb', '#bcd8c8']);
	ctx.fillRect(-4, rail, w + 8, floor - rail);
	const wide = 62;
	range(Math.ceil(w / wide) + 1, (i) => {
		const x = w * 0.5 + (i - Math.ceil(w / wide / 2) - 0.5) * wide;
		block(g, x + 6, rail + 14, wide - 12, floor - rail - 32, 2, '#8db5a3');
		block(g, x + 7.4, rail + 15.4, wide - 12, floor - rail - 32, 2, '#e3f1e6');
		block(g, x + 7.4, rail + 15.4, wide - 14.8, floor - rail - 34.8, 1.4, '#b4d2c2');
	});
	ctx.fillStyle = fade(g, rail + 4, rail + 14, [glass('#3f6a5a', 0.34), glass('#3f6a5a', 0)]);
	ctx.fillRect(-4, rail + 4, w + 8, 10);
	block(g, -6, rail - 5, w + 12, 9, 1, '#ffffff');
	block(g, -6, rail + 1.4, w + 12, 2.6, 1, '#c3d8cb');
	block(g, -6, floor - 11, w + 12, 11, 0, '#ffffff');
	block(g, -6, floor - 11, w + 12, 2, 0, '#d5e5da');
};
/** The floor: boards that come towards you, with the light of the window on them. */
const flooring = (g, { floor }) => {
	const { ctx, w, h } = g;
	const roll = dice(12);
	const gap = 26;
	/** Where a joint at `x` along the wall comes to the foot of the picture. */
	const near = (x, t = 1) => w / 2 + (x - w / 2) * (1 + 0.72 * t);
	const tones = ['#d79a63', '#cf8f58', '#dfa670', '#c98750'];
	const many = Math.ceil(w / gap) + 2;
	range(many, (i) => {
		const x = w / 2 + (i - many / 2) * gap;
		const color = tones[Math.floor(roll() * 4)];
		const board = outline([
			[x, floor],
			[x + gap + 0.6, floor],
			[near(x + gap + 0.6), h + 2],
			[near(x), h + 2]
		]);
		ctx.fillStyle = color;
		ctx.fill(board);
		inside(g, board, () => {
			ctx.lineWidth = 0.7;
			range(4, () => {
				const at = x + roll() * gap;
				ctx.strokeStyle = glass(roll() > 0.5 ? '#8f5730' : '#f4c78f', 0.3);
				ctx.beginPath();
				ctx.moveTo(at, floor);
				ctx.quadraticCurveTo(near(at, 0.5) + (roll() - 0.5) * 12, (floor + h) / 2, near(at), h);
				ctx.stroke();
			});
			// A board ends somewhere, and the next one begins.
			const t = 0.12 + roll() * 0.8;
			ctx.fillStyle = glass('#6f3f22', 0.5);
			ctx.fillRect(near(x, t) - 2, lerp(floor, h, t), (gap + 4) * (1 + 0.72 * t), 0.8 + t * 0.6);
		});
		ctx.strokeStyle = glass('#6f3f22', 0.55);
		ctx.lineWidth = 0.9;
		ctx.beginPath();
		ctx.moveTo(x, floor);
		ctx.lineTo(near(x), h);
		ctx.stroke();
	});
	ctx.fillStyle = fade(g, floor, h, [
		[0, glass('#5b2f24', 0.42)],
		[0.16, glass('#5b2f24', 0.12)],
		[1, glass('#ffe2b0', 0.1)]
	]);
	ctx.fillRect(-4, floor, w + 8, h - floor + 4);
	// The light of a window with six panes.
	const [a, b] = [w * 0.05, Math.min(w * 0.62, w * 0.05 + 230)];
	range(6, (i) => {
		const [u, t] = [(i % 3) / 3, i < 3 ? 0.1 : 0.5];
		const [x0, x1] = [lerp(a, b, u + 0.015), lerp(a, b, u + 0.315)];
		/** A corner of the light: it slants away from the window. */
		const at = (x, d) => [x + (1 - d) * 46, lerp(floor, h, d)];
		poly(g, [at(x0, t), at(x1, t), at(x1, t + 0.35), at(x0, t + 0.35)], glass('#fff3c4', 0.34));
	});
};
/** A wooden frame around paper with a picture in pencil: the activity that it waits for. */
const frame = (g, x, y, s, faint = 1) => {
	const { ctx } = g;
	const [w, h] = [206, 142];
	ctx.save();
	ctx.globalAlpha = faint;
	ctx.translate(x, y);
	ctx.scale(s, s);
	ctx.strokeStyle = '#8a7350';
	ctx.lineWidth = 1.3;
	ctx.beginPath();
	ctx.moveTo(-w * 0.3, -h / 2);
	ctx.lineTo(0, -h / 2 - 24);
	ctx.lineTo(w * 0.3, -h / 2);
	ctx.stroke();
	ctx.fillStyle = '#7b6650';
	dot(ctx, 0, -h / 2 - 24, 3);
	ctx.fillStyle = '#f6e6c6';
	dot(ctx, -0.8, -h / 2 - 25, 1.2);
	range(5, (i) =>
		block(
			g,
			-w / 2 + 4 + i,
			-h / 2 + 7 + i * 1.6,
			w + 5 - i * 2,
			h + 4 - i * 2,
			4,
			glass('#2f5546', 0.07)
		)
	);
	const t = 11;
	const [l, r, a, b] = [-w / 2, w / 2, -h / 2, h / 2];
	for (const [points, from, to] of [
		[
			[
				[l, a],
				[r, a],
				[r - t, a + t],
				[l + t, a + t]
			],
			'#e0a468',
			'#c98648'
		],
		[
			[
				[l, a],
				[l + t, a + t],
				[l + t, b - t],
				[l, b]
			],
			'#cf9053',
			'#b9773d'
		],
		[
			[
				[l, b],
				[r, b],
				[r - t, b - t],
				[l + t, b - t]
			],
			'#a9683a',
			'#8c5129'
		],
		[
			[
				[r, a],
				[r, b],
				[r - t, b - t],
				[r - t, a + t]
			],
			'#9c5d31',
			'#844a26'
		]
	]) {
		ctx.fillStyle = fade(g, a, b, [from, to]);
		ctx.fill(outline(points));
	}
	ctx.strokeStyle = glass('#ffe2b4', 0.7);
	ctx.lineWidth = 0.9;
	ctx.strokeRect(l + 2.6, a + 2.6, w - 5.2, h - 5.2);
	block(g, l + t, a + t, w - 2 * t, h - 2 * t, 0, '#fffdf6');
	ctx.fillStyle = fade(g, a + t, a + t + 7, [glass('#6b4a2c', 0.34), glass('#6b4a2c', 0)]);
	ctx.fillRect(l + t, a + t, w - 2 * t, 7);
	const m = t + 9;
	block(g, l + m - 1, a + m - 1, w - 2 * m + 2, h - 2 * m + 2, 0, '#d9dccb');
	block(g, l + m, a + m, w - 2 * m, h - 2 * m, 0, '#f4f4e6');
	const paper = new Path2D();
	paper.rect(l + m, a + m, w - 2 * m, h - 2 * m);
	inside(g, paper, () => {
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.setLineDash([5.5, 5]);
		ctx.strokeStyle = '#6f9482';
		ctx.lineWidth = 1.9;
		for (const line of [
			'M-90 20L-52 -24L-34 -4L-10 -38L30 12',
			'M-90 26Q-44 6 4 22T92 12',
			'M-48 66C-14 46 44 46 20 26M-4 66C30 50 66 42 36 24'
		])
			ctx.stroke(new Path2D(line));
		ctx.beginPath();
		ctx.arc(50, -24, 13, 0, 7);
		ctx.stroke();
		ctx.setLineDash([]);
		// The shine of the glass.
		poly(
			g,
			[
				[l + w * 0.3, a],
				[l + w * 0.5, a],
				[l + w * 0.24, b],
				[l + w * 0.04, b]
			],
			glass('#ffffff', 0.42)
		);
		poly(
			g,
			[
				[l + w * 0.54, a],
				[l + w * 0.58, a],
				[l + w * 0.32, b],
				[l + w * 0.28, b]
			],
			glass('#ffffff', 0.42)
		);
	});
	ctx.restore();
};
/** A woven rug on the floor, seen in the depth of the room. */
const rug = (g, x, y, wide, deep) => {
	/** A strip of the rug between two depths, `less` shorter on both sides. */
	const strip = (t0, t1, less, color) => {
		/** Half the width at a depth. */
		const half = (t) => lerp(wide * 0.43, wide * 0.5, t) - less;
		poly(
			g,
			[
				[x - half(t0), y + deep * t0],
				[x + half(t0), y + deep * t0],
				[x + half(t1), y + deep * t1],
				[x - half(t1), y + deep * t1]
			],
			color
		);
	};
	const { ctx } = g;
	ctx.fillStyle = glass('#4a2418', 0.3);
	dot(ctx, x + 3, y + deep * 0.62, wide * 0.52, deep * 0.62);
	strip(0, 1, 0, '#f5e7c8');
	strip(0.05, 0.95, 6, '#1f6f74');
	strip(0.16, 0.84, 14, '#f2c46a');
	strip(0.22, 0.78, 17, '#2b8a8c');
	range(13, (i) => {
		const u = (i + 0.5) / 13 - 0.5;
		const at = [x + u * wide * 0.84, y + deep * 0.5];
		poly(
			g,
			[
				[at[0], at[1] - deep * 0.2],
				[at[0] + wide * 0.022, at[1]],
				[at[0], at[1] + deep * 0.2],
				[at[0] - wide * 0.022, at[1]]
			],
			i % 2 ? '#f2c46a' : '#f5e7c8'
		);
	});
	ctx.strokeStyle = '#e9d6ad';
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (const side of [-1, 1])
		range(Math.round(deep / 2.4), (i) => {
			const t = (i + 0.5) / Math.round(deep / 2.4);
			const at = x + side * lerp(wide * 0.43, wide * 0.5, t);
			ctx.moveTo(at, y + deep * t);
			ctx.lineTo(at + side * 6, y + deep * t + 1.4);
		});
	ctx.stroke();
};

/**
 * The room. `v.low` is where the words end, and with `v.beside` they stand left of the picture because
 * there is no room under them. The pictures are your bike and the cat.
 */
const room = (g, v, [bike, cat]) => {
	const { ctx, w, h } = g;
	const floor = h - (v.wide ? 104 : 124);
	const rail = floor - (v.wide ? 78 : 84);
	walls(g, { rail, floor });
	// The big frame hangs under the words, or beside them.
	const over = v.wide ? 46 : v.low + 44;
	const s = clamp((rail - 16 - over) / 142, 0.5, v.wide ? 1.16 : 1.04);
	const cx = v.wide ? w * (v.beside ? 0.62 : 0.53) : w * 0.5;
	const cy = lerp(over, rail - 16 - 142 * s, 0.4) + 71 * s;
	for (const side of [-1, 1])
		if (!v.beside || side > 0)
			frame(g, cx + side * (v.wide ? 190 * s + 14 : w * 0.53), cy + 14 * s, s * 0.56, 0.86);
	frame(g, cx, cy, s);
	flooring(g, { floor });
	const k = v.wide ? 1.16 : 1.24;
	const at = v.wide ? cx + 6 : w * 0.6;
	const base = floor + (v.wide ? 46 : 52);
	rug(g, at, base - 20, 236 * k * (v.wide ? 1.05 : 0.96), 36);
	ctx.save();
	ctx.translate(v.wide ? cx + 250 : w * 0.95, floor + 14);
	ctx.scale(1.3, 1.3);
	plant(g, 0, 0, 74, ['#a84d32', '#ee8a5c']);
	ctx.restore();
	if (v.wide && !v.beside) {
		ctx.save();
		ctx.translate(cx - 236, rail - 112);
		shelf(g, 0);
		ctx.restore();
	}
	ctx.fillStyle = glass('#1d1526', 0.24);
	dot(ctx, at, base + 1, 88 * k, 4.6 * k);
	SIDES.ride(ctx, { w, k, cx: at, base, slope: 0, roll: 0 }, { figure: 'bike', picture: bike });
	if (!cat) return;
	const c = 1.62;
	const [x, y] = [v.wide ? at - 150 : w * 0.15, base + 15];
	ctx.fillStyle = glass('#1d1526', 0.24);
	dot(ctx, x, y, 27 * c * 0.8, 3.6);
	ctx.drawImage(
		cat,
		0,
		0,
		cat.width / 2,
		cat.height,
		x + CAT[0] * c,
		y + CAT[1] * c,
		CAT[2] * c,
		CAT[3] * c
	);
};

/** The room of the Activities page. */
export const EMPTYROOM = { room };
