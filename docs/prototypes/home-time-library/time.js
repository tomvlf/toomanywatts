// SPDX-License-Identifier: Apache-2.0
// The Time machine: you today next to you before. Four pictures: your numbers along a road, a climb or
// a race with both of you in it, your power as a hill, and your fitness and form as two bottles.
import { paintClimb } from './climb.js';
import { corners, flask, wall } from './flask.js';
import { pose } from './people.js';
import { clamp, glass, lerp, range } from './scenery.js';
import { fit, mini, paintPlace, person, sharp, splash } from './view.js';
import { border, paintNumbers, paintPower } from './worlds.js';

const clock = (seconds) => {
	const s = Math.round(seconds);
	const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
	const two = (n) => String(n).padStart(2, '0');
	return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
};
const at = (m, s = 0) => m * 60 + s;
/** The made-up numbers: [name, a year ago, today, how it is written]. Times are better when shorter. */
const whole = (n) => String(Math.round(n));
const tenth = (n) => n.toFixed(1);
const NUMBERS = {
	ride: [
		['Fitness', 23, 53, whole],
		['Hours a week', 3.2, 7.1, tenth],
		['FTP', 232, 255, whole],
		['W per kg', 3.08, 3.51, (n) => n.toFixed(2)],
		['Sprint', 775, 841, whole],
		['1 min', 435, 472, whole],
		['5 min', 287, 311, whole]
	],
	run: [
		['Fitness', 34, 53, whole],
		['Hours a week', 4.7, 7.1, tenth],
		['Pace', at(5, 12), at(4, 52), clock],
		['1 min', at(3, 48), at(3, 37), clock],
		['5 min', at(4, 25), at(4, 13), clock],
		['20 min', at(4, 53), at(4, 40), clock]
	],
	swim: [
		['Fitness', 12, 26, whole],
		['Hours a week', 1.4, 2.8, tenth],
		['Pace', at(2, 4), at(1, 51), clock],
		['100 m', at(1, 41), at(1, 32), clock],
		['400 m', at(7, 26), at(6, 48), clock],
		['1500 m', at(30, 10), at(27, 35), clock]
	],
	row: [
		['Fitness', 19, 38, whole],
		['Hours a week', 2.1, 4.3, tenth],
		['500 m', at(1, 49), at(1, 42), clock],
		['2 km', at(8, 2), at(7, 31), clock],
		['5 km', at(21, 24), at(19, 58), clock],
		['W per kg', 2.64, 3.02, (n) => n.toFixed(2)]
	]
};
const FORM = { then: -2, now: -8 };
/** Climbs for riding, races for the rest: [name, what it is, a year ago, today, the picture]. */
const COURSES = {
	ride: [
		['Mont Ventoux', '21 km, 1577 m up', at(108, 50), at(96, 34), 'ventoux'],
		["Alpe d'Huez", '14 km, 1103 m up', at(75, 5), at(66, 17), 'alpe'],
		['Col du Galibier', '18 km, 1216 m up', at(81, 20), at(71, 56), 'galibier'],
		['Mur de Huy', '1.3 km, 121 m up', at(7, 8), at(6, 21), 'huy'],
		['40 km flat', '40 km', at(67, 2), at(63, 56), 'easy']
	],
	run: [
		['5 km', 'Estimate', at(24, 11), at(22, 57), 'run'],
		['10 km', 'Estimate', at(50, 22), at(47, 48), 'medium'],
		['Half marathon', 'Estimate', at(111, 40), at(105, 52), 'easy'],
		['Marathon', 'Estimate', at(234, 10), at(221, 30), 'long']
	],
	swim: [
		['400 m', 'Pool', at(7, 26), at(6, 48), 'swim'],
		['1500 m', 'Lake', at(30, 10), at(27, 35), 'swimmedium'],
		['3.8 km', 'Sea', at(79, 30), at(72, 45), 'swimhard']
	],
	row: [
		['2 km', 'River', at(8, 2), at(7, 31), 'row'],
		['5 km', 'Lake', at(21, 24), at(19, 58), 'rowmedium'],
		['10 km', 'Mountain lake', at(44, 15), at(41, 20), 'rowhard']
	]
};
/** What you can hold: [seconds, a year ago, today]. Speed for the sports that count in time. */
const SPOTS = [
	[5, '5 s'],
	[60, '1 min'],
	[300, '5 min'],
	[1200, '20 min'],
	[3600, '1 h'],
	[14400, '4 h']
];
const CURVES = {
	ride: [
		[5, 775, 841],
		[15, 641, 694],
		[60, 435, 472],
		[300, 287, 311],
		[1200, 241, 262],
		[3600, 216, 236],
		[14400, 170, 187]
	],
	run: [
		[5, 6.9, 7.3],
		[15, 6.3, 6.6],
		[60, 4.39, 4.61],
		[300, 3.77, 3.95],
		[1200, 3.41, 3.57],
		[3600, 3.2, 3.36],
		[14400, 2.72, 2.87]
	],
	swim: [
		[5, 1.5, 1.62],
		[15, 1.34, 1.45],
		[60, 1.04, 1.13],
		[300, 0.92, 1.0],
		[1200, 0.83, 0.91],
		[3600, 0.79, 0.87],
		[14400, 0.7, 0.77]
	],
	row: [
		[5, 560, 612],
		[15, 498, 541],
		[60, 372, 404],
		[300, 252, 276],
		[1200, 208, 229],
		[3600, 184, 203],
		[14400, 150, 166]
	]
};
const SAID = {
	ride: {
		word: 'Power',
		write: (n) => `${Math.round(n)} W`,
		more: (a, b) => `${b >= a ? '+' : '−'}${Math.round(Math.abs(b - a))} W`
	},
	row: {
		word: 'Power',
		write: (n) => `${Math.round(n)} W`,
		more: (a, b) => `${b >= a ? '+' : '−'}${Math.round(Math.abs(b - a))} W`
	},
	run: {
		word: 'Pace',
		write: (n) => `${clock(1000 / n)} /km`,
		more: (a, b) => `${clock(Math.abs(1000 / a - 1000 / b))} ${b >= a ? 'faster' : 'slower'}`
	},
	swim: {
		word: 'Pace',
		write: (n) => `${clock(100 / n)} /100 m`,
		more: (a, b) => `${clock(Math.abs(100 / a - 100 / b))} ${b >= a ? 'faster' : 'slower'}`
	}
};
/** The moments you can compare with; `share` is how far back towards a year ago your numbers are. */
const WHEN = {
	year: { name: 'Year ago', long: 'A year ago', share: 1, month: 0 },
	best: { name: 'Best', long: 'Your best', share: -0.13, month: 7.6 },
	month: { name: 'Month ago', long: 'A month ago', share: 0.2, month: 10 }
};
const FITNESS = [23, 27, 31, 35, 40, 45, 51, 57, 42, 45, 49, 53];
/** The land behind the bottles, and the wall they stand on. */
const SHORE = {
	ride: ['medium', { leaf: ['#6db84f', '#2f7a42', '#a5d85f'], petals: ['#ffffff', '#ffe768'] }],
	run: [
		'run',
		{
			stones: ['#e0bfa8', '#cda590', '#efd6c0', '#b98d80'],
			leaf: ['#bf6284', '#7f3668', '#eaa088'],
			petals: ['#ffffff', '#ffd0e0']
		}
	],
	swim: [
		'swimmedium',
		{
			stones: ['#bcc7c0', '#a5b3ad', '#d2dbd2', '#8fa09a'],
			leaf: ['#4d9450', '#256a4c', '#8fce6c'],
			petals: ['#ffffff', '#ffe768']
		}
	],
	row: [
		'rowhard',
		{
			stones: ['#b9b2d8', '#a39bc9', '#d2cbe8', '#8b82b8'],
			leaf: ['#5d58ae', '#343080', '#9a90dc'],
			petals: ['#ffffff', '#ffd6ec']
		}
	]
};
const DUSK = ['#3b2450', 0.42];

/** The Time machine in `el`. Returns a function that shows the chosen sport and person. */
export const timePage = (el, state, people) => {
	el.innerHTML = `<div class="land"><canvas class="art"></canvas><header class="head"><p></p><h2></h2><p></p></header><div class="labels"></div></div>
<section class="sheet"><div class="tabs" role="group" aria-label="Compare"></div><div class="chips" role="group"></div>
<div class="curve"><svg viewBox="0 0 330 84" role="img" aria-label="Your fitness this year"><defs><linearGradient id="up-${Math.random().toString(36).slice(2)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8f45"/><stop offset="1" stop-color="#ffcf96"/></linearGradient></defs></svg><div class="months" aria-hidden="true">${[...'JFMAMJJASOND'].map((m) => `<span>${m}</span>`).join('')}</div></div>
<div class="whens" role="group" aria-label="Compare with">${Object.entries(WHEN)
		.map(([id, { name }]) => `<button data-id="${id}">${name}</button>`)
		.join('')}</div></section>`;
	const find = (name) => el.querySelector(name);
	const [land, canvas, head, labels, tabs, chips, curve, whens] = [
		'.land',
		'.art',
		'.head',
		'.labels',
		'.tabs',
		'.chips',
		'.curve svg',
		'.whens'
	].map(find);
	const painted = new Map();
	const thumbs = new Map();
	let tab = 'numbers';
	let when = 'year';
	let course = 1;
	let spot = 1200;

	const past = (then, now) => now + (then - now) * WHEN[when].share;
	const better = (name, a, b) =>
		/Fitness|Hours|FTP|W per|Sprint/.test(name) || (state.sport === 'ride' && /min/.test(name))
			? b >= a
			: b <= a;
	const say = (small, big, line) => {
		const [a, b, c] = head.children;
		[a.textContent, b.textContent] = [small, big];
		c.innerHTML = line;
	};
	/** Keeps a picture until the page or the sport changes. */
	const once = (key, make) => {
		const name = `${key}/${land.clientWidth}/${land.clientHeight}/${head.offsetHeight}`;
		if (!painted.has(name)) {
			if (painted.size > 8) painted.delete(painted.keys().next().value);
			painted.set(name, make());
		}
		return painted.get(name);
	};
	/** Words on the picture; `place` is which part of them is at x, `hang` which part is at y. */
	const label = (text, x, y, kind = '', place = 0.5, hang = 0.5) => {
		const node = document.createElement('span');
		node.className = kind;
		node.innerHTML = text;
		labels.append(node);
		const [w, h] = [node.offsetWidth, node.offsetHeight];
		const left = clamp(x - w * place, 8, land.clientWidth - w - 8);
		node.style.translate = `${Math.round(left)}px ${Math.round(y - h * hang)}px`;
		return node;
	};
	const size = () => ({
		w: land.clientWidth,
		h: land.clientHeight,
		q: sharp(),
		sky: head.offsetTop + head.offsetHeight
	});
	const start = (v) => fit(canvas, v.w, v.h, v.q);
	const put = (ctx, v, list) =>
		list.forEach((sheet) => ctx.drawImage(sheet.canvas, 0, 0, v.w, v.h));
	const figure = (kind) => pose(state.sport, kind);
	/** Draws someone who may look the other way. */
	const stand = (ctx, scene, { x, y, k, flip = 1, turn = 0, name, tint = null }) => {
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(turn);
		ctx.scale(k * flip, k);
		people.draw(ctx, name, state.who, { tint });
		ctx.restore();
	};

	const views = {
		numbers() {
			const rows = NUMBERS[state.sport];
			const good = rows.filter(([name, a, b]) => better(name, past(a, b), b)).length;
			say(
				`Today or ${WHEN[when].long.toLowerCase()}`,
				good > rows.length / 2 ? 'Stronger now' : 'Close to your best',
				`${good} of ${rows.length} numbers better`
			);
			const base = size();
			const n = rows.length;
			const room = clamp((base.h - base.sky) * 0.25, 92, 210);
			const top = base.sky + room;
			const row = (base.h - top) / (n + 0.12);
			const v = { ...base, top, n, row, size: clamp(Math.min(base.w / 390, row / 46), 0.8, 1.7) };
			const scene = once(`numbers/${state.sport}`, () => paintNumbers(v, state.sport));
			const ctx = start(v);
			put(ctx, v, scene.list);
			const own = { ride: [165, 190], run: [172, 120], swim: [96, 262], row: [104, 300] }[
				state.sport
			];
			// Your head may come beside the words, but never over them.
			const beside = head.lastChild.offsetWidth < v.w * 0.52;
			const k = Math.min(
				(room + (beside ? 14 : -10)) / own[0],
				(v.w * (state.sport === 'swim' ? 0.46 : 0.5)) / own[1]
			);
			for (const [x, s, tint, kind] of [
				[0.2, 0.5, ['#3b2450', 0.62], 'easy'],
				[state.sport === 'swim' ? 0.81 : 0.755, 1, null, 'hard']
			]) {
				const X = v.w * x;
				const Y = scene.line(X);
				ctx.save();
				if (state.sport === 'row') {
					// The first wave hides what is under water.
					ctx.beginPath();
					ctx.rect(0, 0, v.w, Y + 9 * k * s);
					ctx.clip();
				}
				const turn = Math.atan((scene.line(X + 20) - scene.line(X - 20)) / 40);
				stand(ctx, scene, { x: X, y: Y, k: k * s, turn, name: figure(kind), tint });
				ctx.restore();
				if (state.sport === 'swim') {
					// You see the swimmer through the water.
					const from = tint ? 0 : Math.max(X - 170 * k * s, border(v).x(Y) + 4);
					const wash = ctx.createLinearGradient(0, Y, 0, Y + 60 * k * s);
					wash.addColorStop(0, glass(tint ? '#39467f' : '#82d2d4', 0.28));
					wash.addColorStop(1, glass(tint ? '#39467f' : '#82d2d4', 0.72));
					ctx.fillStyle = wash;
					ctx.fillRect(from, Y + 1, tint ? border(v).x(Y) - 4 : v.w - from, 60 * k * s);
					splash(ctx, { v: { y: () => Y } }, { name: 'swim', x: X, k: k * s });
				}
			}
			const way = border(v);
			rows.forEach(([name, a, b, write], i) => {
				const y = top + (i + 0.56) * row;
				label(write(past(a, b)), 20, y, 'then', 0);
				label(name, way.x(y), y, 'pill');
				label(write(b), v.w - 20, y, 'now', 1);
			});
			return scene;
		},
		climbs() {
			const list = COURSES[state.sport];
			const [name, what, a, b, picture] = list[course % list.length];
			const then = past(a, b);
			say(name, `${clock(Math.abs(then - b))} ${then >= b ? 'faster' : 'slower'}`, what);
			const base = size();
			const names = [`${WHEN[when].long} <b>${clock(then)}</b>`, `Today <b>${clock(b)}</b>`];
			const share = clamp(b / then, 0, 1);
			if (['ventoux', 'alpe', 'galibier', 'huy'].includes(picture)) {
				const scene = once(picture, () => paintClimb(base, picture));
				const ctx = start(base);
				put(ctx, base, scene.list);
				const k = 0.43 * scene.size;
				const [you, before] = [scene.way.at(Math.min(1, then / b)), scene.way.at(share)];
				for (const [p, tint] of [
					[before, DUSK],
					[you, null]
				]) {
					ctx.fillStyle = glass('#1b1030', 0.25);
					ctx.beginPath();
					ctx.ellipse(p.x, p.y + 1, (tint ? 74 : 50) * k, 5 * k, 0, 0, 7);
					ctx.fill();
					stand(ctx, scene, { x: p.x, y: p.y, k, flip: p.way, name: 'climb', tint });
				}
				label(names[1], you.x, you.y - 188 * k, 'pill', 0.5, 1);
				// The other label stands on the free side of the mountain.
				const left = before.x < you.x;
				label(
					names[0].replace(' <b>', '<br><b>'),
					before.x + (left ? -1 : 1) * 96 * k,
					before.y - 84 * k,
					'pill dark',
					left ? 1 : 0
				);
				return scene;
			}
			const sport = state.sport;
			const s = clamp(Math.min(base.w / 390, (base.h - base.sky) / 380), 0.75, 1.9);
			const k = s * { ride: 0.92, run: 1.16, swim: 0.76, row: 0.62 }[sport];
			const down = { swim: 190 * s, row: 104 * s }[sport] ?? 70 * s;
			const y0 = base.h - down;
			const v = {
				...base,
				k,
				base: y0,
				cx: base.w / 2,
				y: () => y0,
				hz: y0 - (sport === 'swim' ? 34 : 77) * k * (sport === 'row' ? 1.5 : 1),
				sky: base.sky + 14,
				peaks: [
					[0.3, 0.13, 0.7],
					[0.72, 0.17, 0.95]
				].map(([x, half, h]) => ({ x, half, h, label: '' }))
			};
			const scene = once(`${sport}/${picture}`, () => paintPlace(picture, v));
			const ctx = start(v);
			put(ctx, v, scene.list.slice(0, scene.road));
			const now = { ride: 0.72, run: 0.7, swim: 0.68, row: 0.66 }[sport] * v.w;
			const gap = v.w * clamp(0.3 + (then / b - 1) * 1.6, 0.34, 0.5);
			const before = Math.max(now - gap, { ride: 76, run: 52, swim: 104, row: 110 }[sport] * k);
			// The finish: a post with a chequered flag, on the water on a float.
			const post = Math.min(v.w - 12, now + { ride: 92, run: 62, swim: 92, row: 168 }[sport] * k);
			const foot = y0 - (sport === 'swim' ? 4 : 12) * k;
			const tall = { swim: 130, row: 190 }[sport] ?? 236;
			ctx.fillStyle = '#eef2f3';
			ctx.fillRect(post - 2 * s, foot - tall * k, 4 * s, tall * k);
			ctx.fillStyle = '#b6c0c5';
			ctx.fillRect(post - 2 * s, foot - tall * k, 1.6 * s, tall * k);
			range(4, (r) =>
				range(6, (c) => {
					ctx.fillStyle = (r + c) % 2 ? '#ffffff' : '#1c2733';
					const cell = 7.4 * s;
					ctx.fillRect(
						post - 2 * s - (c + 1) * cell,
						foot - tall * k + r * cell + Math.sin(c * 0.8) * 2 * s,
						cell + 0.5,
						cell + 0.5
					);
				})
			);
			const far = ['swim', 'row'].includes(sport) ? 0.84 : 1;
			const up = far < 1 ? 14 * k : 0;
			const both = [
				{ x: before, k: k * far, tint: DUSK, kind: 'easy', y: y0 - up },
				{ x: now, k, tint: null, kind: 'hard', y: y0 }
			];
			for (const one of both) {
				const own = { ...scene, v: { ...v, y: () => one.y } };
				person(ctx, people, own, {
					name: figure(one.kind),
					who: state.who,
					x: one.x,
					k: one.k,
					tint: one.tint
				});
			}
			put(ctx, v, scene.list.slice(scene.road));
			for (const one of both)
				splash(ctx, { v: { y: () => one.y } }, { name: figure('hard'), x: one.x, k: one.k });
			const high = { ride: 186, run: 190, swim: 66, row: 128 }[sport];
			const top = y0 - high * k - (sport === 'swim' || sport === 'row' ? 36 : 2);
			const mine = label(names[1], now, top, 'pill', 0.6, 1);
			const other = label(names[0], before, y0 - up - high * k * far - 2, 'pill dark', 0.55, 1);
			const [p, o] = [mine, other].map((node) => node.getBoundingClientRect());
			if (o.right > p.left - 4 && o.bottom > p.top - 4 && o.top < p.bottom + 4) {
				other.remove();
				label(names[0], before, top - p.height - 6, 'pill dark', 0.3, 1);
			}
			return scene;
		},
		power() {
			const { word, write, more } = SAID[state.sport];
			const points = CURVES[state.sport].map(([t, a, b]) => [Math.log(t), past(a, b), b]);
			const value = (t, i) => {
				const l = Math.log(t);
				const n = clamp(
					points.findIndex(([x]) => x >= l),
					1,
					points.length - 1
				);
				const [p, q] = [points[n - 1], points[n]];
				return lerp(p[i], q[i], clamp((l - p[0]) / (q[0] - p[0])));
			};
			const [then, now] = [value(spot, 1), value(spot, 2)];
			const long =
				spot < 60
					? `${Math.round(spot)} s`
					: spot < 3600
						? `${Math.round(spot / 60)} min`
						: `${Number((spot / 3600).toFixed(1))} h`;
			say(`${word} for ${long}`, more(then, now), `${write(now)}, was ${write(then)}`);
			const base = size();
			const s = clamp(Math.min(base.w / 390, (base.h - base.sky) / 400), 0.75, 1.8);
			const pad = 34 * Math.min(1.4, s);
			const [l0, l1] = [Math.log(5), Math.log(14400)];
			const time = (x) => Math.exp(lerp(l0, l1, clamp((x - pad) / (base.w - 2 * pad))));
			const place = (t) => lerp(pad, base.w - pad, (Math.log(t) - l0) / (l1 - l0));
			const [hi, lo] = [Math.log(points[0][2]), Math.log(points.at(-1)[2] * 0.9)];
			const k = { ride: 0.52, run: 0.56, swim: 0.56, row: 0.44 }[state.sport] * s;
			const high = { ride: 200, run: 190, swim: 60, row: 130 }[state.sport];
			// At the highest point there is still room for you under the words.
			const [y1, y2] = [base.sky + Math.max(64 * s, high * k + 4), base.h - 150 * s];
			// The line is rounded a little, so that it is a hill and not a set of corners.
			const line = (i) => (x) => {
				const mean =
					range(9, (j) => Math.log(value(time(x + (j - 4) * 5 * s), i))).reduce(
						(a, b) => a + b,
						0
					) / 9;
				const out = x < pad ? (pad - x) * 0.3 : 0;
				return lerp(y2, y1, (mean - lo) / (hi - lo)) - out;
			};
			const memo = (f) => {
				const known = new Map();
				return (x) => {
					const key = Math.round(x * 2);
					if (!known.has(key)) known.set(key, f(key / 2));
					return known.get(key);
				};
			};
			const v = { ...base, size: s, now: memo(line(2)), then: memo(line(1)) };
			const scene = once(`power/${state.sport}/${when}`, () => paintPower(v, state.sport));
			const ctx = start(v);
			put(ctx, v, scene.list.slice(0, scene.road));
			const x = place(spot);
			// You climb towards your strongest seconds, so you look to the left.
			const reach = 34 * k;
			const slope = Math.atan((v.now(x + reach) - v.now(x - reach)) / (2 * reach));
			const y = (v.now(x + reach) + v.now(x - reach)) / 2;
			const flip = state.sport === 'row' ? 1 : -1;
			stand(ctx, scene, { x, y: y + k, k, flip, turn: slope, name: figure('hard') });
			put(ctx, v, scene.list.slice(scene.road));
			if (state.sport === 'swim') {
				ctx.save();
				ctx.translate(x, y);
				ctx.rotate(slope);
				ctx.scale(-1, 1);
				splash(ctx, { v: { y: () => 0 } }, { name: 'swim', x: 0, k });
				ctx.restore();
			}
			const below = v.then(x);
			ctx.strokeStyle = '#ffffff';
			ctx.lineWidth = 1.6;
			ctx.setLineDash([3, 5]);
			ctx.beginPath();
			ctx.moveTo(x, below + 4);
			ctx.lineTo(x, v.h - 46 * s);
			ctx.stroke();
			ctx.setLineDash([]);
			for (const [yy, tone] of [
				[below, scene.ink],
				[v.now(x), '#ffffff']
			]) {
				ctx.fillStyle = tone;
				ctx.strokeStyle = tone === '#ffffff' ? scene.ink : '#ffffff';
				ctx.lineWidth = 2.4;
				ctx.beginPath();
				ctx.arc(x, yy, 5.4, 0, 7);
				ctx.fill();
				ctx.stroke();
			}
			const today = `Today <b>${write(now)}</b>`;
			const over = y - high * k - 2;
			if (over - 34 < base.sky)
				label(today, x + 74 * k, y - Math.min(high, 150) * k * 0.8, 'pill', 0);
			else label(today, x + 20 * s, over, 'pill', 0.5, 1);
			label(`${WHEN[when].long} <b>${write(then)}</b>`, x, below + 18, 'pill dark', 0.5, 0);
			const scale = document.createElement('div');
			scale.className = 'scale';
			scale.innerHTML = `<input type="range" min="0" max="100" step="1" value="${Math.round((100 * (Math.log(spot) - l0)) / (l1 - l0))}" aria-label="How long" aria-valuetext="${long}">`;
			for (const [t, text] of SPOTS) {
				const button = document.createElement('button');
				button.textContent = text;
				button.style.left = `${place(t)}px`;
				button.setAttribute('aria-pressed', Math.abs(Math.log(spot / t)) < 0.08);
				button.onclick = () => choose(t);
				scale.append(button);
			}
			labels.append(scale);
			labels.time = time;
			return scene;
		},
		bottles() {
			const [, a, b] = NUMBERS[state.sport][0];
			const then = past(a, b);
			const form = past(FORM.then, FORM.now);
			const sign = (n) =>
				Math.round(n) < 0 ? `−${Math.abs(Math.round(n))}` : String(Math.round(n));
			say(
				`Today or ${WHEN[when].long.toLowerCase()}`,
				b >= then ? 'Fitter now' : 'Fitter then',
				`Fitness ${Math.round(b)}, was ${Math.round(then)}<br>Form ${sign(FORM.now)}, was ${sign(form)}`
			);
			const base = size();
			const s = clamp(Math.min(base.w / 390, (base.h - base.sky) / 400), 0.75, 1.7);
			const top = base.h - 76 * s;
			const [place, look] = SHORE[state.sport];
			const water = ['swim', 'row'].includes(state.sport);
			const scene = once(`bottles/${state.sport}`, () => {
				const y0 = top + (water ? 30 * s : 4 * s);
				const k = 1.25 * s;
				const v = {
					...base,
					k,
					base: y0,
					cx: base.w / 2,
					y: () => y0,
					hz: y0 - (water ? 120 * s : 84 * k),
					sky: base.sky + 6,
					peaks: [
						[0.24, 0.16, 0.62],
						[0.66, 0.2, 1]
					].map(([x, half, h]) => ({ x, half, h, label: '' }))
				};
				const made = paintPlace(place, v);
				const c = document.createElement('canvas');
				const g = {
					ctx: fit(c, v.w, v.h, v.q),
					q: v.q,
					w: v.w,
					h: v.h,
					sun: 1,
					x0: -2,
					x1: v.w + 2
				};
				put(g.ctx, v, made.list.slice(0, water ? made.road : made.list.length));
				wall(g, v, top, look);
				corners(g, v, top, look);
				return { ...made, v, one: [{ canvas: c }], floor: '#5d5366' };
			});
			const ctx = start(base);
			put(ctx, base, scene.one);
			const g = { ctx, sun: 1 };
			const most = Math.min(top - base.sky - 16, base.w * 0.86);
			const tall = (n) => most * clamp(n / Math.max(b, then), 0.34, 1);
			const full = (n) => clamp(0.52 + n * 0.022, 0.1, 0.96);
			const [x1, x2] = [base.w * 0.25, base.w * 0.69];
			flask(g, x1, top + 9 * s, tall(then), full(form));
			flask(g, x2, top + 9 * s, tall(b), full(FORM.now));
			label(WHEN[when].long, x1, top + 46 * s, 'pill dark');
			label('Today', x2, top + 46 * s, 'pill');
			return scene;
		}
	};
	const choose = (t) => {
		spot = clamp(t, 5, 14400);
		show();
	};
	const drawCurve = () => {
		const x = (i) => 12 + (i / 11) * 306;
		const y = (n) => 80 - (n / 60) * 66;
		const line = FITNESS.map(
			(n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`
		).join('');
		const fill = curve.querySelector('linearGradient').id;
		const m = WHEN[when].month;
		const value = lerp(FITNESS[Math.floor(m)], FITNESS[Math.ceil(m)] ?? 53, m % 1);
		curve.querySelectorAll('path,circle').forEach((n) => n.remove());
		curve.insertAdjacentHTML(
			'beforeend',
			`<path d="${line}L318 84L12 84z" fill="url(#${fill})"/><path d="${line}" fill="none" stroke="#e2642b" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(m)}" cy="${y(value)}" r="7" fill="#26331f" stroke="#fff" stroke-width="2.500"/><circle cx="318" cy="${y(53)}" r="7" fill="#fff" stroke="#26331f" stroke-width="3"/>`
		);
	};
	function show() {
		if (!land.clientWidth) return;
		const names = {
			numbers: 'Numbers',
			climbs: state.sport === 'ride' ? 'Climbs' : 'Races',
			power: SAID[state.sport].word,
			bottles: 'Bottles'
		};
		tabs.innerHTML = Object.entries(names)
			.map(([id, name]) => `<button data-id="${id}" aria-pressed="${id === tab}">${name}</button>`)
			.join('');
		const list = COURSES[state.sport];
		course %= list.length;
		chips.hidden = tab !== 'climbs';
		chips.setAttribute('aria-label', names.climbs);
		if (!chips.hidden) {
			const keep = chips.scrollLeft;
			chips.innerHTML = list
				.map(
					([name, , , b], i) =>
						`<button data-i="${i}" aria-pressed="${i === course}"><canvas></canvas><span>${name}</span><b>${clock(b)}</b></button>`
				)
				.join('');
			chips.scrollLeft = keep;
			const own = chips.children[course];
			if (!el.classList.contains('wide'))
				chips.scrollLeft = own.offsetLeft - (chips.clientWidth - own.offsetWidth) / 2;
		}
		for (const button of whens.children)
			button.setAttribute('aria-pressed', button.dataset.id === when);
		drawCurve();
		const focused = labels.contains(document.activeElement) ? document.activeElement.tagName : null;
		labels.replaceChildren();
		const scene = views[tab]();
		if (focused === 'INPUT') labels.querySelector('input')?.focus();
		el.style.setProperty('--ink', scene.ink);
		el.style.setProperty('--floor', scene.floor);
		if (!chips.hidden && el.classList.contains('wide'))
			[...chips.children].forEach((button, i) => {
				const ctx = fit(button.querySelector('canvas'), 128, 84, 1);
				const picture = list[i][4];
				if (!thumbs.has(picture)) {
					const climb = ['ventoux', 'alpe', 'galibier', 'huy'].includes(picture);
					thumbs.set(
						picture,
						climb
							? paintClimb({ w: 300, h: 330, q: 0.7, sky: 40 }, picture).list[0].canvas
							: mini(picture, [[1, 0.8]], [300, 240]).canvas
					);
				}
				const one = thumbs.get(picture);
				const high = (one.width * 84) / 128;
				ctx.drawImage(one, 0, (one.height - high) * 0.6, one.width, high, 0, 0, 128, 84);
			});
	}
	tabs.onclick = (e) => {
		const id = e.target.closest('button')?.dataset.id;
		if (!id) return;
		tab = id;
		show();
		tabs.querySelector('[aria-pressed=true]').focus({ focusVisible: false, preventScroll: true });
	};
	chips.onclick = (e) => {
		const i = e.target.closest('button')?.dataset.i;
		if (i === undefined) return;
		course = Number(i);
		show();
	};
	whens.onclick = (e) => {
		const id = e.target.closest('button')?.dataset.id;
		if (!id) return;
		when = id;
		show();
	};
	// On the hill you pull yourself along with a finger, or with the slider under it.
	labels.addEventListener(
		'input',
		(e) => e.target.type === 'range' && choose(5 * (14400 / 5) ** (e.target.value / 100))
	);
	const pull = (e) => {
		if (tab === 'power' && labels.time)
			choose(labels.time(e.clientX - land.getBoundingClientRect().left));
	};
	canvas.onpointerdown = (e) => {
		canvas.setPointerCapture(e.pointerId);
		pull(e);
	};
	canvas.onpointermove = (e) => e.buttons && pull(e);
	return show;
};
