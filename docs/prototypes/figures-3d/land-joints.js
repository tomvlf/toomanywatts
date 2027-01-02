// SPDX-License-Identifier: Apache-2.0
// Where the joints of the cyclist and the runner are at a moment of the stroke or the stride, in
// centimetres: x to the right, y up from the ground, z ahead. Side 0 is the right of the picture.
import { mix, unit, reachFor } from './swimmer-joints.js';

const TAU = 2 * Math.PI;
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
export const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
/** The right, up and front of a part that is turned to the side, leans forward and tips over. */
export const axes = (turn, lean, tip = 0) => {
	const [cy, sy, cx, sx, cz, sz] = [turn, lean, tip].flatMap((a) => [Math.cos(a), Math.sin(a)]);
	/** One direction of the part after tipping, leaning and turning. */
	const go = ([x, y, z]) => {
		[x, y] = [x * cz - y * sz, x * sz + y * cz];
		[y, z] = [y * cx - z * sx, y * sx + z * cx];
		return [x * cy + z * sy, y, -x * sy + z * cy];
	};
	return [go([1, 0, 0]), go([0, 1, 0]), go([0, 0, 1])];
};
/** A place in a part: its middle, its axes, and how far along each. */
export const from = (middle, [right, up, front], [x, y, z]) =>
	middle.map((v, i) => v + right[i] * x + up[i] * y + front[i] * z);
/** The smooth closed line through [moment, value] pairs, read at a moment. */
const curve = (points, t) => {
	const n = points.length;
	const get = (j) => [points[(j + n) % n][0] + Math.floor(j / n), points[(j + n) % n][1]];
	let i = n - 1;
	while (points[i][0] > t) i--;
	const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
	const gap = c[0] - b[0];
	const s = (t - b[0]) / gap;
	const into = ((c[1] - a[1]) / (c[0] - a[0])) * gap;
	const out = ((d[1] - b[1]) / (d[0] - b[0])) * gap;
	const [s2, s3] = [s * s, s * s * s];
	return (
		(2 * s3 - 3 * s2 + 1) * b[1] +
		(s3 - 2 * s2 + s) * into +
		(3 * s2 - 2 * s3) * c[1] +
		(s3 - s2) * out
	);
};
export const round = (t) => ((t % 1) + 1) % 1;
/** What the drawing takes from a pose. */
export const points = (p) => ({
	hips: p.hips,
	top: p.top,
	headAt: p.headAt,
	pelvisAxes: p.pelvis.flat(),
	chestAxes: p.chest.flat(),
	headAxes: p.head.flat(),
	...Object.fromEntries(
		['sh', 'el', 'wr', 'hand', 'hp', 'kn', 'an', 'toe', 'sole'].map((k) => [k, p[k].flat()])
	)
});
export const SIDES = [1, -1];

/* ---- the cyclist ---- */
/** The bottom bracket, how long a crank is, and how far a pedal is from the middle. */
export const BB = [0, 27, 41];
export const CRANK = 17.2;
export const PEDAL = 12;
const ride = (phase, her) => {
	const t = round(phase);
	const k = her ? 0.96 : 1;
	// The pelvis rolls a little with the legs; the back and the head stay quiet.
	const roll = Math.cos(t * TAU) * 0.035;
	const hips = [Math.cos(t * TAU) * -0.7, 105, 21];
	const pelvis = axes(0, 0.5, roll);
	const chest = axes(Math.sin(t * TAU) * 0.02, 0.93, -roll * 0.5);
	const top = add(add(hips, pelvis[1], 20 * k), chest[1], 33 * k);
	const head = axes(0, 0.22, 0);
	const headAt = add(add(top, chest[1], 7), [0, 1, 0.25], 12);
	const pose = {
		t,
		hips,
		pelvis,
		chest,
		top,
		head,
		headAt,
		sh: [],
		el: [],
		wr: [],
		hand: [],
		hp: [],
		kn: [],
		an: [],
		toe: [],
		sole: [],
		pedal: []
	};
	for (const [i, s] of SIDES.entries()) {
		const sh = from(top, chest, [s * 18 * (her ? 0.85 : 1), -3.5, 2.5]);
		const hold = [s * 21, 101.5, 95];
		const [el, wr] = reachFor(sh, hold, 30 * k, 27 * k, [s * 0.75, -1, -0.15]);
		pose.sh.push(sh);
		pose.el.push(el);
		pose.wr.push(wr);
		pose.hand.push(unit([s * -0.12, -0.05, 1]));
		// The right pedal is at the top at 0 and goes ahead and down.
		const a = (t + (i ? 0.5 : 0)) * TAU;
		const pedal = [s * PEDAL, BB[1] + CRANK * Math.cos(a), BB[2] + CRANK * Math.sin(a)];
		// The heel drops on the push and lifts on the way back.
		const tilt = -0.26 + 0.2 * Math.sin(a - 0.5);
		const toe = [s * 0.06, Math.sin(tilt), Math.cos(tilt)];
		const sole = unit(cross(toe, [1, 0, 0]));
		const an = add(add(pedal, unit(toe), -12.5), sole, 10.2);
		const hp = from(hips, pelvis, [s * 9, -2.5, 0]);
		const [kn, ankle] = reachFor(hp, an, 44 * k, 43.5 * k, [s * 0.05, 0.35, 1]);
		pose.hp.push(hp);
		pose.kn.push(kn);
		pose.an.push(ankle);
		pose.toe.push(unit(toe));
		pose.sole.push(sole);
		pose.pedal.push(pedal);
	}
	return pose;
};
export const cyclist = {
	box: [-46, -188, 92, 200],
	period: 1,
	at: (phase, her) => {
		const p = ride(phase, her);
		return {
			turn: p.t,
			drops: [],
			numbers: { outfit: 0 },
			points: { ...points(p), pedal: p.pedal.flat() }
		};
	}
};

/* ---- the runner ---- */
// The angles of one leg through a stride, in degrees, from the moment the foot lands: the thigh ahead,
// the bend of the knee and how far the toes are up. The foot leaves the ground at 0.35.
const THIGH = [
	[0, 31],
	[0.1, 25],
	[0.2, 9],
	[0.33, -13],
	[0.4, -15],
	[0.5, 6],
	[0.62, 37],
	[0.74, 50],
	[0.86, 45],
	[0.95, 34]
];
const KNEE = [
	[0, 16],
	[0.12, 37],
	[0.24, 26],
	[0.34, 19],
	[0.42, 42],
	[0.52, 84],
	[0.62, 99],
	[0.74, 76],
	[0.86, 30],
	[0.94, 13]
];
const FOOT = [
	[0, 7],
	[0.14, 20],
	[0.26, 6],
	[0.35, -24],
	[0.48, -18],
	[0.62, -4],
	[0.8, 4],
	[0.92, 6]
];
const run = (phase, her) => {
	const t = round(phase);
	const k = her ? 0.95 : 1;
	const swing = Math.cos(t * TAU);
	const pelvis = axes(-swing * 0.13, 0.13, Math.sin((t - 0.02) * TAU) * 0.06);
	const chest = axes(swing * 0.17, 0.13, Math.sin((t - 0.02) * TAU) * -0.03);
	/** The leg from the hips down, for hips at [0, 0, 0]. */
	const legs = SIDES.map((s, i) => {
		const u = round(t + (i ? 0.5 : 0));
		const [a, b, c] = [THIGH, KNEE, FOOT].map((line) => (curve(line, u) * Math.PI) / 180);
		const hp = from([0, 0, 0], pelvis, [s * 8.6, -3, 0]);
		/** A direction in the plane of the leg, `v` from straight down, a little inwards. */
		const down = (v, x) => unit([s * x, -Math.cos(v), Math.sin(v)]);
		const kn = add(hp, down(a, -0.05), 44 * k);
		const an = add(kn, down(a - b, -0.07), 43.5 * k);
		const lift = a - b + c;
		const toe = unit([s * 0.1, Math.sin(lift), Math.cos(lift)]);
		const sole = unit(cross(toe, [1, 0, 0]));
		return { u, hp, kn, an, toe, sole };
	});
	/** The lowest point of a shoe. */
	const low = ({ an, toe, sole }) =>
		Math.min(...[-6.5, 8, 17].map((z) => add(add(an, sole, -9 + (z > 9 ? 1.2 : 0)), toe, z)[1]));
	// On one foot the body hangs on that foot; between two steps it flies.
	const floor = (time) => {
		const u = round(time * 2) / 2;
		const stand = 0.35;
		if (u < stand) return null;
		return (u - stand) / (0.5 - stand);
	};
	const ground = -Math.min(...legs.map(low));
	const air = floor(t);
	const high = ground + (air === null ? 0 : 7 * 4 * air * (1 - air) * 0.6);
	const hips = [Math.sin(t * TAU) * 1.3, high, 0];
	const pose = {
		t,
		hips,
		pelvis,
		chest,
		high,
		sh: [],
		el: [],
		wr: [],
		hand: [],
		hp: [],
		kn: [],
		an: [],
		toe: [],
		sole: []
	};
	pose.top = add(add(hips, pelvis[1], 20 * k), chest[1], 31 * k);
	pose.head = axes(0, 0.05, 0);
	pose.headAt = add(add(pose.top, chest[1], 7), [0, 1, 0.12], 10);
	for (const [i, s] of SIDES.entries()) {
		for (const name of ['hp', 'kn', 'an']) pose[name].push(add(legs[i][name], hips));
		pose.toe.push(legs[i].toe);
		pose.sole.push(legs[i].sole);
		// An arm goes back when the leg on its side goes ahead.
		const way = Math.cos((t + (i ? 0.5 : 0) + 0.06) * TAU);
		const sh = from(pose.top, chest, [s * 17.5 * (her ? 0.85 : 1), -4.5, 0]);
		const a = -0.28 - 0.62 * way;
		const upper = from(
			[0, 0, 0],
			chest,
			unit([s * (0.24 + 0.1 * Math.max(0, way)), -Math.cos(a), Math.sin(a)])
		);
		const el = add(sh, upper, 29 * k);
		// The lower arm is square to it and comes in front of the chest on its way ahead.
		const b = a + 1.62 - 0.12 * way;
		const lower = from(
			[0, 0, 0],
			chest,
			unit([-s * (0.34 - 0.16 * way), -Math.cos(b), Math.sin(b)])
		);
		pose.sh.push(sh);
		pose.el.push(el);
		pose.wr.push(add(el, lower, 24 * k));
		pose.hand.push(lower);
	}
	return pose;
};
export const runner = {
	box: [-46, -186, 92, 208],
	period: 1,
	at: (phase, her) => {
		const p = run(phase, her);
		return { turn: p.t, drops: [], numbers: { outfit: 1 }, points: points(p) };
	}
};
export { mix };

/* ---- you on the scale, from the front ---- */
/** The same axes for a person who looks at us: the right of the picture stays the right. */
const facing = (turn, lean, tip) =>
	axes(turn, lean, tip)
		.map(([x, y, z]) => [x, y, -z])
		.map((v, i) => (i === 2 ? v : v));
const stand = (sport, her) => {
	const k = her ? 0.95 : 1;
	const bare = sport === 2;
	const sole = bare ? 7.6 : 9;
	const pelvis = facing(0, -0.03, 0.025);
	const chest = facing(0.03, -0.05, -0.02);
	const hips = [-0.8, sole + 85.5 * k, 0];
	const pose = {
		hips,
		pelvis,
		chest,
		sh: [],
		el: [],
		wr: [],
		hand: [],
		thumb: [],
		palm: [],
		hp: [],
		kn: [],
		an: [],
		toe: [],
		sole: []
	};
	pose.top = add(add(hips, pelvis[1], 20 * k), chest[1], 31 * k);
	pose.head = facing(-0.06, 0.02, 0.02);
	pose.headAt = add(add(pose.top, chest[1], 7), [0, 1, -0.16], 11);
	for (const [i, s] of SIDES.entries()) {
		const hp = from(hips, pelvis, [s * 9, -3, 0]);
		const an = [s * (her ? 9.4 : 10.4), sole, 1];
		const [kn, ankle] = reachFor(hp, an, 44 * k, 43.5 * k, [s * 0.14, 0, -1]);
		pose.hp.push(hp);
		pose.kn.push(kn);
		pose.an.push(ankle);
		pose.toe.push(unit([s * 0.3, 0, -1]));
		pose.sole.push([0, 1, 0]);
		const sh = from(pose.top, chest, [s * 17.6 * (her ? 0.85 : 1), -4.5, -0.5]);
		pose.sh.push(sh);
		if (sport === 3 && !i) {
			// One hand holds the oar that stands on the scale.
			const wr = [OARX + 1.2, 108 * k, -12.5];
			const [el, hold] = reachFor(sh, wr, 30 * k, 26 * k, [0.25, -1, 0.9]);
			pose.el.push(el);
			pose.wr.push(hold);
			pose.hand.push(unit([0.05, 0.25, -0.97]));
			pose.thumb.push(unit([0, 0.97, 0.25]));
			pose.palm.push(unit(cross(pose.hand[i], pose.thumb[i]).map((v) => -v)));
			continue;
		}
		const el = add(sh, unit([s * 0.2, -1, 0.06]), 29.5 * k);
		const wr = add(el, unit([s * 0.03, -1, -0.24]), 25.5 * k);
		const hand = unit([-s * 0.06, -1, -0.12]);
		// The thumb points ahead and a little inwards; the palm looks at the leg.
		const out = [-s * 0.5, 0, -0.87];
		const thumb = unit(add(out, hand, -out.reduce((sum, v, n) => sum + v * hand[n], 0)));
		const palm = cross(hand, thumb).map((v) => v * s);
		pose.el.push(el);
		pose.wr.push(wr);
		pose.hand.push(hand);
		pose.thumb.push(thumb);
		pose.palm.push(palm[0] * s < 0 ? palm : palm.map((v) => -v));
	}
	return pose;
};
/** Where the oar stands, as in athlete.glsl. */
const OARX = 39;
/** You in the clothes of a sport: 0 ride, 1 run, 2 swim, 3 row. */
export const athlete = (sport) => ({
	box: sport === 3 ? [-42, -222, 98, 240] : [-42, -190, 84, 208],
	period: 1,
	at: (_, her) => {
		const p = stand(sport, her);
		return {
			turn: 0,
			drops: [],
			numbers: { held: sport === 3 ? 1 : 0 },
			points: { ...points(p), thumb: p.thumb.flat(), palm: p.palm.flat() }
		};
	}
});

/* ---- the cat ---- */
/** Where the tail lies, from its root to its end. */
const TAIL = [
	[-2, 3, 10],
	[-9, 2.4, 11.5],
	[-14.5, 2.2, 7],
	[-15.5, 2.2, 0.5],
	[-13.5, 2.4, -5],
	[-9.5, 2.8, -8.5]
];
/** One moment of the cat: its tail at `phase`, and whether its eyes are shut. */
const sits = (phase, blink) => {
	const t = round(phase) * TAU;
	/** The end of the tail goes up and down and a little aside; the root lies still. */
	const moved = TAIL.map(([x, y, z], i) => {
		const loose = (i / 5) ** 2;
		return [
			x + loose * 2.2 * Math.sin(t - i * 0.5),
			y + loose * (3.2 + 3.4 * Math.sin(t - i * 0.55 + 0.8)),
			z
		];
	});
	return {
		turn: round(phase),
		drops: [],
		numbers: { blink, breath: 0 },
		points: { tail: moved.flat() }
	};
};
/** The cat with its eyes open and shut, and apart from that the part where its tail moves. */
export const cat = {
	box: [-25, -38, 46, 42],
	period: 1,
	at: (phase) => sits(0, phase >= 0.5 ? 1 : 0)
};
export const tail = { box: [-25, -20, 31, 23], period: 1, at: (phase) => sits(phase, 0) };
