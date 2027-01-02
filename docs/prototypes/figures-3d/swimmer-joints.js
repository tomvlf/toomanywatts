// SPDX-License-Identifier: Apache-2.0
// Where every joint of a front crawl is at a moment of the stroke, in centimetres: x to the right,
// y up out of the water, z ahead. One turn of `phase` is one stroke of both arms, with six kicks.
const TAU = 2 * Math.PI;
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const size = (a) => Math.hypot(...a);
export const unit = (a) => a.map((v) => v / (size(a) || 1));
/** The way of the right wrist through one stroke: the moment, and where it is. */
const WAY = [
	[0, [19, 0, 64]],
	[0.1, [18, -8, 68]],
	[0.24, [23, -22, 56]],
	[0.36, [22, -40, 26]],
	[0.47, [16, -40, -6]],
	[0.56, [23, -20, -34]],
	[0.62, [30, 1, -38]],
	[0.7, [42, 9, -24]],
	[0.79, [50, 10, 6]],
	[0.88, [43, 8, 36]],
	[0.95, [28, 5, 58]]
];
/** The wrist at a moment, along a smooth closed line through WAY. */
const wristAt = (t) => {
	const n = WAY.length;
	const get = (j) => {
		const k = (j + n) % n;
		return [WAY[k][0] + Math.floor(j / n), WAY[k][1]];
	};
	let i = n - 1;
	while (WAY[i][0] > t) i--;
	const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
	const gap = c[0] - b[0];
	const s = (t - b[0]) / gap;
	return b[1].map((v, k) => {
		const into = ((c[1][k] - a[1][k]) / (c[0] - a[0])) * gap;
		const out = ((d[1][k] - v) / (d[0] - b[0])) * gap;
		const [s2, s3] = [s * s, s * s * s];
		return (
			(2 * s3 - 3 * s2 + 1) * v +
			(s3 - 2 * s2 + s) * into +
			(3 * s2 - 2 * s3) * c[1][k] +
			(s3 - s2) * out
		);
	});
};
/** 1 at `mid`, 0 from `half` away on, around the circle of one stroke. */
export const near = (t, mid, half) => {
	const far = Math.abs(((((t - mid) % 1) + 1.5) % 1) - 0.5);
	return far < half ? 0.5 + 0.5 * Math.cos((far / half) * Math.PI) : 0;
};
/** Elbow and wrist for a shoulder, with the elbow on the side of `pole`. */
export const reachFor = (from, to, one, two, pole) => {
	let way = to.map((v, i) => v - from[i]);
	const gap = Math.min(size(way), (one + two) * 0.985);
	const u = unit(way);
	way = u.map((v) => v * gap);
	const along = (gap * gap + one * one - two * two) / (2 * gap);
	const off = Math.sqrt(Math.max(0, one * one - along * along));
	const dot = pole.reduce((sum, v, i) => sum + v * u[i], 0);
	const out = unit(pole.map((v, i) => v - dot * u[i]));
	return [from.map((v, i) => v + u[i] * along + out[i] * off), from.map((v, i) => v + way[i])];
};

/** All joints at `phase`; `her` is a little narrower. */
export const joints = (phase, her = false) => {
	const turn = ((phase % 1) + 1) % 1;
	const wide = her ? 17 : 19.5;
	/** How far the body rolls, in radians: the side of the arm in the air is up. */
	const roll = 0.52 * Math.cos((turn - 0.77) * TAU);
	const spin = ([x, y, z], a) => [
		x * Math.cos(a) - y * Math.sin(a),
		x * Math.sin(a) + y * Math.cos(a),
		z
	];
	const arms = [1, -1].map((side) => {
		const t = (turn + (side < 0 ? 0.5 : 0)) % 1;
		const reach = near(t, 0.08, 0.36);
		const own = spin([side * (wide - 2 * reach), -4, 1 + 9 * reach], roll);
		const from = [own[0] * side, own[1], own[2]];
		const air = near(t, 0.78, 0.26);
		// In the air the elbow is the highest point; under water it stays wide and high.
		const pole = mix([0.9, 0.45, 0.25], [0.3, 1, -0.2], air);
		const k = her ? 0.93 : 1;
		const [elbow, wrist] = reachFor(
			from,
			wristAt(t).map((v) => v * k),
			30 * k,
			26 * k,
			pole
		);
		const fore = unit(wrist.map((v, i) => v - elbow[i]));
		// The hand hangs loose in the air and points ahead and down where it goes in.
		const into = near(t, 0.96, 0.14);
		const hand = unit(
			mix(mix(fore, [0.02, -0.75, 0.25], 0.45 * air), [-0.05, -0.42, 0.9], 0.8 * into)
		);
		const flip = ([x, y, z]) => [x * side, y, z];
		return {
			side,
			t,
			air,
			shoulder: flip(from),
			elbow: flip(elbow),
			wrist: flip(wrist),
			hand: flip(hand)
		};
	});
	const legs = [1, -1].map((side) => {
		const kick = Math.sin(turn * 3 * TAU + (side > 0 ? 0 : Math.PI));
		const late = Math.sin(turn * 3 * TAU + (side > 0 ? 0 : Math.PI) - 1);
		const hip = spin([side * 8.5, -2, -64], roll * 0.5);
		hip[1] -= 13;
		return {
			hip,
			knee: [hip[0] * 0.95, -18 + 5 * kick, -106],
			ankle: [hip[0] * 0.82, -17 + 9 * late, -146],
			toe: [hip[0] * 0.62, -17 + 14 * late, -167]
		};
	});
	// Breathing: the face turns out to the right while the right arm is in the air.
	const breath = near(turn, 0.72, 0.24);
	const head = 0.25 * roll + 0.85 * breath;
	return { turn, roll, arms, legs, head };
};
/** Drops of water: [x, y, z, radius] each, falling off the arm in the air and thrown up at the entry. */
export const drops = (j) => {
	const list = [];
	for (const a of j.arms) {
		for (let i = 0; i < 7; i++) {
			const born = 0.63 + i * 0.045;
			const age = (a.t - born) / 0.13;
			if (age < 0 || age > 1) continue;
			const then = joints(born - (a.side < 0 ? 0.5 : 0)).arms[a.side > 0 ? 0 : 1];
			const from = mix(mix(then.elbow, then.wrist, 0.35), then.wrist, (i * 0.37) % 1);
			list.push([
				from[0],
				from[1] - 3 - age * age * 17,
				from[2] + age * 5 - 4,
				0.95 - 0.25 * (i % 3)
			]);
		}
		for (let i = 0; i < 8; i++) {
			const age = ((a.t - 0.985 + 1) % 1) / 0.15;
			if (age > 1) continue;
			const way = (i / 8) * TAU;
			const far = 4 + age * (9 + (i % 3) * 4);
			const up = 4 * (7 + ((i * 5) % 7)) * age * (1 - age) + 0.4;
			list.push([
				a.side * 17 + Math.cos(way) * far,
				up,
				74 + Math.sin(way) * far * 0.8,
				1.35 - 0.3 * (i % 3)
			]);
		}
	}
	return list.slice(0, 20);
};
/** What the drawing of the swimmer needs: its box in cm, and its numbers at a moment of the stroke. */
export const swimmer = {
	box: [-76, -58, 152, 156],
	period: 110,
	at: (phase, her) => {
		const j = joints(phase, her);
		const all = (list, key) => list.flatMap((part) => part[key]);
		return {
			turn: j.turn,
			drops: drops(j),
			numbers: { roll: j.roll, headTurn: j.head },
			points: {
				sh: all(j.arms, 'shoulder'),
				el: all(j.arms, 'elbow'),
				wr: all(j.arms, 'wrist'),
				hd: all(j.arms, 'hand'),
				hip: all(j.legs, 'hip'),
				kn: all(j.legs, 'knee'),
				an: all(j.legs, 'ankle'),
				toe: all(j.legs, 'toe')
			}
		};
	}
};
