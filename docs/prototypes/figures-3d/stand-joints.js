// SPDX-License-Identifier: Apache-2.0
// You on the scale, from the front: at ease, with your weight on one leg, a little turned, and your
// face to us. In centimetres for a person of 1.82 m; the drawing makes her 7% smaller. x to the
// right of the picture, y up from the scale, z away from us. Side 0 is the right of the picture.
import { reachFor, unit } from './swimmer-joints.js';
import { add, axes, cross, from, points, SIDES } from './land-joints.js';

/** The axes of a part of a person who looks at us: its right is the right of the picture. */
const facing = (turn, lean, tip) => axes(turn, lean, tip).map(([x, y, z]) => [x, y, -z]);
/** What is left of a direction that is square to another one. */
const square = (v, to) => unit(add(v, to, -v.reduce((sum, a, i) => sum + a * to[i], 0)));
/** Where the oar stands, as in stand.glsl. */
const OAR = [39, -17];

/** How an arm hangs, rests on the hip, holds the oar or carries the helmet. */
const ARMS = {
	hang: (s, sh) => {
		const el = add(sh, unit([s * 0.17, -1, 0.1]), 30);
		const wr = add(el, unit([s * 0.02, -1, -0.3]), 25.5);
		const hand = unit([-s * 0.1, -1, -0.16]);
		const thumb = square([-s * 0.8, 0, -0.6], hand);
		return { el, wr, hand, thumb, curl: 0.45 };
	},
	hip: (s, sh, { hips, pelvis }) => {
		const wrist = from(hips, pelvis, s > 0 ? [22.6, 11.5, -2] : [-22, 11.5, 3.5]);
		const [el, wr] = reachFor(sh, wrist, 30, 25.5, [s, -0.1, 0.25]);
		const hand = unit([-s * 0.5, -0.62, -0.62]);
		return { el, wr, hand, thumb: square([s * 0.1, 0.9, 0.3], hand), curl: 0.12 };
	},
	oar: (s, sh) => {
		const [el, wr] = reachFor(sh, [OAR[0] + 1.2, 109, OAR[1] + 4.5], 30, 26, [0.35, -1, 0.9]);
		const hand = unit([0.05, 0.25, -0.97]);
		return { el, wr, hand, thumb: square([0, 0.97, 0.25], hand), curl: 1 };
	},
	helmet: (s, sh) => {
		const [el, wr] = reachFor(sh, [s * 35, 101, -9], 30, 25.5, [s, -0.2, 0.5]);
		// The hand lies under the helmet, with the thumb in front of its edge.
		const hand = unit([-s * 0.86, -0.1, -0.42]);
		return { el, wr, hand, thumb: square([0, 0.45, -0.9], hand), curl: 0.2 };
	}
};
/** What the arms do in every sport: on the right and on the left of the picture. */
const DOES = [
	['hang', 'helmet'],
	['hang', 'hip'],
	['hang', 'hip'],
	['oar', 'hip']
];

const pose = (sport, her) => {
	const sole = sport === 2 ? 7.4 : 9.6;
	const pelvis = facing(-0.16, -0.02, her ? -0.085 : -0.065);
	const chest = facing(-0.27, -0.045, 0.05);
	const head = facing(-0.1, 0.0, -0.045);
	const hips = [her ? -2.6 : -1.9, sole + 87.3, 0];
	const top = add(add(hips, pelvis[1], 22), chest[1], 31);
	const p = { hips, pelvis, chest, head, top };
	p.headAt = add(add(top, chest[1], 6), [0.02, 1, -0.2], her ? 13.6 : 13.2);
	for (const k of [
		'sh',
		'el',
		'wr',
		'hand',
		'thumb',
		'palm',
		'hp',
		'kn',
		'an',
		'toe',
		'sole',
		'curl'
	])
		p[k] = [];
	for (const [i, s] of SIDES.entries()) {
		// The leg on the right rests: its knee bends and its foot stands ahead and turned out.
		const hp = from(hips, pelvis, [s * (her ? 9.2 : 8.8), -3.5, 0]);
		const toe = unit(i ? [-0.24, 0, -1] : [0.5, 0, -1]);
		const ankle = i ? [-8.6, sole, 1.5] : [12.4, sole, -5];
		const [kn, an] = reachFor(hp, ankle, 43, 42, add(toe, [0, 0, 0]));
		p.hp.push(hp);
		p.kn.push(kn);
		p.an.push(an);
		p.toe.push(toe);
		p.sole.push([0, 1, 0]);
		const sh = from(top, chest, [s * (her ? 15.6 : 17.4), her ? -5.4 : -5, -0.5]);
		const arm = ARMS[DOES[sport][i]](s, sh, p);
		const palm = cross(arm.hand, arm.thumb).map((v) => -v * s);
		p.sh.push(sh);
		for (const k of ['el', 'wr', 'hand', 'thumb']) p[k].push(arm[k]);
		p.palm.push(palm);
		p.curl.push(arm.curl);
	}
	return p;
};
/** You in the clothes of a sport: 0 ride, 1 run, 2 swim, 3 row. */
export const athlete = (sport) => ({
	box: sport === 3 ? [-46, -222, 102, 240] : [-46, -190, 92, 208],
	parts: ['person', 'clothes', 'stand'],
	outfit: sport,
	front: true,
	period: 1,
	at: (_, her) => {
		const p = pose(sport, her);
		return {
			turn: 0,
			drops: [],
			numbers: { curl0: p.curl[0], curl1: p.curl[1] },
			points: { ...points(p), thumb: p.thumb.flat(), palm: p.palm.flat() }
		};
	}
});
