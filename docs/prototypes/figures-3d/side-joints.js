// SPDX-License-Identifier: Apache-2.0
// Everyone again, seen from the side: what is ahead is on the right of the picture. The pose shows how
// hard the day is. Centimetres, as in land-joints.js.
import { joints, drops as splashes, unit, reachFor } from './swimmer-joints.js';
import { pose as stroke } from './rower-joints.js';
import {
	add,
	axes,
	BB,
	CRANK,
	cross,
	from,
	PEDAL,
	points,
	round,
	runner,
	SIDES
} from './land-joints.js';

const TAU = 2 * Math.PI;
/** The hands on the hoods, and on the flat part of the bars. */
const HOODS = (s) => [s * 21, 101.5, 95];
const TOPS = (s) => [s * 13, 99.5, 86.5];
/** How you sit on the bike on each kind of day. */
const RIDES = {
	steady: { hips: [0, 104.5, 23], lean: [0.78, 1.02], head: 0.2, hold: HOODS },
	easy: { hips: [0, 104.5, 21.5], lean: [0.52, 0.8], head: 0.08, hold: TOPS },
	climb: { hips: [0, 115, 41], lean: [0.66, 0.8], head: 0.12, hold: HOODS, low: 0.35 },
	wait: { hips: [3, 95, 43], lean: [0.16, 0.42], head: -0.02, hold: HOODS, stands: true },
	won: { hips: [0, 104.5, 19], lean: [-0.02, -0.06], head: -0.24, arms: true }
};
/** All joints of a cyclist at a moment of the turn of the pedals. */
const ride = (phase, her, how) => {
	const t = round(phase);
	const k = her ? 0.96 : 1;
	const pelvis = axes(0, how.lean[0]);
	const chest = axes(0, how.lean[1]);
	// Out of the saddle the body goes up and down a little with every push.
	const hips = add(how.hips, [0, how.low ? 1.6 * Math.cos(2 * t * TAU) : 0, 0]);
	const top = add(add(hips, pelvis[1], 20 * k), chest[1], 33 * k);
	const p = { t, hips, pelvis, chest, top, head: axes(0, how.head) };
	p.headAt = add(add(top, chest[1], 7), unit([0, 1, 0.25 - how.head * -0.2]), 12);
	for (const name of ['sh', 'el', 'wr', 'hand', 'hp', 'kn', 'an', 'toe', 'sole', 'pedal'])
		p[name] = [];
	for (const [i, s] of SIDES.entries()) {
		const sh = from(top, chest, [s * 18 * (her ? 0.85 : 1), -3.5 + (how.arms ? 3 : 0), 2.5]);
		const hold = how.arms ? add(sh, [s * 20, 47, 4 + 22 * s]) : how.hold(s);
		const [el, wr] = reachFor(
			sh,
			hold,
			30 * k,
			27 * k,
			how.arms ? [s, -0.2, -0.3] : [s * 0.75, -1, -0.15]
		);
		p.sh.push(sh);
		p.el.push(el);
		p.wr.push(wr);
		p.hand.push(how.arms ? unit([s * 0.25, 1, 0.3 * s]) : unit([s * -0.12, -0.05, 1]));
		// The pedal on the right is at the top at 0 and goes ahead and down.
		const a = (t + (i ? 0.5 : 0)) * TAU;
		const pedal = [s * PEDAL, BB[1] + CRANK * Math.cos(a), BB[2] + CRANK * Math.sin(a)];
		const stands = how.stands && !i;
		const tilt = stands ? 0 : (how.low ?? 0.26) * -1 + 0.2 * Math.sin(a - 0.5);
		const toe = stands ? [0.16, 0, 1] : [s * 0.06, Math.sin(tilt), Math.cos(tilt)];
		const sole = unit(cross(toe, [1, 0, 0]));
		const an = stands ? [19, 9, 46] : add(add(pedal, unit(toe), -12.5), sole, 10.2);
		const hp = from(hips, pelvis, [s * 9, -2.5, 0]);
		const [kn, ankle] = reachFor(hp, an, 44 * k, 43.5 * k, [s * 0.05, 0.35, 1]);
		p.hp.push(hp);
		p.kn.push(kn);
		p.an.push(ankle);
		p.toe.push(unit(toe));
		p.sole.push(sole);
		p.pedal.push(pedal);
	}
	return p;
};
const RIDER = ['person', 'clothes', 'face', 'cyclist'];
/**
 * A cyclist in one of the poses. `still` is the best moment for a picture that stands still, `high` is
 * room above the head, and `moving` is how many pixels per cm the pictures of a full turn have.
 */
const cyclist = (how, still, high = 0, moving = 0) => ({
	moving,
	parts: RIDER,
	outfit: 0,
	box: [-44, -198 - high, 190, 212 + high],
	period: 1,
	still,
	at: (phase, her) => {
		const p = ride(phase, her, how);
		return {
			turn: p.t,
			drops: [],
			numbers: { outfit: 0, alone: 0 },
			points: { ...points(p), pedal: p.pedal.flat() }
		};
	}
});
/** The bike on its own, with the helmet on the bars. */
const bike = {
	...cyclist(RIDES.steady, 0.3),
	at: (phase, her) => {
		const p = ride(phase, her, RIDES.steady);
		p.headAt = [22, 100, 104];
		p.head = axes(0.2, 0.35, 0.15);
		return {
			turn: p.t,
			drops: [],
			numbers: { outfit: 0, alone: 1 },
			points: { ...points(p), pedal: p.pedal.flat() }
		};
	}
};
/** A runner; with `won` the arms are up, as over a finish line. */
const runs = (still, won) => ({
	parts: ['person', 'clothes', 'face', 'runner'],
	outfit: 1,
	box: [-92, -196 - (won ? 26 : 0), 184, 210 + (won ? 26 : 0)],
	period: 1,
	still,
	moving: won ? 0 : 1.9,
	at: (phase, her) => {
		const now = runner.at(phase, her);
		if (!won) return now;
		const k = her ? 0.95 : 1;
		const p = now.points;
		for (const [i, s] of SIDES.entries()) {
			const sh = add(p.sh.slice(i * 3, i * 3 + 3), [0, 3, 0]);
			const [el, wr] = reachFor(sh, add(sh, [s * 20, 45, 4 + 20 * s]), 29 * k, 24 * k, [
				s,
				0,
				-0.3
			]);
			p.sh.splice(i * 3, 3, ...sh);
			p.el.splice(i * 3, 3, ...el);
			p.wr.splice(i * 3, 3, ...wr);
			p.hand.splice(i * 3, 3, ...unit([s * 0.25, 1, 0.25 * s]));
		}
		return now;
	}
});

/** A runner who waits: upright, the feet on the ground and the hands on the hips. */
const waits = (_, her) => {
	const k = her ? 0.95 : 1;
	const [pelvis, chest] = [axes(0.06, 0.02), axes(-0.03, 0.03)];
	const hips = [0, 86.9 * k + 10.5, 0];
	const top = add(add(hips, pelvis[1], 20 * k), chest[1], 31 * k);
	const p = { ...empty(), hips, top, pelvis, chest, head: axes(0, 0.04) };
	p.headAt = add(add(top, chest[1], 7), [0, 1, 0.12], 10);
	for (const [i, s] of SIDES.entries()) {
		const sh = from(top, chest, [s * 17.5 * (her ? 0.85 : 1), -4.5, 0]);
		const hold = add(hips, [s * 15.5, 12, 2]);
		const [el, wr] = reachFor(sh, hold, 29 * k, 24 * k, [s * 0.9, 0, -0.75]);
		p.sh.push(sh);
		p.el.push(el);
		p.wr.push(wr);
		p.hand.push(unit([-s * 0.35, -0.5, 0.8]));
		const hp = add(hips, [s * 9 * k, -2, 0]);
		const [kn, an] = reachFor(hp, [s * 10, 9, i ? 6 : -7], 44 * k, 43.5 * k, [s * 0.15, 0, 1]);
		p.hp.push(hp);
		p.kn.push(kn);
		p.an.push(an);
		p.toe.push(unit([s * 0.2, 0, 1]));
		p.sole.push([0, 1, 0]);
	}
	return { turn: 0, drops: [], numbers: { outfit: 1 }, points: points(p) };
};

/* ---- swimming, rowing and resting: the body of athlete.glsl ---- */
/** The part of `v` that is square to `way`, as a direction. */
const square = (v, way) => {
	const d = v.reduce((sum, x, i) => sum + x * way[i], 0);
	return unit(v.map((x, i) => x - d * way[i]));
};
const empty = () =>
	Object.fromEntries(
		['sh', 'el', 'wr', 'hand', 'thumb', 'palm', 'hp', 'kn', 'an', 'toe', 'sole'].map((k) => [k, []])
	);
/** Puts a hand on: the way of the fingers, of the thumb, and the side where the palm looks. */
const hand = (p, way, thumb, looks) => {
	const a = unit(way);
	const b = square(thumb, a);
	const c = cross(a, b);
	p.hand.push(a);
	p.thumb.push(b);
	p.palm.push(c.reduce((sum, v, i) => sum + v * looks[i], 0) < 0 ? c.map((v) => -v) : c);
};
const body = (p, more) => ({
	...points(p),
	thumb: p.thumb.flat(),
	palm: p.palm.flat(),
	loose: [0, -2, -14, 0, -14, -14],
	...more
});
/** The three directions of a part that lies along `up` with its front to `front`. */
const lying = (up, front) => {
	const u = unit(up);
	const f = square(front, u);
	return [cross(u, f), u, f];
};

/** A front crawl; y = 0 is the surface. */
const swims = (phase, her) => {
	const k = her ? 0.95 : 1;
	const j = joints(phase, her);
	/** The front of the body looks down, and turns to the side of the arm under water. */
	const down = (roll) => [Math.sin(roll), -Math.cos(roll), 0];
	const chest = lying([0, 0.07, 1], down(j.roll));
	const pelvis = lying([0, 0.13, 1], down(j.roll * 0.5));
	const top = [0, -5, 6];
	const hips = add(add(top, chest[1], -33 * k), pelvis[1], -20 * k);
	const p = { ...empty(), hips, top, chest, pelvis };
	p.head = lying([0, 0.34, 1], down(j.head * 1.25));
	p.headAt = add(add(top, chest[1], 9), p.head[1], 10.5);
	for (const [i, s] of SIDES.entries()) {
		const arm = j.arms[i];
		const reach = Math.max(0, arm.shoulder[2] - 1);
		const sh = from(top, chest, [s * 17 * (her ? 0.86 : 1), -4 + reach * 0.8, 0]);
		const middle = arm.shoulder.map((v, n) => (v + arm.wrist[n]) / 2);
		const pole = arm.elbow.map((v, n) => v - middle[n]);
		const [el, wr] = reachFor(sh, arm.wrist, 30 * k, 26 * k, pole);
		p.sh.push(sh);
		p.el.push(el);
		p.wr.push(wr);
		hand(p, arm.hand, [-s, 0, 0.2], [0, -1, -0.6]);
		const leg = j.legs[i];
		const hp = from(hips, pelvis, [s * 8.5, -3, 0]);
		const an = add(leg.ankle, [0, 0, hp[2] - leg.hip[2] - 2]);
		const [kn, ankle] = reachFor(hp, an, 44 * k, 43.5 * k, [0, -1, 0]);
		const toe = unit(leg.toe.map((v, n) => v - leg.ankle[n]));
		p.hp.push(hp);
		p.kn.push(kn);
		p.an.push(ankle);
		p.toe.push(toe);
		p.sole.push(unit(cross(toe, [1, 0, 0])));
	}
	return {
		turn: j.turn,
		drops: splashes(j),
		numbers: { held: 0, radius: 132 },
		points: body(p, { middle: [0, -6, -36] })
	};
};

/** One stroke in a single boat. The rower looks back, so the front is at the smaller z. */
const rows = (phase, her) => {
	const k = her ? 0.95 : 1;
	const now = stroke(phase, her);
	const lean = Math.atan2(now.spine[2], now.spine[1]);
	const back = (a) => lying([0, Math.cos(a), Math.sin(a)], [0, 0, -1]).map((v) => v);
	const pelvis = back(lean * 0.8);
	const chest = back(lean * 1.1 - 0.1);
	const hips = add(now.hips, [0, 3, 0]);
	const top = add(add(hips, pelvis[1], 20 * k), chest[1], 33 * k);
	const p = { ...empty(), hips, top, pelvis, chest };
	p.head = back(lean * 0.3 - 0.02);
	p.headAt = add(add(top, chest[1], 7), [0, 1, -0.16], 12);
	const both = ([x, y, z]) => [x, y, z, -x, y, z];
	for (const s of SIDES) {
		const flip = ([x, y, z]) => [x * s, y, z];
		const along = flip(now.along);
		const sh = from(top, chest, [s * 17.6 * (her ? 0.85 : 1), -4, 1]);
		const hold = flip(now.grip.map((v, n) => v + now.along[n] * 5));
		// The fingers go over the handle, the palm looks down.
		const way = square(unit([0, -0.25, -1]), along);
		const wrist = add(add(hold, way, -7.2), [0, 2, 0]);
		const elbow = now.elbow.map((v, n) => v - (now.shoulder[n] + now.wrist[n]) / 2);
		const [el, wr] = reachFor(sh, wrist, 30 * k, 27 * k, flip(elbow));
		p.sh.push(sh);
		p.el.push(el);
		p.wr.push(wr);
		hand(
			p,
			way,
			along.map((v) => -v),
			[0, -1, 0]
		);
		const hp = from(hips, pelvis, [s * 9, -2, 0]);
		const [kn, an] = reachFor(hp, [s * 7, 25, -58], 44 * k, 43.5 * k, [s * 0.16, 1, -0.1]);
		const toe = unit([s * 0.05, 0.7, -0.72]);
		p.hp.push(hp);
		p.kn.push(kn);
		p.an.push(an);
		p.toe.push(toe);
		p.sole.push(unit([0, 0.72, 0.7]));
	}
	return {
		turn: now.t,
		drops: [],
		numbers: { held: 0, radius: 92, flatBlade: now.flat },
		points: body(p, {
			middle: [0, 62, -8],
			grip: both(now.grip),
			end: both(now.end),
			pin: both([80, 27, -12]),
			loose: [0, -1, -14.5, 0, -13, -15]
		})
	};
};

/** The same stroke on a rowing machine: both hands on one short bar, right ahead of you. */
const pulls = (phase, her) => {
	const k = her ? 0.95 : 1;
	const now = rows(phase, her);
	const { points: at } = now;
	const bar = [0, 1, 2].map((n) => (at.wr[n] + at.wr[n + 3]) / 2);
	const p = empty();
	for (const [i, s] of SIDES.entries()) {
		const sh = at.sh.slice(i * 3, i * 3 + 3);
		const wrist = [s * 10, bar[1] + 3, bar[2]];
		const [el, wr] = reachFor(sh, wrist, 30 * k, 27 * k, [s * 0.7, -1, 0.5]);
		p.el.push(el);
		p.wr.push(wr);
		hand(p, [0, -0.25, -1], [-s, 0, 0], [0, -1, 0]);
	}
	for (const name of ['el', 'wr', 'hand', 'thumb', 'palm']) at[name] = p[name].flat();
	return now;
};

/** A day off: on your back in a hammock, one arm behind your head and one over the edge. */
const rests = (_, her) => {
	const k = her ? 0.96 : 1;
	const back = (a) => lying([0, Math.cos(a), -Math.sin(a)], [0, 1, 0.3]);
	const pelvis = back(1.3);
	const chest = back(1.02);
	const hips = [0, 55, 12];
	const top = add(add(hips, pelvis[1], 20 * k), chest[1], 33 * k);
	const p = { ...empty(), hips, top, pelvis, chest };
	p.head = back(0.62);
	p.headAt = add(add(top, chest[1], 7), p.head[1], 11);
	const sh = SIDES.map((s) => from(top, chest, [s * 17.6 * (her ? 0.85 : 1), -4, 0]));
	const wrists = [[39, 34, -40], add(p.headAt, [-9, -6, -9])];
	const poles = [
		[1, 0.3, 0.2],
		[-1, 0.5, -0.2]
	];
	const feet = [
		[13, 62, 62],
		[-8, 68, 92]
	];
	for (const [i, s] of SIDES.entries()) {
		const [el, wr] = reachFor(sh[i], wrists[i], 30 * k, 26 * k, poles[i]);
		p.sh.push(sh[i]);
		p.el.push(el);
		p.wr.push(wr);
		if (i) hand(p, [0.9, 0, 0.2], [0, 1, 0], [0, 0.2, 1]);
		else hand(p, [0, -1, 0.1], [0, 0, 1], [-1, 0, 0]);
		const hp = from(hips, pelvis, [s * 9, -3, 0]);
		const [kn, an] = reachFor(hp, feet[i], 44 * k, 43.5 * k, [s * 0.1, 1, 0]);
		p.hp.push(hp);
		p.kn.push(kn);
		p.an.push(an);
		p.toe.push(unit(i ? [-0.2, 0.75, 0.65] : [0.1, 0.05, 1]));
		p.sole.push(unit(i ? [0, 0.65, -0.75] : [0, 1, -0.05]));
	}
	return {
		turn: 0,
		drops: [],
		numbers: { held: 0, radius: 105 },
		points: body(p, { middle: [0, 72, 18], loose: [3, -4, -13, 6, -16, -12] })
	};
};
const BODY = ['person', 'clothes', 'face'];
/** All the figures from the side, by name. */
export const SIDE = {
	'side-steady': cyclist(RIDES.steady, 0.3, 0, 1.9),
	'side-easy': cyclist(RIDES.easy, 0.28, 0, 1.9),
	'side-climb': cyclist(RIDES.climb, 0.2, 0, 1.9),
	'side-wait': cyclist(RIDES.wait, 0.62),
	'side-won': cyclist(RIDES.won, 0.3, 26),
	'side-bike': bike,
	'side-run': runs(0.42),
	'side-ran': runs(0.42, true),
	'side-stands': { ...runs(0.42), moving: 0, at: waits },
	'side-swim': {
		parts: [...BODY, 'athlete'],
		outfit: 2,
		defs: { PITCH: '0.03', GROUND: '0.0' },
		box: [-166, -52, 262, 116],
		period: 110,
		still: 0.3,
		moving: 1.9,
		at: swims
	},
	'side-above': {
		parts: [...BODY, 'athlete'],
		outfit: 2,
		defs: { PITCH: '1.05', GROUND: '0.0', WET: '' },
		box: [-166, -76, 262, 152],
		period: 110,
		still: 0.46,
		moving: 2.2,
		at: swims
	},
	'side-row': {
		parts: [...BODY, 'boat', 'athlete'],
		outfit: 3,
		defs: { PITCH: '0.07', GROUND: '0.0', BOAT: '' },
		box: [-262, -136, 524, 186],
		period: 350,
		still: 0.14,
		moving: 1.5,
		at: rows
	},
	'side-machine': {
		parts: [...BODY, 'athlete'],
		outfit: 3,
		defs: { PITCH: '0.07', GROUND: '0.0' },
		box: [-90, -136, 180, 136],
		period: 350,
		still: 0.2,
		at: pulls
	},
	'side-rest': {
		parts: [...BODY, 'rest', 'athlete'],
		outfit: 1,
		defs: { PITCH: '0.07', GROUND: '0.3', REST: '' },
		box: [-180, -186, 360, 200],
		period: 1,
		still: 0,
		at: rests
	}
};
