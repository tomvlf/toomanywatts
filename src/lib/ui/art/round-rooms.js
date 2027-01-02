// SPDX-License-Identifier: Apache-2.0
// The room on a record of the Train page, for a ride, a run or a row indoors: a wall with windows,
// plants and a lamp, and a wooden floor with your machine on it. Like the other lands it is a straight
// strip that round-world.js bends. Only a worker uses this.
import { KIT } from './scene-kit.js';
import { ROUND } from './round-lands.js';

const {
	bush,
	cloud,
	dice,
	dot,
	fade,
	glass,
	hill,
	inside,
	lerp,
	mix,
	mountain,
	pine,
	poly,
	range,
	sun
} = KIT;

/** Where the wall ends and the floor begins. */
const FLOOR = 166;
/** A block with round corners. */
const block = (g, x, y, w, h, r, color) => {
	g.ctx.fillStyle = color;
	g.ctx.beginPath();
	g.ctx.roundRect(x, y, w, h, r);
	g.ctx.fill();
};
/** A round bar from one place to another, lit from the side of the sun. */
const bar = (g, points, wide, [dark, light]) => {
	const { ctx } = g;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	for (const [color, size, off] of [
		[dark, 1, 0],
		[light, 0.42, 0.18]
	]) {
		ctx.strokeStyle = color;
		ctx.lineWidth = wide * size;
		ctx.beginPath();
		points.forEach(([x, y], i) =>
			i
				? ctx.lineTo(x + off * wide * g.sun, y - off * wide)
				: ctx.moveTo(x + off * wide * g.sun, y - off * wide)
		);
		ctx.stroke();
	}
};
/** The soft shadow of a thing on the floor. */
const rests = (g, x, y, wide) => {
	g.ctx.fillStyle = glass('#3a1c22', 0.26);
	dot(g.ctx, x, y, wide, wide * 0.09);
};

/* ---- on the wall ---- */
/** A window with mountains behind it and light around it. */
const pane = (g, x, seed) => {
	const { ctx } = g;
	const [w, top, h] = [96, 34, 92];
	block(g, x - w / 2 - 7, top - 7, w + 14, h + 14, 4, '#a9bfb9');
	block(g, x - w / 2 - 8, top - 9, w + 14, h + 14, 4, '#ffffff');
	const path = new Path2D();
	path.rect(x - w / 2, top, w, h);
	inside(g, path, () => {
		ctx.fillStyle = fade(g, top, top + h, ['#58b1ec', '#b4e0f7', '#f3fbf4']);
		ctx.fillRect(x - w / 2, top, w, h);
		sun(g, x + 24, top + 22, 7, '#fffef0', '#fff6c4');
		cloud(g, x - 18, top + 32, 42, '#ffffff', '#c2deef', seed);
		mountain(g, {
			x: x - 12,
			top: top + 36,
			base: top + 78,
			left: 46,
			right: 54,
			seed: seed + 3,
			tones: ['#4b6f9e', '#6a92b8', '#93b9cf', '#c4dde0'],
			snow: ['#c9dcec', '#ffffff'],
			line: 0.36,
			fog: '#d4ecee'
		});
		hill(g, {
			y: (px) => top + 72 + Math.sin((px - x) / 15 + seed) * 4,
			colors: ['#8fd074', '#55a957', '#3d8f4d'],
			foot: top + h + 2,
			edge: '#cdf09a',
			deep: 30,
			a: x - 60,
			b: x + 60
		});
		range(5, (i) =>
			pine(
				g,
				x - 40 + i * 20,
				top + h + 2,
				20 + ((i * 7) % 5) * 3,
				['#1f5b45', '#2f7a4c', '#54a255', '#93cf68'],
				i + seed
			)
		);
		// The light on the glass.
		poly(
			g,
			[
				[x + 4, top],
				[x + 26, top],
				[x - 14, top + h],
				[x - 36, top + h]
			],
			glass('#ffffff', 0.2)
		);
	});
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(x - 2.5, top, 5, h);
	ctx.fillRect(x - w / 2, top + h * 0.42, w, 4.4);
	ctx.fillStyle = glass('#7d9a98', 0.5);
	ctx.fillRect(x + 1.4, top, 1.3, h);
	ctx.fillRect(x - w / 2, top + h * 0.42 + 3.4, w, 1.2);
	block(g, x - w / 2 - 14, top + h + 4, w + 28, 7, 2, '#ffffff');
	block(g, x - w / 2 - 12, top + h + 10, w + 24, 3, 1, '#a3bab4');
};
/** A painting in a wooden frame: a road in the mountains, in the evening. */
const painting = (g, x, seed = 3) => {
	const { ctx } = g;
	const [w, top, h] = [62, 46, 50];
	block(g, x - w / 2 - 4, top - 3, w + 11, h + 11, 2, glass('#2e4a46', 0.24));
	block(g, x - w / 2 - 6, top - 6, w + 12, h + 12, 2, '#7a4630');
	block(g, x - w / 2 - 6, top - 6, w + 10, h + 10, 2, '#b9774a');
	const path = new Path2D();
	path.rect(x - w / 2, top, w, h);
	inside(g, path, () => {
		ctx.fillStyle = fade(g, top, top + h, ['#ff9f5e', '#ffd896']);
		ctx.fillRect(x - w / 2, top, w, h);
		sun(g, x + 14, top + 14, 5, '#fffbe6', '#fff0b8');
		mountain(g, {
			x: x - 6,
			top: top + 8,
			base: top + 40,
			left: 34,
			right: 38,
			seed,
			tones: ['#4f2553', '#7d3a5e', '#c25f5b', '#f0935f'],
			snow: ['#d79aa8', '#fff6e6'],
			line: 0.3,
			fog: '#f8b57c',
			mist: 0.4
		});
		hill(g, {
			y: () => top + 38,
			colors: ['#e79a50', '#9c4f3b'],
			foot: top + h + 2,
			deep: 14,
			a: x - 34,
			b: x + 34
		});
		poly(
			g,
			[
				[x + 2, top + 38],
				[x + 6, top + 38],
				[x + 16, top + h],
				[x - 12, top + h]
			],
			'#fff0d2'
		);
	});
};
/** A shelf with books, a cup and a small plant. */
const shelf = (g, x, seed = 2) => {
	const y = 86;
	const roll = dice(seed);
	let at = x - 42;
	for (const color of [
		'#d9583f',
		'#2b7f86',
		'#f2b134',
		'#fff3dd',
		'#6a4a9c',
		'#2b7f86',
		'#e88a5a'
	]) {
		const [w, h] = [6 + roll() * 4, 20 + roll() * 9];
		block(g, at, y - h, w, h, 1, color);
		block(g, at + w - 2, y - h, 2, h, 1, mix(color, '#2a1533', 0.28));
		g.ctx.fillStyle = glass('#ffffff', 0.5);
		g.ctx.fillRect(at + 1.4, y - h + 4, w - 4, 1.6);
		at += w + 0.6;
	}
	// The cup you won.
	poly(
		g,
		[
			[x + 15, y - 24],
			[x + 31, y - 24],
			[x + 27, y - 11],
			[x + 19, y - 11]
		],
		'#f2b134'
	);
	poly(
		g,
		[
			[x + 24, y - 24],
			[x + 31, y - 24],
			[x + 27, y - 11],
			[x + 23, y - 11]
		],
		'#c47f1e'
	);
	block(g, x + 21.5, y - 12, 3.4, 8, 1, '#c47f1e');
	block(g, x + 17, y - 5, 12, 5, 1, '#5a3b30');
	block(g, x - 50, y + 2, 102, 6, 1, glass('#2e4a46', 0.2));
	block(g, x - 50, y, 100, 5, 1, '#b9774a');
	block(g, x - 50, y + 3.4, 100, 1.8, 1, '#8a5233');
};
/** A wheel on a hook: spare parts for the bike. */
const wheel = (g, x) => {
	const { ctx } = g;
	const y = 78;
	ctx.lineWidth = 4.4;
	ctx.strokeStyle = glass('#2e4a46', 0.2);
	ctx.beginPath();
	ctx.arc(x + 4, y + 4, 30, 0, 7);
	ctx.stroke();
	ctx.lineWidth = 0.9;
	ctx.strokeStyle = '#8d9aa0';
	ctx.beginPath();
	range(16, (i) => {
		const a = (i / 16) * Math.PI * 2;
		ctx.moveTo(x + Math.cos(a + 0.5) * 3.4, y + Math.sin(a + 0.5) * 3.4);
		ctx.lineTo(x + Math.cos(a) * 28, y + Math.sin(a) * 28);
	});
	ctx.stroke();
	ctx.lineWidth = 5;
	ctx.strokeStyle = '#23242e';
	ctx.beginPath();
	ctx.arc(x, y, 30, 0, 7);
	ctx.stroke();
	ctx.lineWidth = 1.6;
	ctx.strokeStyle = '#e8eef0';
	ctx.beginPath();
	ctx.arc(x, y, 26.6, 0, 7);
	ctx.stroke();
	ctx.fillStyle = '#3a3c48';
	dot(ctx, x, y, 4.6);
	ctx.fillStyle = '#cfd6dc';
	dot(ctx, x - 1, y - 1, 1.8);
	block(g, x - 2, y - 40, 4, 12, 2, '#8a5233');
};

/* ---- on the floor ---- */
const LEAF = ['#1f6650', '#2f8658', '#56ab5c', '#9ad26a'];
/** A plant with long bent leaves in a pot. */
const plant = (g, x, y, h, pot = ['#a84d32', '#e0784c']) => {
	const { ctx } = g;
	rests(g, x, y, 22);
	range(13, (i) => {
		const a = -Math.PI / 2 + (((i * 5) % 13) / 12 - 0.5) * 2.5;
		const long = h * (0.52 + ((i * 7) % 5) * 0.07);
		const [x0, y0] = [x + Math.cos(a) * 4, y - 26];
		const [x1, y1] = [
			x0 + Math.cos(a) * long,
			y0 + Math.sin(a) * long + Math.abs(Math.cos(a)) * long * 0.26
		];
		const [cx, cy] = [x0 + Math.cos(a) * long * 0.3, y0 + Math.sin(a) * long * 0.9];
		const wide = 7.5;
		ctx.fillStyle = LEAF[i % 3];
		ctx.beginPath();
		ctx.moveTo(x0, y0);
		ctx.quadraticCurveTo(cx - wide, cy, x1, y1);
		ctx.quadraticCurveTo(cx + wide, cy + 3, x0, y0);
		ctx.fill();
		ctx.strokeStyle = glass('#d8f5a0', 0.6);
		ctx.lineWidth = 0.9;
		ctx.beginPath();
		ctx.moveTo(x0, y0);
		ctx.quadraticCurveTo(cx, cy + 1.5, x1, y1);
		ctx.stroke();
	});
	poly(
		g,
		[
			[x - 15, y - 29],
			[x + 15, y - 29],
			[x + 11, y],
			[x - 11, y]
		],
		pot[1]
	);
	poly(
		g,
		[
			[x - 15, y - 29],
			[x - 4, y - 29],
			[x - 4, y],
			[x - 11, y]
		],
		pot[0]
	);
	block(g, x - 17, y - 32, 34, 7, 2, pot[1]);
	block(g, x - 17, y - 27, 34, 2, 1, pot[0]);
};
/** A lamp on a high foot, with its light on the wall. */
const lamp = (g, x, y) => {
	KIT.glow(g, x, y - 104, 76, [
		[0, glass('#fff0b0', 0.85)],
		[0.5, glass('#ffe9a8', 0.3)],
		[1, glass('#ffe9a8', 0)]
	]);
	rests(g, x, y, 18);
	bar(
		g,
		[
			[x, y - 2],
			[x, y - 96]
		],
		3.6,
		['#2c2a38', '#6d6a80']
	);
	block(g, x - 14, y - 5, 28, 5, 2.5, '#2c2a38');
	poly(
		g,
		[
			[x - 13, y - 126],
			[x + 13, y - 126],
			[x + 22, y - 94],
			[x - 22, y - 94]
		],
		'#ffd766'
	);
	poly(
		g,
		[
			[x - 13, y - 126],
			[x - 5, y - 126],
			[x - 9, y - 94],
			[x - 22, y - 94]
		],
		'#f0ae3c'
	);
	poly(
		g,
		[
			[x + 2, y - 126],
			[x + 9, y - 126],
			[x + 15, y - 94],
			[x + 4, y - 94]
		],
		'#fff0b0'
	);
};
/** A low cupboard with a radio and a round plant on it. */
const cupboard = (g, x, y) => {
	rests(g, x, y, 58);
	for (const dx of [-42, 38]) block(g, x + dx, y - 10, 4, 10, 1, '#5a3324');
	block(g, x - 50, y - 48, 100, 40, 3, '#a86440');
	block(g, x - 50, y - 48, 100, 5, 2, '#d08c5c');
	for (const dx of [-46, 2]) {
		block(g, x + dx, y - 41, 44, 29, 2, '#bd764b');
		block(g, x + dx, y - 15, 44, 3, 1, '#8a4f33');
	}
	g.ctx.fillStyle = '#ffe2a8';
	dot(g.ctx, x - 7, y - 27, 1.8);
	dot(g.ctx, x + 8, y - 27, 1.8);
	block(g, x - 38, y - 66, 36, 18, 4, '#2b7f86');
	block(g, x - 38, y - 66, 36, 4, 3, '#57b0b0');
	g.ctx.fillStyle = '#16474e';
	dot(g.ctx, x - 28, y - 55, 5.4);
	g.ctx.fillStyle = '#fff3dd';
	dot(g.ctx, x - 12, y - 56, 3);
	block(g, x + 14, y - 58, 20, 10, 2, '#fff3dd');
	bush(g, x + 24, y - 58, 13, LEAF, 4);
};
/** A fan that cools you, seen from the side that blows. */
const fan = (g, x, y) => {
	const { ctx } = g;
	rests(g, x, y, 18);
	bar(
		g,
		[
			[x, y - 3],
			[x, y - 40]
		],
		4,
		['#2c2a38', '#6d6a80']
	);
	block(g, x - 15, y - 5, 30, 5, 2.5, '#2c2a38');
	ctx.fillStyle = '#dff1f1';
	dot(ctx, x, y - 58, 24);
	ctx.fillStyle = '#57b0b0';
	for (const turn of [0.3, 2.4, 4.5]) {
		ctx.save();
		ctx.translate(x, y - 58);
		ctx.rotate(turn);
		dot(ctx, 11, 0, 10, 6);
		ctx.restore();
	}
	ctx.strokeStyle = glass('#2c2a38', 0.5);
	ctx.lineWidth = 0.8;
	for (const r of [8, 15]) {
		ctx.beginPath();
		ctx.arc(x, y - 58, r, 0, 7);
		ctx.stroke();
	}
	ctx.strokeStyle = '#2c2a38';
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.arc(x, y - 58, 24, 0, 7);
	ctx.stroke();
	ctx.fillStyle = '#f0533f';
	dot(ctx, x, y - 58, 4.6);
};

/* ---- your machine, in cm around the place where you are ---- */
/** The trainer that holds your bike: the back wheel is off, and a drum turns in its place. */
const trainer = (g, floor) => {
	const { ctx } = g;
	bar(
		g,
		[
			[-76, floor(-76)],
			[-50, 34],
			[-24, floor(-24)]
		],
		6,
		['#1d1f2a', '#565a70']
	);
	ctx.fillStyle = '#1d1f2a';
	dot(ctx, -56, 24, 21);
	ctx.fillStyle = '#3c4054';
	dot(ctx, -56, 24, 17);
	ctx.fillStyle = '#f0533f';
	dot(ctx, -56, 24, 6.5);
	ctx.fillStyle = '#ffb29a';
	dot(ctx, -58, 26, 2.4);
};
/** The treadmill under a runner, with its console ahead. */
const treadmill = (g, floor) => {
	for (const x of [-72, 70])
		bar(
			g,
			[
				[x, 4],
				[x, floor(x) + 2]
			],
			9,
			['#23242f', '#50546a']
		);
	block(g, -88, 0, 178, 17, 6, '#23242f');
	block(g, -84, 13, 160, 5, 2.5, '#50546a');
	block(g, -78, 3, 152, 4, 2, '#f0533f');
	bar(
		g,
		[
			[80, 12],
			[68, 114]
		],
		7,
		['#23242f', '#666b84']
	);
	bar(
		g,
		[
			[71, 100],
			[38, 94]
		],
		5,
		['#23242f', '#666b84']
	);
	poly(
		g,
		[
			[56, 110],
			[80, 114],
			[74, 140],
			[64, 138]
		],
		'#23242f'
	);
	poly(
		g,
		[
			[58, 113],
			[64, 114],
			[68, 136],
			[64, 136]
		],
		'#7df0c8'
	);
};
/** The rowing machine: a rail with a seat, and the wheel with the chain at your feet. */
const machine = (g, floor) => {
	const { ctx } = g;
	for (const x of [-92, 64])
		bar(
			g,
			[
				[x, 14],
				[x + Math.sign(x) * 5, floor(x) + 2]
			],
			6,
			['#23242f', '#666b84']
		);
	bar(
		g,
		[
			[76, 16],
			[-84, 10]
		],
		6,
		['#8f98a8', '#eef3f6']
	);
	ctx.fillStyle = '#23242f';
	dot(ctx, -98, 32, 25);
	ctx.fillStyle = '#3c4054';
	dot(ctx, -98, 32, 20.5);
	ctx.strokeStyle = '#666b84';
	ctx.lineWidth = 2;
	for (const r of [8, 14.5]) {
		ctx.beginPath();
		ctx.arc(-98, 32, r, 0, 7);
		ctx.stroke();
	}
	ctx.fillStyle = '#f0533f';
	dot(ctx, -98, 32, 4.5);
	bar(
		g,
		[
			[-88, 50],
			[-82, 84]
		],
		4,
		['#23242f', '#666b84']
	);
	poly(
		g,
		[
			[-88, 80],
			[-72, 84],
			[-76, 104],
			[-92, 100]
		],
		'#23242f'
	);
	poly(
		g,
		[
			[-74, 85],
			[-71, 84.6],
			[-75, 102],
			[-78, 101.6]
		],
		'#7df0c8'
	);
	// The board for the feet, and the seat under you.
	bar(
		g,
		[
			[-58, 8],
			[-80, 34]
		],
		4,
		['#23242f', '#666b84']
	);
	block(g, 2, 13, 32, 5, 2.5, '#23242f');
	// The chain with its handle in your hands.
	ctx.strokeStyle = '#8f98a8';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(-84, 42);
	ctx.lineTo(-54, 50);
	ctx.stroke();
};
/** Which machine stands under each pose. */
const MACHINES = { steady: trainer, run: treadmill, machine };

/** The room itself: wall, things and floor. */
const room = (g, v) => {
	const { ctx } = g;
	ctx.fillStyle = fade(g, 0, FLOOR, ['#a9cfc8', '#c3dfd8', '#dcefe8']);
	ctx.fillRect(-4, -4, v.w + 8, FLOOR + 8);
	// Broad boards on the wall.
	const boards = Math.round(v.w / 34);
	range(boards + 1, (i) => {
		const x = (i / boards) * v.w;
		ctx.fillStyle = glass('#6f9f98', 0.34);
		ctx.fillRect(x - 0.8, 0, 1.6, FLOOR);
		ctx.fillStyle = glass('#ffffff', 0.5);
		ctx.fillRect(x + 0.8, 0, 1.2, FLOOR);
	});
	// The floor: planks with the light of the windows on them.
	ctx.fillStyle = fade(g, FLOOR, v.h, ['#b8764a', '#d99a66', '#e8b27c']);
	ctx.fillRect(-4, FLOOR, v.w + 8, v.h - FLOOR + 4);
	const roll = dice(5);
	range(4, (row) => {
		const y = lerp(FLOOR, v.h, (row / 4) ** 1.2);
		ctx.fillStyle = glass('#7a4428', 0.45);
		ctx.fillRect(-4, y, v.w + 8, 0.9);
		range(Math.round(v.w / 90), () => {
			const x = roll() * v.w;
			ctx.fillStyle = glass(roll() > 0.5 ? '#ffffff' : '#7a4428', 0.14);
			ctx.fillRect(x, y + 1, 30 + roll() * 50, 8);
		});
	});
	block(g, -6, FLOOR - 9, v.w + 12, 9, 0, '#ffffff');
	ctx.fillStyle = glass('#6f9f98', 0.5);
	ctx.fillRect(-4, FLOOR - 1.6, v.w + 8, 1.6);
	const y = FLOOR + 6;
	ROUND.around(
		v,
		[
			[140, (x) => pane(g, x, 4)],
			[70, (x) => plant(g, x, y, 62)],
			[
				130,
				(x) => {
					painting(g, x);
					cupboard(g, x, y);
				}
			],
			[80, (x) => lamp(g, x, y)],
			[140, (x) => pane(g, x, 9)],
			[
				90,
				(x) => {
					wheel(g, x);
					plant(g, x, y, 34, ['#2b6f78', '#57b0b0']);
				}
			],
			[
				120,
				(x) => {
					shelf(g, x);
					bush(g, x + 30, y, 15, LEAF, 7);
				}
			],
			[70, (x) => plant(g, x, y, 74, ['#5b3f86', '#8a68bd'])]
		],
		{ free: 176, gap: 6, seed: 2 }
	);
	// The fan blows at a rider and a runner; the wheel of a rowing machine is a fan itself.
	if (v.pose !== 'machine') fan(g, v.w / 2 + 156, y + 4);
	// A rug under you, with fringes.
	const [x0, x1] = [v.w / 2 - 112, v.w / 2 + 112];
	for (const [color, side, up, high] of [
		['#f2dfb8', 7, 5, 9],
		['#5b3f86', 0, 6, 11],
		['#f2b76a', -8, 4, 6],
		['#7a58ab', -14, 3, 4]
	])
		block(g, x0 - side, v.road - up, x1 - x0 + side * 2, high, 1.5, color);
};

/** The room as a land, the machine for each pose, and the things that other rooms use too. */
export const ROOMS = { room, MACHINES, block, plant, shelf };
