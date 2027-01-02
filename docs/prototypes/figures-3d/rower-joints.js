// SPDX-License-Identifier: Apache-2.0
// Where the rower, the seat and the oars are at a moment of the stroke, in centimetres: x to the
// right, y up out of the water, z ahead. A rower sits with the back to the goal, so the feet are at
// the smaller z and the face looks at you. The legs, the back and the arms follow the real order: on
// the pull legs, back, arms; on the way back arms, back, legs.
import { mix, unit, reachFor } from './swimmer-joints.js';

const TAU = 2 * Math.PI;
/** From 0 to 1 between two moments, soft at both ends. */
const ease = (a, b, t) => {
	const s = Math.min(1, Math.max(0, (t - a) / (b - a)));
	return s * s * (3 - 2 * s);
};
/** The pin that an oar turns on, its length inside and outside, and the ankles. */
const PIN = [80, 27, -12];
const [INNER, OUTER] = [80, 124];
const ANKLE = [7, 17, -60];

/** Everything at `phase`: 0 is the catch, 0.38 the finish of the pull. */
export const pose = (phase, her = false) => {
	const t = ((phase % 1) + 1) % 1;
	const k = her ? 0.95 : 1;
	/** 1 when that part of the body is at the end of the pull. */
	const part = (a, b, c, d) => (t < 0.45 ? ease(a, b, t) : 1 - ease(c, d, t));
	const legs = part(0.01, 0.27, 0.64, 0.97);
	const back = part(0.12, 0.35, 0.52, 0.72);
	const arms = part(0.2, 0.38, 0.43, 0.58);
	const hips = [0, 27, -15 + 39 * legs];
	const lean = (-0.5 + 0.84 * back) * 1;
	/** Up along the back. */
	const spine = [0, Math.cos(lean), Math.sin(lean)];
	const top = hips.map((v, i) => v + spine[i] * 49 * k);
	const shoulder = [18.5 * (her ? 0.9 : 1), top[1] - 1, top[2] - 4 + 3 * back];
	/** How deep the blade is: in the water on the pull, free on the way back. */
	const wet = ease(0.955, 1, t) + (t < 0.5 ? 1 - ease(0.37, 0.415, t) : 0);
	const tip = mix([0, 15, 0], [0, -7, 0], Math.min(1, wet))[1];
	const dip = (PIN[1] - tip) / (OUTER + 20);
	/** The handle for an angle of the oar. */
	const handle = (a) => [
		PIN[0] - INNER * Math.cos(a),
		PIN[1] + INNER * dip,
		PIN[2] - INNER * Math.sin(a)
	];
	// The oar stands where the arms can just hold it.
	const reach = (58.5 - 19 * arms) * k;
	let [low, high] = [-0.75, 1.25];
	for (let i = 0; i < 30; i++) {
		const a = (low + high) / 2;
		const far = Math.hypot(...handle(a).map((v, n) => v - shoulder[n]));
		if (far > reach) high = a;
		else low = a;
	}
	const angle = low;
	const grip = handle(angle);
	// The left hand goes a little over the right one where the handles cross.
	const along = unit([Math.cos(angle), -dip, Math.sin(angle)]);
	const held = grip.map((v, i) => v + along[i] * 6);
	const [elbow, wrist] = reachFor(
		shoulder,
		held,
		30 * k,
		29 * k,
		mix([0.35, -1, 0.1], [0.75, -0.55, 0.75], arms)
	);
	const [knee] = reachFor([8.5, hips[1], hips[2]], ANKLE, 44 * k, 43.5 * k, [0.16, 1, -0.1]);
	const end = PIN.map((v, i) => v + along[i] * OUTER);
	/** The blade stands upright in the water and lies flat in the air. */
	const flat = ease(0.395, 0.45, t) * (1 - ease(0.84, 0.94, t));
	return { t, hips, top, shoulder, elbow, wrist, knee, grip, end, along, flat, angle, spine, wet };
};
/** Drops: off the blades on their way back, and thrown up where they go in and come out. */
const drops = (phase, her) => {
	const list = [];
	const now = pose(phase, her);
	for (const side of [-1, 1]) {
		for (let i = 0; i < 5; i++) {
			const born = 0.44 + i * 0.07;
			const age = (now.t - born) / 0.1;
			if (age < 0 || age > 1) continue;
			const { end } = pose(born, her);
			list.push([side * (end[0] + 12 - i * 5), end[1] * (1 - age * age), end[2] - age * 12, 1.9]);
		}
		for (const [born, many, strong] of [
			[0.965, 4, 1],
			[0.385, 4, 0.8]
		])
			for (let i = 0; i < many; i++) {
				const age = ((now.t - born + 1) % 1) / 0.12;
				if (age > 1) continue;
				const { end } = pose(born, her);
				const way = (i / many) * TAU + 0.5;
				list.push([
					side * (end[0] + 18 + Math.cos(way) * (6 + 22 * age)),
					4 * (17 + 7 * (i % 3)) * strong * age * (1 - age),
					end[2] + Math.sin(way) * (4 + 15 * age) - 20 * age,
					2.5 - 0.5 * (i % 3)
				]);
			}
	}
	return list.slice(0, 20);
};
/** What the drawing of the rower needs: its box in cm, and its numbers at a moment of the stroke. */
export const rower = {
	box: [-268, -142, 536, 286],
	period: 350,
	at: (phase, her) => {
		const p = pose(phase, her);
		const both = ([x, y, z]) => [x, y, z, -x, y, z];
		return {
			turn: p.t,
			drops: drops(phase, her),
			numbers: { flatBlade: p.flat, wetBlade: p.wet },
			points: {
				hips: p.hips,
				top: p.top,
				spine: p.spine,
				sh: both(p.shoulder),
				el: both(p.elbow),
				wr: both(p.wrist),
				kn: both(p.knee),
				grip: both(p.grip),
				end: both(p.end),
				pin: both(PIN),
				ankle: both(ANKLE)
			}
		};
	}
};
