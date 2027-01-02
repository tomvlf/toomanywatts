// SPDX-License-Identifier: Apache-2.0
// You, seen from the side: on the bike, running, in the water, in the boat or in the hammock. They are
// pictures of a body in 3D, made by docs/prototypes/figures-3d: one sharp picture for when you stand
// still, and for the sports twelve pictures of one turn.
import { D } from './draw.js';
import { P } from './places.js';
import { VIEW } from './scene-view.js';

const { dice } = D;
const { range } = P;
/** How a rider lies in the picture. */
const RIDER = { box: [-44, -198, 190, 212], middle: 49, head: [30, 155] };
/**
 * For each pose: the box of the picture in cm, the middle that stands on your place, where the head is,
 * and whether there are pictures of a whole turn.
 */
const POSES = {
	steady: { ...RIDER, head: [23, 148], moves: true },
	easy: { ...RIDER, head: [14, 155], moves: true },
	climb: { ...RIDER, head: [34, 163], moves: true },
	wait: { ...RIDER, head: [19, 160] },
	bike: RIDER,
	won: { box: [-44, -224, 190, 238], middle: 49, head: [-26, 150] },
	run: { box: [-92, -196, 184, 210], middle: 0, head: [6, 160], moves: true },
	ran: { box: [-92, -222, 184, 236], middle: 0, head: [6, 160] },
	stands: { box: [-92, -196, 184, 210], middle: 0, head: [4, 160] },
	swim: { box: [-166, -52, 262, 116], middle: 0, head: [30, 5], moves: true },
	row: { box: [-262, -136, 524, 186], middle: 0, head: [-8, 98], moves: true },
	above: { box: [-166, -76, 262, 152], middle: 0, head: [34, 0], moves: true },
	machine: { box: [-90, -136, 180, 136], middle: 0, head: [-8, 100] },
	rest: { box: [-180, -186, 360, 200], middle: 0, head: [-52, 100] }
};
/** How many pictures one turn has, and how many lie beside each other. */
const [FRAMES, COLUMNS] = [12, 4];
/** What you look like at work: sitting up on an easy day, out of the saddle on a hard one. */
const pose = (sport, effort) => {
	if (sport !== 'ride') return sport;
	return { hard: 'climb', allout: 'climb', easy: 'easy' }[effort] ?? 'steady';
};
/**
 * Copies one picture in cm, with your middle on [0, 0]. With a `phase` it is that part of a turn, and
 * `picture` is then the sheet with the whole turn.
 */
const draw = (ctx, name, picture, phase = null) => {
	const { box, middle } = POSES[name];
	const place = [box[0] - middle, box[1], box[2], box[3]];
	ctx.imageSmoothingQuality = 'high';
	if (phase === null) return ctx.drawImage(picture, place[0], place[1], place[2], place[3]);
	const i = Math.floor((((phase % 1) + 1) % 1) * FRAMES);
	const [w, h] = [picture.width / COLUMNS, picture.height / (FRAMES / COLUMNS)];
	const [x, y] = [(i % COLUMNS) * w, Math.floor(i / COLUMNS) * h];
	ctx.drawImage(picture, x, y, w, h, place[0], place[1], place[2], place[3]);
};
/**
 * Puts you on the road of the view `v`, turned along its slope, and a boat also upside down in the
 * water. You are at `x`, or where the view says; `y` is for a road that is still changing.
 */
const ride = (ctx, v, { figure, picture, phase = null, x = v.cx, y }) => {
	if (!picture) return;
	const road = VIEW.roadOf(v);
	ctx.save();
	ctx.translate(x, y ?? road(x));
	ctx.rotate(Math.atan((road(x + 8) - road(x - 8)) / 16));
	ctx.scale(v.k, v.k);
	if (figure === 'row') {
		ctx.save();
		ctx.scale(1, -1);
		ctx.globalAlpha *= 0.28;
		draw(ctx, figure, picture, phase);
		ctx.restore();
	}
	draw(ctx, figure, picture, phase);
	ctx.restore();
};
/** Paints a round spot, or a flat one. */
const dot = (ctx, x, y, rx, ry = rx) => {
	ctx.beginPath();
	ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 2 * Math.PI);
	ctx.fill();
};
/** White water around a swimmer whose shoulders are at [x, y]; `k` is pixels per cm. */
const foam = (ctx, x, y, k, phase = 0) => {
	const roll = dice(17);
	/** One bubble of foam. */
	const puff = (px, py, r, a = 0.95) => {
		ctx.fillStyle = `rgb(205 235 244/${a})`;
		dot(ctx, px, py + r * 0.22, r, r * 0.8);
		ctx.fillStyle = `rgb(255 255 255/${a})`;
		dot(ctx, px - r * 0.1, py - r * 0.1, r * 0.84, r * 0.66);
	};
	// The kick behind, the wave at the head, and the hand that goes in.
	for (const [cx, cy, wide, high, many, size] of [
		[-132, -2, 26, 12, 26, 5],
		[-100, 1, 34, 4, 12, 3.4],
		[30, 0, 15, 4, 10, 3.2],
		[66, 1, 13, 6, 9, 2.8]
	])
		range(many, () => {
			const a = roll() * 2 * Math.PI;
			const r = Math.sqrt(roll());
			const t = (roll() + phase) % 1;
			puff(
				x + (cx + Math.cos(a) * r * wide) * k,
				y + (cy - Math.abs(Math.sin(a)) * r * high * (0.5 + t)) * k,
				size * (0.45 + roll() * 0.75) * k
			);
		});
	range(26, () => {
		const a = -Math.PI * (0.15 + roll() * 0.7);
		const far = (12 + roll() * 30) * k;
		ctx.fillStyle = 'rgb(255 255 255/.9)';
		const from = roll() > 0.3 ? -132 : 66;
		dot(
			ctx,
			x + from * k + Math.cos(a) * far,
			y + Math.sin(a) * far * (from > 0 ? 0.55 : 0.9),
			(0.6 + roll() * 1.1) * k
		);
	});
	// Bubbles under water.
	range(34, () => {
		const t = roll();
		ctx.fillStyle = `rgb(255 255 255/${0.5 - t * 0.3})`;
		dot(ctx, x + (-60 - roll() * 90) * k, y + (6 + t * 32) * k, (0.7 + roll() * 2) * k);
	});
};

/**
 * The white water around a swimmer seen from above, in cm around the shoulders: the kick, the two waves
 * that open behind the head, and the hand that goes in.
 */
const wake = (ctx, phase = 0) => {
	const roll = dice(31);
	// The waves: soft bands that open up and grow weaker behind you.
	for (const side of [-1, 1])
		for (const [from, long, wide, a] of [
			[44, 150, 7, 0.5],
			[20, 130, 4, 0.34]
		])
			range(26, (i) => {
				const t = i / 25;
				const x = from - long * t;
				const y = side * (13 + 42 * t ** 0.72) + Math.sin(i * 0.9 + phase * 12) * 1.1;
				const r = wide * (0.45 + 0.55 * Math.sin(Math.PI * (0.12 + t * 0.88)));
				ctx.fillStyle = `rgb(255 255 255/${a * (1 - t) ** 0.8})`;
				dot(ctx, x, y, r * 1.5, r * 0.42);
			});
	for (const [cx, cy, wide, high, many, size] of [
		[-142, 0, 26, 24, 54, 6],
		[-178, 0, 30, 15, 26, 4],
		[42, 2, 9, 16, 12, 3]
	])
		range(many, () => {
			const a = roll() * 2 * Math.PI;
			const far = Math.sqrt(roll()) * (0.72 + 0.28 * Math.sin((roll() + phase) * 2 * Math.PI));
			const r = size * (0.35 + roll() * 0.7);
			const [x, y] = [cx + Math.cos(a) * far * wide, cy + Math.sin(a) * far * high];
			ctx.fillStyle = 'rgb(190 232 240/.8)';
			dot(ctx, x, y + r * 0.3, r, r * 0.9);
			ctx.fillStyle = 'rgb(255 255 255/.92)';
			dot(ctx, x - r * 0.1, y - r * 0.1, r * 0.86, r * 0.76);
		});
};

/** The poses of you from the side, and the white water around a swimmer. */
export const SIDES = { POSES, pose, draw, ride, foam, wake };
