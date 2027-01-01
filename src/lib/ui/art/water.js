// SPDX-License-Identifier: Apache-2.0
// The picture of Home for a swim or a row: the same question and the same answer as HOME.picture, so
// the page needs no change. Any other day goes to HOME. Load after waters.js and ../home/picture.js.
// Copied from docs/prototypes/home/../water/picture.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { HOME } from './home.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
export const WATER = (() => {
	const { n, line, fill } = D;
	const { clamp } = P;
	/** The pictures of the other days. */
	const before = { picture: HOME.picture, tile: HOME.tile };
	/** Which place, pose and room each day on the water needs; spans are in centimetres. */
	const DAYS = {
		swim: { pose: 'easy', from: -113, to: 133, foot: -28, up: 26, down: 70 },
		swimhard: { pose: 'fast', from: -113, to: 137, foot: -24, up: 22, down: 70 },
		swimmedium: { pose: 'steady', from: -113, to: 135, foot: -26, up: 24, down: 70 },
		row: { pose: 'finish', from: -112, to: 158, foot: -16, up: 96, down: 62 },
		rowmedium: { pose: 'drive', from: -98, to: 162, foot: -16, up: 96, down: 62 },
		rowhard: { pose: 'catch', from: -84, to: 166, foot: -16, up: 96, down: 62 }
	};
	/** Whether this Home day has its own swimming or rowing picture. */
	const isWater = (kind) => kind in DAYS;
	/** The swimmer in the water, with the surface over everything that is under it. */
	const swimming = (look, day, v, place) => {
		const { who, done, held } = look;
		const w = place.surface;
		const f = place.foam;
		const art = done
			? `<g transform="translate(-20 17)">${W.swimDone(who)}</g>`
			: held
				? `<g transform="translate(-24 19)">${W.swimWait(who)}</g>`
				: W.swimmer(day.pose, who);
		const [color, thick] = place.veil;
		const over =
			fill(WATERS.below(v, w, v.y1 + 20), color, `opacity="${thick}"`) +
			line(
				WATERS.across(v, (x) => w(x) + 1.6),
				'#fff',
				2.6,
				'opacity=".28"'
			) +
			line(WATERS.across(v, w), '#fff', 1.3);
		if (done)
			return {
				art,
				over:
					over +
					WATERS.rings(14, w(14) + 2, 46) +
					WATERS.splash(-12, w(-12), 9, 4) +
					WATERS.splash(40, w(40), 8, 9),
				mouth: [26, 22],
				where: 'after'
			};
		if (held)
			return {
				art,
				over:
					over +
					WATERS.rings(12, w(12) + 2, 30) +
					WATERS.rings(-20, w(-20) + 2, 15) +
					WATERS.rings(48, w(48) + 2, 15),
				mouth: [-4, -14],
				where: ''
			};
		const fast = day.pose === 'fast';
		return {
			art:
				WATERS.bubbles(
					fast ? 50 : 96,
					fast ? 60 : 16,
					fast ? 26 : 18,
					fast ? 34 : 10,
					fast ? 26 : 9,
					5
				) + art,
			over:
				over +
				WATERS.splash(-86, w(-86) + 1, 13 * f, 3) +
				(fast ? WATERS.splash(-70, w(-70) + 2, 11, 8) : '') +
				WATERS.splash(84, w(84) + 1, 6 * f, 6, '#fff', true) +
				(fast ? WATERS.splash(109, w(109) + 1, 7, 15) : '') +
				WATERS.bubbles(-78, 30, 34, 22, 16, 12),
			mouth: [-4, -24],
			where: ''
		};
	};
	/** The rower in the boat, with the boat in the water. */
	const rowing = (look, day, v, place) => {
		const { who, done } = look;
		const pose = done ? 'won' : look.held ? 'wait' : day.pose;
		const spots = W.rowSpots(pose);
		const [deep, shine] = place.water;
		const mirror = `<g transform="matrix(1 0 0 -.62 0 41)" opacity=".2">${W.rower(pose, who, { oars: false })}</g>`;
		/** The rings of the strokes before this one, further and further behind. */
		const strokes = [1, 2, 3]
			.map((i) => WATERS.rings(spots.near[0] - 18 - i * 62, spots.near[1] - i, 20 + i * 4, shine))
			.join('');
		const wake =
			line(
				`M-60 25.500C-110 27 -170 30 ${n(v.x0 - 10)} 33M-20 27.500C-90 31 -150 37 ${n(v.x0 - 10)} 43`,
				shine,
				1.2,
				'opacity=".7"'
			) + line('M-190 25.800C-90 27 160 27 270 25.400', shine, 1.5);
		const [x, y] = spots.near;
		const [fx, fy] = spots.far;
		const wet = spots.wet
			? // The blades are in: water over their lower half and a crown around them.
				`<ellipse cx="${n(x - 3)}" cy="${n(y + 8)}" rx="24" ry="8" fill="${deep}" opacity=".72"/>` +
				WATERS.rings(x - 3, y + 5, 27, shine) +
				WATERS.splash(x - 14, y + 2, place.rough ? 10 : 6, 7, shine) +
				WATERS.splash(x + 7, y + 3, place.rough ? 8 : 5, 2, shine)
			: // Drops that fall from a blade in the air.
				fill(
					[0, 1, 2, 3, 4].map((i) => P.circle(x + 4 + i * 5, y + 6 + ((i * 7) % 5), 0.9)).join(''),
					shine
				) + WATERS.rings(x + 12, y + 17, 15, shine);
		return {
			art:
				mirror +
				WATERS.ripples({ ...v, x0: -130, x1: 210 }, 30, 84, 4, 51, deep, 1.6) +
				strokes +
				(spots.wet ? WATERS.rings(fx, fy + 3, 15, shine) : '') +
				wake +
				W.rower(pose, who),
			over: wet,
			mouth: [spots.skull[0] + 19, spots.skull[1] - 2],
			ahead: [spots.skull[0] - 19, spots.skull[1] - 2],
			where: 'after'
		};
	};
	/** Build the Home picture for a water day, or delegate other days to the original art. */
	const picture = (look, size) => {
		const day = DAYS[look.kind];
		if (!day) return before.picture(look, size);
		const swim = look.kind.startsWith('swim');
		const { w, h, wide } = size;
		const small = h < 620 && !wide;
		const bottom = wide ? h : size.card;
		const top = size.words;
		const label = look.written ? (small ? 24 : wide ? 56 : 42) : 8;
		const span = day.to - day.from;
		const room = bottom - top - label;
		// The person is as large as the width allows, with the hills still above the water.
		const up = look.done && swim ? 74 : look.held && swim ? 46 : day.up;
		const k = clamp(Math.min(w / span, room / (up + day.down + (small ? 8 : 34))), 0.4, 4.4);
		const spare = room - k * (up + day.down);
		const zero = bottom - day.down * k - Math.max(0, spare) * (swim ? 0.16 : 0.1);
		const left = w / 2 - ((day.from + day.to) / 2) * k;
		const v = {
			x0: -left / k,
			x1: (w - left) / k,
			y0: -zero / k,
			y1: (h - zero) / k,
			clear: (top - zero) / k,
			foot: day.foot,
			peak: (top + label + 8 + (look.done ? 24 * k : 0) - zero) / k,
			steps: look.steps,
			who: look.who,
			water: look.water,
			dark: look.dark,
			rise: () => 0
		};
		/** Convert centimetres in the scene to pixels on the Home card. */
		const px = (x, y) => [left + x * k, zero + y * k];
		const place = WATERS.SCENES[look.kind](v);
		const figure = swim ? swimming(look, day, v, place) : rowing(look, day, v, place);
		const { art, over, mouth, where: after } = figure;
		/** The other side of a rower's head; a swimmer has none. */
		const ahead = 'ahead' in figure ? figure.ahead : null;
		const move = `translate(${n(left)} ${n(zero)}) scale(${Math.round(k * 1000) / 1000})`;
		let sign = null;
		let pole = '';
		if (size.sign) {
			const wideSign = Math.max(small ? 50 : 60, 33 * k);
			const right = (swim && !look.held) || day.pose === 'finish';
			const X = right ? v.x1 - (wideSign / 2 + 8) / k : v.x0 + (wideSign / 2 + 10) / k;
			const foot = swim ? -11 : 2;
			const board = foot - 20;
			const [x, y] = px(X, board);
			sign = { x, y, size: wideSign };
			// The sign stands on a buoy.
			pole =
				`<ellipse cx="${n(X)}" cy="${n(foot + 2)}" rx="12" ry="2.600" fill="#0b3b41" opacity=".25"/>` +
				line(`M${n(X)} ${n(foot - 4)}V${n(board - 4)}`, '#e6edeb', 3.2) +
				fill(
					`M${n(X - 9)} ${n(foot + 1)}C${n(X - 9)} ${n(foot - 9)} ${n(X + 9)} ${n(foot - 9)} ${n(X + 9)} ${n(foot + 1)}C${n(X + 6)} ${n(foot + 4)} ${n(X - 6)} ${n(foot + 4)} ${n(X - 9)} ${n(foot + 1)}z`,
					'#ff7a33'
				) +
				line(
					`M${n(X - 8.4)} ${n(foot - 2.4)}C${n(X - 4)} ${n(foot - 0.4)} ${n(X + 4)} ${n(foot - 0.4)} ${n(X + 8.4)} ${n(foot - 2.4)}`,
					'#fff',
					1.8
				);
		}
		const balloon = size.balloon;
		// The balloon stands behind a rower's head, or before it when there is no room behind.
		const tight = ahead && px(...mouth)[0] + balloon + 18 > w;
		const where = tight ? '' : after;
		const [mx, my] = px(...(tight ? ahead : mouth));
		const says = {
			where,
			x: where === 'after' ? Math.min(mx + 8, w - balloon - 10) : Math.max(mx - 10, balloon + 10),
			y: where === 'after' && !swim ? my + Math.max(14, 6 * k) : my
		};
		/** The coach holds this day back: dark clouds, and a barrier on a raft. */
		const shut = look.held
			? {
					land:
						P.cloud(v.x0 + 52, v.clear + 34, 1.5, '#b3a7b6') +
						P.cloud(v.x0 + 4, v.clear + 46, 1.7, '#8d8398') +
						P.cloud(v.x1 - 86, v.clear + 48, 1.9, '#8d8398'),
					near: P.group(
						v.x1 - 34,
						swim ? place.surface(v.x1 - 34) + 1 : 44,
						swim ? 0.9 : 1.05,
						`<ellipse cx="0" cy="5" rx="40" ry="5" fill="#0b2530" opacity=".25"/>` +
							fill('M-34 -3H34L38 4H-38z', '#d9b98a') +
							line('M-36 0.500H36', '#b08a5c', 1) +
							fill('M-36 4H36C36 9 24 9 24 4zM-36 4C-36 9 -24 9 -24 4z', '#ff7a33') +
							P.barrier()
					)
				}
			: { land: '', near: '' };
		/** Which hard part a step is, counted from the left. */
		const hardest = (i) => look.steps.slice(0, i).filter(([, p]) => p >= 0.75).length;
		const party = look.done ? P.confetti(v, ['#fbb13c', '#f0533f', '#ffffff', '#1d8388']) : '';
		return {
			ink: look.dark ? '#ffffff' : place.ink,
			stays: Boolean(look.absent),
			land: `<g transform="${move}">${place.back}${P.crest(place.stage, place.crest)}${look.done ? P.flags(place.stage) : ''}${shut.land}${look.dark ? P.night(v, place) + P.crest(place.stage, '#fff3cf') : ''}${pole}</g>`,
			rider: `<g transform="${move}">${look.absent ? (swim ? '' : W.rower('easy', look.who, { empty: true })) : art}${party}</g>`,
			front: `<g transform="${move}"${look.dark ? ' opacity=".6"' : ''}>${look.absent ? '' : over}${place.near?.() ?? ''}${shut.near}</g>`,
			tops: look.written
				? place.stage.tops
						.map((t, at0) => {
							const [x, y] = px(t.x, t.y);
							return {
								x,
								y: y - 7,
								min: t.min,
								label: look.steps.find(([, p], i) => p >= 0.75 && hardest(i) === at0)?.[2]
							};
						})
						// A label that would lie behind the goal sign is left out.
						.filter(
							(t) =>
								!sign || Math.abs(t.x - sign.x) > sign.size / 2 + 20 || t.y < sign.y - sign.size / 2
						)
				: [],
			sign,
			says
		};
	};
	/** The colors of a day on the water in the week: sky, hills and water. */
	const TILE = {
		swim: ['#b5f0ec', '#6fcfa4', '#1f9db2'],
		swimmedium: ['#dff0ae', '#6fb062', '#1f7f72'],
		swimhard: ['#ffb391', '#e8917f', '#12617c'],
		row: ['#d9f1c6', '#8fc582', '#3f9a98'],
		rowmedium: ['#dff0ae', '#6fb062', '#3b9580'],
		rowhard: ['#bccbfb', '#6c62b4', '#1f4a9c']
	};
	/** One day of the week: its workout as hills behind the water, with a cap or a boat in it. */
	const tile = (kind, steps, w, h) => {
		if (!isWater(kind)) return before.tile(kind, steps, w, h);
		const [sky, hill, sea] = TILE[kind];
		const y = h - 9;
		const s = P.stage({ x0: 0, x1: w, foot: y + 1, peak: 7 }, steps, { rough: 0 });
		/** Build a repeated small-wave path across the week tile. */
		const waves = (at0) => `M-3 ${at0}${'q3 -2.600 6 0t6 0'.repeat(Math.ceil(w / 12) + 1)}`;
		const who = kind.startsWith('swim')
			? F.dot([w / 2 + 4, y - 0.4], 3, '#fbb13c') +
				line(`M${w / 2 - 9} ${y}Q${w / 2 - 6} ${y - 7} ${w / 2} ${y - 3}`, '#fbdcc1', 2.2)
			: fill(
					`M${w / 2 - 15} ${y - 2.4}H${w / 2 + 15}L${w / 2 + 11} ${y + 1}H${w / 2 - 11}z`,
					'#f0533f'
				) +
				line(`M${w / 2 + 1} ${y - 3}V${y - 7.5}`, '#1d8388', 3.6) +
				F.dot([w / 2, y - 11], 2, '#fbdcc1');
		return `<rect width="${w}" height="${h}" fill="${sky}"/>${fill(s.shape, hill)}${line(s.crest, '#fff', 1.6, 'opacity=".85"')}${who}${fill(`${waves(y)}V${h + 2}H-3z`, sea)}${line(waves(y), '#fff', 1, 'opacity=".7"')}`;
	};
	/** The signs of the two sports, 24 by 24, drawn with a line of 2. */
	const ICONS = {
		swim: '<circle cx="17.5" cy="10" r="2"/><path d="M3.500 14 12.200 10 8.800 5.800 14.500 4.500M2.500 18.800c1.600-1.400 3.200-1.400 4.750 0s3.200 1.400 4.750 0 3.200-1.400 4.750 0 3.200 1.400 4.750 0"/>',
		row: '<circle cx="13.500" cy="4.500" r="1.800"/><path d="M14 8.500 15.500 14.500 9.500 12 6 14.500M14 9 7.500 10.500M7.500 10.500 17.500 21M2.500 17.500H21.500"/>'
	};
	return { picture, tile, isWater, DAYS, ICONS };
})();
