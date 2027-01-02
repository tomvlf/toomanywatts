// SPDX-License-Identifier: Apache-2.0
// What a landscape looks like before it is painted: the color of its words, its sky and its ground, and
// where the mountains of the workout stand. The page needs this at once, so it is apart from the
// painting, which happens in a worker. A view `v` is the size of the page and where you are in it.

/** Keeps a number between two limits. */
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
/** For every place: the color of the words on it, the sky behind them and the ground at the foot. */
const LOOKS = {
	hard: { ink: '#3b0f1c', sky: '#ffb867', floor: '#36142a' },
	allout: { ink: '#3a0a14', sky: '#ff7a5c', floor: '#2c0c22' },
	medium: { ink: '#12361f', sky: '#bfe3a4', floor: '#174a30' },
	easy: { ink: '#0c2f4a', sky: '#8fd0f3', floor: '#125539' },
	long: { ink: '#3a1233', sky: '#f9966f', floor: '#26184a' },
	run: { ink: '#4a1030', sky: '#ffbcc0', floor: '#4c1c46' },
	rest: { ink: '#ffffff', sky: '#5a4cba', floor: '#241a58' },
	goal: { ink: '#0c2f4a', sky: '#96d3f5', floor: '#56616d' },
	new: { ink: '#4a2418', sky: '#f0c19c', floor: '#a08c7e' },
	swim: { ink: '#0c3550', sky: '#93d6f5', floor: '#85dbe6' },
	swimmedium: { ink: '#123a2c', sky: '#bde4b0', floor: '#0b4448' },
	swimhard: { ink: '#4a1620', sky: '#ffa983', floor: '#0b3257' },
	row: { ink: '#0d3b3a', sky: '#bfe8cf', floor: '#0f5058' },
	rowmedium: { ink: '#17391c', sky: '#cdea9c', floor: '#0e4a48' },
	rowhard: { ink: '#171c58', sky: '#a3aaf0', floor: '#1c2c72' },
	ventoux: { ink: '#241b52', sky: '#b0c2f2', floor: '#35246a' },
	alpe: { ink: '#06264d', sky: '#7dbcf2', floor: '#0f4438' },
	galibier: { ink: '#1c164c', sky: '#a79be8', floor: '#241a55' },
	huy: { ink: '#43180f', sky: '#ffb56e', floor: '#54262a' }
};
/** From what share of the threshold a part of the workout is a mountain, and from where it is hard. */
const [HILL, HARD] = [0.58, 0.75];
/**
 * One mountain for every part that is not easy. `steps` are pairs of minutes and share of the
 * threshold; the mountains stand between `from` and `to`, as shares of the width.
 */
const peaksOf = (steps, [from, to] = [0.06, 0.94]) => {
	const all = steps.reduce((sum, [minutes]) => sum + minutes, 0);
	let now = 0;
	return steps.flatMap(([minutes, effort]) => {
		const middle = now + minutes / 2;
		now += minutes;
		if (effort < HILL) return [];
		return [
			{
				x: from + ((to - from) * middle) / all,
				half: ((minutes / all) * (to - from)) / 2,
				h: clamp((effort - 0.45) / 0.47, 0.2, 1),
				hard: effort >= HARD
			}
		];
	});
};
/** Where the mountains stand. They are never steeper than real ones, however narrow the page is. */
const tops = (v) => {
	const room = Math.min(v.hz - v.sky - 20, v.w * 0.62, 330);
	return v.peaks.map((p) => {
		const high = Math.max(38, room * p.h);
		const half = Math.max(p.half * v.w * 1.25 + high * 0.34, high * 0.66);
		return { x: p.x * v.w, y: v.hz - high, half, high, hard: p.hard };
	});
};
/**
 * The road of a view: how high it lies at a place across the page. It goes up by `slope`, and with a
 * `roll` also gently up and down.
 */
const roadOf =
	({ base, cx, slope, roll = 0, w }) =>
	(x) =>
		base - (x - cx) * slope - (roll && roll * Math.sin((x / w) * Math.PI * 3.4 + 0.6));
/** The foot and the size of a milestone beside the road at `x`, or of a buoy on the water. */
const stoneAt = (v, x, water) => ({
	y: water ? v.hz + (v.base - v.hz) * 0.58 : roadOf(v)(x) - 13 * v.k,
	s: clamp(v.k, 0.85, 1.4)
});

/**
 * How large things are in the picture of a whole season: a wide picture has larger trees, the small card
 * smaller ones. `k` is the size of you in it, in pixels per cm; a boat is long, so it is smaller.
 */
const seasonOf = ({ w, h, sport }) => {
	const size = h < 220 ? 0.62 : w > 600 ? 1.35 : 1;
	return { size, k: size * ({ swim: 0.44, row: 0.25 }[sport] ?? 0.4) };
};
/** Half the distance between the places where each sport touches the road or the water, in cm. */
const REACH = { ride: 50, run: 34, swim: 70, row: 130 };
/**
 * You on the line `y` of a season at `x`: both wheels on the road, and the land never steeper than 22
 * degrees, so nobody seems to fall off. `k` is pixels per cm.
 */
const onSeason = (y, { x, k, sport }) => {
	const half = (REACH[sport] ?? REACH.ride) * k;
	const [back, ahead] = [y(x - half), y(x + half)];
	return {
		k,
		cx: x,
		base: (back + ahead) / 2,
		slope: clamp((back - ahead) / (half * 2), -0.4, 0.4)
	};
};

/** What a landscape looks like and how it is measured. */
export const VIEW = { LOOKS, peaksOf, tops, roadOf, stoneAt, seasonOf, onSeason };
