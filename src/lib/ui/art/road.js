// SPDX-License-Identifier: Apache-2.0
// The road to the goal, seen from the bike, for a page where you pull that road towards you. The land
// is drawn once. After that `move` only writes places, sizes, and the lines of the hills and the road.
// Where a week lies on the page comes from the app's own road (road.ts), so the weeks, the words and
// the drawing always agree.
// Copied from docs/prototypes/home/app/road.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { P } from './places.js';
import { B } from './people.js';
import { L } from './lands.js';
export const ROAD = (() => {
	const { dice } = D;
	const { range, clamp, group, poly } = P;
	/** Weeks between two hills, as in road.ts. */
	const HILL = 1.35;
	/** How far a hill reaches past the page, in pixels. */
	const OUT = 16;
	/** A tenth of a pixel is enough. */
	const r1 = (v) => Math.round(v * 10) / 10;
	/** A color between two colors. */
	const blend = (a, b, t) => {
		const [p, q] = [a, b].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
		const share = clamp(t, 0, 1);
		return `#${p.map((v, i) => (Math.round(v + (q[i] - v) * share) + 256).toString(16).slice(1)).join('')}`;
	};
	/** Three colors: far away, halfway and close by, for a size `s`. */
	const tone = ([far, half, near], s) =>
		s < 0.72 ? blend(far, half, (s - 0.24) / 0.48) : blend(half, near, (s - 0.72) / 0.4);
	/** The top of a hill as a line over the page, highest where the road crosses it, as in road.ts. */
	const topOf =
		({ w, mid, rise }, p, y, amp, long, seed, water) =>
		(x) => {
			const t = (x - mid) / long;
			const side = 1 - Math.exp(-(((x - p.x) / (w * 0.27)) ** 2));
			// Water has low swells and no slopes.
			if (water)
				return (
					y - amp * 0.34 * side * (Math.sin(t * 1.5 + seed * 2.1) + 0.5 * Math.sin(t * 4 + seed))
				);
			const drop = rise * 0.42 * Math.max(0.12, 1 - p.s * 1.15);
			return (
				y + drop * side - amp * side * (Math.sin(t + seed * 2.1) + 0.45 * Math.sin(t * 2.3 + seed))
			);
		};
	/** The four parts of a piece of road: its shadow, its edge, the road itself and the line on it. */
	const ROAD_PARTS = ['shadow', 'edge', 'top', 'line'];

	/**
	 * The land of one season. `size` and `spot(place, at)` come from road.ts; places are counted in
	 * weeks. `weeks` holds the planned minutes, `current` the number of this week (null outside the
	 * plan), `now` the place of today, `look` one of GOALS. The page draws `art` once in a box as large
	 * as the road and calls `move(svg, at)` for every place of the bike.
	 */
	const land = ({ size, spot, goal, weeks, current, now, started = true, wide = false, look }) => {
		const { w, h, top, me, step, mid } = size;
		/** How large things are drawn: the land is wider on a computer. */
		const u = wide ? 1.3 : 1;
		/** How much wider than a road the lane on water is. */
		const across = look.water?.wide ?? 1;
		/** Water keeps sub-pixel movement out of the DOM; a pixel, 1% and 5% are enough. */
		const px = (v) => (look.water ? Math.round(v) : r1(v));
		/** Quantize scale so tiny water movements do not repeatedly change the SVG. */
		const scale = (v) => (look.water ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000);
		/** Quantize opacity to reduce attribute writes while the water moves. */
		const fade = (v) => (look.water ? Math.round(v * 20) / 20 : r1(v));
		/** Quantize the depth used for water colors to avoid imperceptible color updates. */
		const tint = (colors, s) => tone(colors, look.water ? Math.round(s * 20) / 20 : s);
		/** The hills from the goal to the start. */
		const hills = [{ place: goal, seed: 0.4, j: 0 }];
		for (let j = Math.floor((goal - 0.9) / HILL); j >= 0; j--)
			hills.push({ place: j * HILL + 0.35, seed: j, j });
		const peakWeek = Math.max(1, ...weeks);

		/* ---- what stands on the hills ---- */
		/** Groups of trees and other things; each stands `aside` of the road, a share `deep` down the hill. */
		const things = hills.map((hill, i) => {
			// Around the finish: a village, trees and a wood on both sides.
			if (!i)
				return look.end.map(({ aside, deep, size: k, art, grows = 1 }) => ({
					aside: aside * u,
					deep,
					grows,
					art: group(0, 0, Math.round((k ?? 1) * u * 100) / 100, art())
				}));
			const roll = dice(40 + hill.j);
			const list = [];
			const extra = look.extras[hill.j % look.extras.length];
			/* The stone of a week stands on the inside of a bend; keep that side open near the road. */
			const inside = Math.sin(hill.place * 0.75) > 0 ? -1 : 1;
			if (extra) {
				const side = extra.outside ? -inside : inside;
				list.push({
					aside: side * extra.aside * u,
					deep: extra.deep,
					art: group(0, 0, r1(extra.size * u * 100) / 100, extra.art()),
					grows: 1
				});
			}
			const spread = Math.max(1, w / 430);
			for (const side of [-1, 1])
				for (const [near, far, few] of [
					[78, 128, 0.72],
					[175, 265, 0.85],
					[330, 470, 0.9],
					[560, 800, 0.9]
				]) {
					if (roll() > few * (look.full ?? 1)) continue;
					const aside = side * (near + roll() * (far - near)) * spread;
					// A house or a flock keeps its own meadow.
					if (extra && Math.abs(aside - list[0].aside) < extra.wide * u) continue;
					const count = 2 + Math.floor(roll() * 3.4);
					const trees = range(count, (k) => [
						(k - (count - 1) / 2) * 27 * u + (roll() - 0.5) * 16 * u,
						(roll() - 0.5) * 18 * u,
						(56 + roll() * 40) * u
					]).sort((a, b) => a[1] - b[1]);
					list.push({ aside, deep: 0.08 + roll() * 0.72, art: look.trees(trees, hill.j) });
				}
			return list.sort((a, b) => a.deep - b.deep);
		});
		/** A path that `move` fills in. */
		const hole = (name, color, more = '') => `<path data-is="${name}" fill="${color}" ${more}/>`;
		/** The four empty parts of a piece of road. */
		const road = (name, [shadow, edge, line]) =>
			`<g data-is="${name}">${hole('shadow', shadow, 'opacity=".34"')}${hole('edge', edge)}${hole('top', edge)}${hole('line', line)}</g>`;
		const ground = hills
			.map(
				(_, i) =>
					`<g data-hill="${i}">${hole('ground', look.ground[1], `stroke="${look.rim}" stroke-opacity=".42"`)}${hole('shade', look.dark, 'opacity=".12"')}` +
					things[i].map(({ art }) => `<g data-is="thing">${art}</g>`).join('') +
					road('next', [look.dark, look.road.edge, look.road.line]) +
					road('old', [look.dark, look.old.edge, look.old.line]) +
					'</g>'
			)
			.join('');
		/** The weeks as stones beside the road; the ones behind you have a green top. */
		const stones = weeks
			.map((_, i) => {
				const done = current === null ? started && i + 1 < now : i < current;
				if (look.stone) return `<g data-week="${i}">${look.stone(done)}</g>`;
				return `<g data-week="${i}">${done ? L.milestone('#3d8f6b', '#fffaf0', '#e9d8c4', '#2c6f52') : L.milestone()}</g>`;
			})
			.reverse()
			.join('');
		const art =
			look.sky(w, h) +
			`<g data-is="far">${look.far({ w, h, y: top, u, wide })}</g>` +
			ground.replace(
				'</g><g data-hill="1">',
				`<g data-is="goal">${look.finish()}</g></g><g data-hill="1">`
			) +
			`<g data-is="stones">${stones}</g>`;

		/* ---- moving ---- */
		/** The parts of the drawing that move, looked up once for each page. */
		let host = null;
		let parts = null;
		/** The road pieces of one hill. */
		const roadOf = (g) => ROAD_PARTS.map((name) => g.querySelector(`[data-is="${name}"]`));
		/** Finds everything that moves in a drawing on the page. */
		const collect = (svg) => ({
			far: svg.querySelector('[data-is="far"]'),
			goal: svg.querySelector('[data-is="goal"]'),
			hills: [...svg.querySelectorAll('[data-hill]')].map((g) => ({
				g,
				shown: true,
				ground: g.querySelector('[data-is="ground"]'),
				shade: g.querySelector('[data-is="shade"]'),
				things: [...g.querySelectorAll('[data-is="thing"]')],
				next: roadOf(g.querySelector('[data-is="next"]')),
				old: roadOf(g.querySelector('[data-is="old"]'))
			})),
			weeks: weeks.map((_, i) => svg.querySelector(`[data-week="${i}"]`))
		});
		/** Writes a value on the page, only when it changed. */
		const put = (el, name, value) => {
			if (el.getAttribute(name) !== value) el.setAttribute(name, value);
		};
		/** A place on the road with half the width of the road there. */
		const on = (place, at) => {
			const p = spot(place, at);
			return { x: p.x, y: p.y, w: 10.5 * u * p.s * across };
		};
		/** Draws the road between two places; nothing when they are the same. */
		const pave = ([shadow, edge, surface, line], from, to, at, s, color) => {
			if (to - from < 0.01) return [shadow, edge, surface, line].forEach((el) => put(el, 'd', ''));
			const long = Math.abs(spot(from, at).y - spot(to, at).y);
			const count = Math.round(clamp(long / (look.water ? 8 : 6), 3, look.water ? 20 : 26));
			const points = range(count + 1, (i) => on(from + ((to - from) * i) / count, at));
			put(
				shadow,
				'd',
				s > 0.4
					? L.ribbon(
							points.map((p) => ({ ...p, y: p.y + 2.4 * s })),
							1.45
						)
					: ''
			);
			put(edge, 'd', L.ribbon(points, 1.27));
			put(surface, 'd', L.ribbon(points, 0.98));
			put(surface, 'fill', color);
			// The dashes lie still on the road, so they come towards you with it.
			let dashes = '';
			// A swimmer has floats on both sides of the lane.
			if (look.water?.floats) {
				if (s > 0.2)
					for (let p = Math.ceil(from / 0.25) * 0.25; p < to; p += 0.25) {
						const { x, y, w: half } = on(p, at);
						const r = half * 0.11;
						for (const side of [-1, 1])
							dashes += `M${px(x + side * half * 1.14 - r)} ${px(y)}a${r1(r)} ${r1(r * 0.7)} 0 1 1 ${r1(2 * r)} 0a${r1(r)} ${r1(r * 0.7)} 0 1 1 ${r1(-2 * r)} 0z`;
					}
			} else if (s > 0.2 && !look.trail)
				for (let p = Math.ceil(from / 0.14) * 0.14; p + 0.06 < to; p += 0.14)
					dashes += L.ribbon([on(p, at), on(p + 0.06, at)], 0.09);
			put(line, 'd', dashes);
		};
		/** Places everything for a bike at `at`; water can move half the hills and weeks per frame. */
		const move = (svg, at, part = null) => {
			if (svg !== host) [host, parts] = [svg, collect(svg)];
			if (part === null || part === 0)
				put(
					parts.far,
					'transform',
					`translate(${px(-Math.sin(at * 0.75) * 16)} ${px((1 - (at - 1) / (goal - 1)) * 54)})`
				);
			/** The lowest place of the road that is still on the page. */
			const low = at - (h - me) / step - 0.7;
			hills.forEach((hill, i) => {
				if (part !== null && i % 2 !== part) return;
				const el = parts.hills[i];
				const p = spot(hill.place, at);
				const shown = p.y <= h + 60 && (!look.water || p.y > -250);
				if (shown !== el.shown) {
					el.shown = shown;
					put(el.g, 'display', shown ? 'inline' : 'none');
				}
				if (!shown) return;
				const y = i
					? topOf(size, p, p.y, 6 + 14 * p.s, 80 + 150 * p.s, hill.seed, look.water)
					: topOf(size, p, p.y + 3, 8 + 7 * p.s, 90 + 140 * p.s, hill.seed, look.water);
				const line = [];
				for (let x = -OUT; x < w + OUT + 22; x += 22) line.push([x, px(y(x))]);
				const floor = h + OUT;
				put(
					el.ground,
					'd',
					`M${-OUT} ${floor}L${line.map(([a, b]) => `${a} ${b}`).join('L')}V${floor}z`
				);
				put(el.ground, 'fill', i ? tint(look.ground, p.s) : look.ground[0]);
				put(el.ground, 'stroke-width', `${px((2 + 2.6 * p.s) * u)}`);
				put(el.g, 'color', tint(look.wood, p.s));
				/* The side of the hill away from the sun lies in the shade. */
				const k = Math.min(1.1, p.s) * u;
				const [cx, cy] = [p.x + 4, y(p.x)];
				if (!look.water)
					put(
						el.shade,
						'd',
						poly([
							[cx, cy],
							...line.filter(([x]) => x > cx),
							[w + OUT + 22, floor],
							[cx + 50 * k, floor],
							[cx + 60 * k, cy + 130 * k],
							[cx + 12 * k, cy + 60 * k],
							[cx + 26 * k, cy + 22 * k]
						])
					);
				things[i].forEach(({ aside, deep, grows }, t) => {
					const place = hill.place - deep * HILL;
					const q = spot(place, at);
					const x = q.x + aside * q.s;
					const size2 = grows ? q.s : (12 + 64 * q.s) / 76;
					const thingY = q.y + (y(x) - p.y);
					const seen =
						x > -90 * u && x < w + 90 * u && (!look.water || (thingY > -32 && thingY < h + 32));
					const thing = el.things[t];
					put(thing, 'display', seen ? 'inline' : 'none');
					if (seen)
						put(thing, 'transform', `translate(${px(x)} ${px(thingY)}) scale(${scale(size2)})`);
				});
				const from = Math.max(low, i + 1 < hills.length ? hills[i + 1].place : low);
				const cut = clamp(started ? now : from, from, Math.max(from, hill.place));
				pave(el.next, cut, hill.place, at, p.s, tint(look.road.top, p.s));
				pave(el.old, from, cut, at, p.s, look.old.top);
			});
			if (part === null || part === 0) {
				const end = spot(goal, at);
				const seen = !look.water || (end.y > -32 && end.y < h + 32);
				put(parts.goal, 'display', seen ? 'inline' : 'none');
				if (seen)
					put(
						parts.goal,
						'transform',
						`translate(${px(end.x)} ${px(end.y + 2)}) scale(${scale(u * (0.13 + 0.95 * end.s))})`
					);
			}
			weeks.forEach((minutes, i) => {
				if (part !== null && i % 2 !== part) return;
				const place = i === current ? now : i + 1;
				const p = spot(place, at);
				/** The week under the bike has no stone: you are there. */
				const seen = clamp((Math.abs(p.d) - 0.3) / 0.3, 0, 1);
				const el = parts.weeks[i];
				const shown = seen > 0 && p.d < 16.5 && p.y < h + 80 && (!look.water || p.y > -16);
				put(el, 'display', shown ? 'inline' : 'none');
				if (!shown) return;
				const { x, foot, high } = stone({
					minutes,
					most: peakWeek,
					place,
					at,
					spot,
					u,
					lane: across
				});
				put(el, 'opacity', `${fade(seen)}`);
				put(el, 'transform', `translate(${px(x)} ${px(foot)}) scale(${scale(high / 36)})`);
			});
		};
		return { art, move, box: [0, 0, w, h], mid };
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
	/** You, seen from behind, with the wheels or the foot on [0, 0]; the page moves this along the road. */
	const rider = (who = 'man', run = false) =>
		run
			? `<g color="#1d0818">${B.runBehind(who)}</g>`
			: `<g color="#1d0818" transform="translate(0 -34)">${B.behindShadow()}${B.behind(who)}</g>`;
	return { land, stone, rider, blend };
})();
