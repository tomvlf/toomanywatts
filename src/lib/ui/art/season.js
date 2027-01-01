// SPDX-License-Identifier: Apache-2.0
// The season as one hill in the land of its goal: more training is higher. The page works out the
// outline (ridge.ts); this draws it. `back` stands still, so while the hill changes only `land` is
// drawn again.
// Copied from docs/prototypes/home/app/season.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { L } from './lands.js';
export const SEASON = (() => {
	const { line, fill, dice, n } = D;
	const { range, group, clamp } = P;
	/** How large things are drawn: wide pictures get larger trees, the small card smaller ones. */
	const scaleOf = (w, h) => (h < 220 ? 0.62 : w > 600 ? 1.35 : 1);
	/**
	 * The sky and the far land. `high` is where full height is, from the top, and `title` where the
	 * words above the picture end: the far land stays below them.
	 */
	const back = (look, { w, h, high, title = 0 }) => {
		const u = scaleOf(w, h);
		return (
			look.sky(w, h) +
			look.far({
				w,
				h,
				y: Math.max(title + 6, high - 62 * u),
				u: u * 0.72,
				sun: high + 4 * u,
				wide: w > 600,
				flat: true
			})
		);
	};
	/**
	 * The hill with its road. `layers` are the three bands of ground, front to foot, `points` the road
	 * as [x, y]. `done` is the point up to which the road is behind you, `me` the point where you are;
	 * without them you stand at the start.
	 */
	const land = (
		look,
		{ w, h, layers, points, done = null, me = null, who = 'man', water = 0.5, run = look.run }
	) => {
		// A goal on the water brings its own season, so this file does not need the water drawings.
		if (look.season) return look.season({ w, h, layers, points, done, me, who });
		const u = scaleOf(w, h);
		const y = L.heightOf(points);
		const roll = dice(12);
		const [[sx], [gx, gy]] = [points[0], points[points.length - 1]];
		/** Two things of this place stand on the hill, away from the words above its top. */
		const props = [
			[0.32, 0],
			[0.62, 2]
		].map(([share, i]) => {
			const { art, size } = look.extras[i % look.extras.length];
			return {
				x: w * share,
				art: group(w * share, n(y(w * share) + 19 * u), n(size * 0.5 * u), art())
			};
		});
		const wood = range(Math.round(w / (9 * u)), () => {
			const x = roll() * w;
			return [x, y(x) + (13 + roll() * 0.7 * 44) * u, (14 + roll() * 13) * u];
		})
			.filter(([x]) => props.every((p) => Math.abs(p.x - x) > 32 * u))
			.sort((a, b) => a[1] - b[1]);
		/** A line through points, `dy` lower. */
		const track = (list, dy = 0) => `M${list.map(([a, b]) => `${n(a)} ${n(b + dy)}`).join('L')}`;
		const whole = [[-12, points[0][1]], ...points, [w + 12, gy]];
		const behind = done === null ? [] : whole.slice(0, done + 2);
		const k = 0.32 * u;
		/** The whole bike fits on the picture. */
		const x = clamp(me === null ? sx + 60 * k : points[me][0], 96 * k, w - 96 * k);
		return (
			fill(layers[0], look.ground[0]) +
			`<g color="${look.wood[1]}">${look.trees(wood, 0)}</g>` +
			props.map(({ art }) => art).join('') +
			fill(layers[1], look.ground[1]) +
			fill(layers[2], look.ground[2]) +
			line(track(whole, 2.6 * u), look.dark, 10 * u, 'opacity=".32"') +
			line(track(whole), look.road.edge, 9 * u) +
			line(track(whole), look.road.top[2], 7 * u) +
			(look.trail
				? ''
				: line(track(whole), look.road.line, u, `stroke-dasharray="${n(6 * u)} ${n(7 * u)}"`)) +
			(behind.length > 1
				? line(track(behind), look.old.edge, 9 * u) + line(track(behind), look.old.top, 7 * u)
				: '') +
			group(gx - 20 * u, gy + 1, 0.42 * u, look.finish()) +
			`<g data-is="me" color="${look.dark}" transform="${L.ride((at) => y(at) - 1, x, k)}">${
				run ? F.runShadow() + F.runner(who) : F.shadow('steady') + F.rider('steady', who, { water })
			}</g>`
		);
	};
	return { back, land };
})();
