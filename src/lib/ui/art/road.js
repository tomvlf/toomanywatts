// SPDX-License-Identifier: Apache-2.0
// What the Coach road over land and over water share: a color between two colors, and how large the
// stone or the buoy of a week is. The pictures themselves are in coach-land.js and coach-water.js.
// Where a week lies on the page comes from the app's own road (road.ts), so the weeks, the words and
// the drawing always agree.
import { P } from './places.js';

/** A color between two colors. */
const blend = (a, b, t) => {
	const [p, q] = [a, b].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
	const share = P.clamp(t, 0, 1);
	return `#${p.map((v, i) => (Math.round(v + (q[i] - v) * share) + 256).toString(16).slice(1)).join('')}`;
};
/** The stone of a week: as tall as its hours, on the inside of the bend. */
const stone = ({ minutes, most, place, at, spot, u = 1, lane = 1 }) => {
	const p = spot(place, at);
	const wide = (26 + 28 * (minutes / most)) * p.s;
	// Far away two weeks never touch.
	const q = spot(place + 1, at);
	const across = p.d > 2.5 ? Math.min(wide, Math.hypot(q.x - p.x, q.y - p.y) * 0.84) : wide;
	const side = Math.sin(place * 0.75) > 0 ? -1 : 1;
	return {
		side,
		x: p.x + side * (10.5 * u * p.s * 1.3 * lane + across * 0.42),
		foot: p.y + across * 0.5,
		high: Math.max(5.5, across * 1.13)
	};
};

/** The parts that both roads use. */
export const ROAD = { stone, blend };
