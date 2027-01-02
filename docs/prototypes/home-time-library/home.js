// SPDX-License-Identifier: Apache-2.0
// Home: you, in the land of today's workout. The mountains behind you are the hard parts of it.
// Another day rolls in from the right while you keep going.
import { bottle } from '../road-and-athlete/gear.js';
import { SIDES, pose } from './people.js';
import { bush, clamp, dice, ease, glass, glow, range } from './scenery.js';
import { tops } from './sheets.js';
import { darken, fit, mini, paintPlace, peaksOf, person, placeOf, sharp, splash } from './view.js';

/** The workouts of the made-up week: steps are [minutes, effort]. */
const STEPS = {
	ride: {
		hard: [
			[12, 0.5],
			[20, 0.92],
			[6, 0.5],
			[20, 0.92],
			[17, 0.5]
		],
		medium: [
			[12, 0.5],
			[45, 0.78],
			[13, 0.5]
		],
		easy: [[60, 0.6]],
		long: [
			[25, 0.5],
			[90, 0.7],
			[20, 0.5],
			[30, 0.78],
			[15, 0.5]
		]
	},
	run: {
		hard: [
			[12, 0.5],
			[5, 0.95],
			[3, 0.5],
			[5, 0.95],
			[3, 0.5],
			[5, 0.95],
			[12, 0.5]
		],
		medium: [
			[10, 0.5],
			[25, 0.78],
			[10, 0.5]
		],
		easy: [[40, 0.6]],
		long: [
			[15, 0.5],
			[60, 0.7],
			[15, 0.5]
		]
	},
	swim: {
		hard: [
			[10, 0.5],
			[12, 0.92],
			[4, 0.5],
			[12, 0.92],
			[7, 0.5]
		],
		medium: [
			[10, 0.5],
			[25, 0.78],
			[5, 0.5]
		],
		easy: [[30, 0.5]],
		long: [
			[10, 0.5],
			[40, 0.72],
			[10, 0.5]
		]
	},
	row: {
		hard: [
			[12, 0.5],
			[15, 0.92],
			[5, 0.5],
			[15, 0.92],
			[13, 0.5]
		],
		medium: [
			[10, 0.5],
			[30, 0.78],
			[10, 0.5]
		],
		easy: [[45, 0.5]],
		long: [
			[15, 0.5],
			[60, 0.72],
			[15, 0.5]
		]
	}
};
const PARTS = {
	ride: { hard: '2 × 20 min', medium: '1 × 45 min' },
	run: { hard: '3 × 5 min', medium: '1 × 25 min' },
	swim: { hard: '2 × 800 m', medium: '1 × 1500 m' },
	row: { hard: '2 × 15 min', medium: '1 × 30 min' }
};
const NOUN = { ride: 'ride', run: 'run', swim: 'swim', row: 'row' };
const GOAL = { ride: 'Gran fondo', run: 'Marathon', swim: 'Sea swim', row: 'Head race' };
const LAST = { ride: '1 h', run: '40 min', swim: '30 min', row: '45 min' };
/** The week around today: the day, what it is, and whether it is done. */
const WEEK = [
	['Mon', 'Monday', 'rest'],
	['Tue', 'Tuesday', 'easy', true],
	['Wed', 'Wednesday', 'rest'],
	['Thu', 'Thursday', 'today'],
	['Fri', 'Friday', 'rest'],
	['Sat', 'Saturday', 'long'],
	['Sun', 'Sunday', 'medium']
];
const TODAY = 3;
/** The kinds of day that each sport can show. */
export const KINDS = [
	['hard', 'Hard'],
	['medium', 'Medium'],
	['easy', 'Easy'],
	['long', 'Long'],
	['rest', 'Rest'],
	['done', 'Done'],
	['goal', 'Goal day', ['ride', 'run']],
	['new', 'First day', ['ride']],
	['night', 'In the dark', ['ride', 'run']]
];
const hours = (steps) => {
	const all = steps.reduce((sum, [minutes]) => sum + minutes, 0);
	const [h, m] = [Math.floor(all / 60), all % 60];
	return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
};
/** What a day looks like and says. */
const dayOf = (sport, kind, day) => {
	const work =
		{ done: 'hard', night: 'medium', goal: 'hard', new: 'easy', rest: 'easy' }[kind] ?? kind;
	const steps = STEPS[sport][work];
	const noun = NOUN[sport];
	const name = { hard: 'Hard', medium: 'Medium', easy: 'Easy', long: 'Long' }[work];
	const when = day === TODAY ? [] : [WEEK[day][1]];
	const parts = [...when, hours(steps), PARTS[sport][work]].filter(Boolean).join(', ');
	const words = {
		rest: ['Rest day', day === TODAY ? 'Saturday: long ' + noun : WEEK[day][1]],
		done: ['Well done', `${hours(steps)}, 71 load`],
		goal: [GOAL[sport], sport === 'ride' ? 'Today, 120 km' : 'Today, 42.2 km'],
		new: ['Welcome', 'First, pick your goal']
	}[kind] ?? [`${name} ${noun}`, parts];
	const figure =
		kind === 'rest'
			? 'rest'
			: kind === 'new'
				? 'bike'
				: kind === 'done' && sport === 'ride'
					? 'won'
					: kind === 'done' && sport === 'run'
						? 'ran'
						: kind === 'goal' && sport === 'ride'
							? 'wait'
							: pose(sport, work);
	return {
		key: [sport, kind].join('/'),
		sport,
		kind,
		words,
		steps,
		figure,
		place: placeOf(sport, ['rest', 'goal', 'new'].includes(kind) ? kind : work),
		slope:
			sport === 'ride' && work === 'hard' && kind !== 'goal' ? Math.tan((7 * Math.PI) / 180) : 0,
		form:
			kind === 'new' || kind === 'goal'
				? null
				: {
						hard: ['Fresh', 0.86],
						medium: ['Tired', 0.4],
						long: ['Tired', 0.46],
						easy: ['Very tired', 0.18],
						rest: ['Very tired', 0.14],
						done: ['Tired', 0.34],
						night: ['Tired', 0.4]
					}[kind]
	};
};

/** The Home page in `el`. Returns a function that shows the chosen sport, person and kind of day. */
export const homePage = (el, state, people) => {
	el.innerHTML = `<div class="all"><canvas class="art"></canvas><div class="tops" aria-hidden="true"></div>
<header class="head"><h2></h2><p></p></header>
<button class="say"><svg viewBox="-6 -25 12 26" aria-hidden="true"></svg><span></span></button>
<button class="sign"><b>73</b><span>days</span></button>
<section class="card"><div class="week"><b>This week</b><span></span></div><div class="days" role="group" aria-label="This week"></div><div class="acts"><button class="go"></button><button class="soft"></button></div><div class="rows"><button><span>Last ${NOUN.ride}</span><b></b></button><button><span></span><b>73 days</b></button></div></section></div>`;
	const at = (name) => el.querySelector(name);
	const [all, canvas, labels, head, say, sign, card] = [
		'.all',
		'.art',
		'.tops',
		'.head',
		'.say',
		'.sign',
		'.card'
	].map(at);
	const quiet = matchMedia('(prefers-reduced-motion: reduce)');
	let day = TODAY;
	let now = null;
	let moving = 0;
	let wasKind = '';

	/** How large the scene is and where you are in it. */
	const look = (spec) => {
		const wide = el.classList.contains('wide');
		// The picture never gets smaller than this; on a low screen the page scrolls.
		const least = wide
			? 0
			: card.offsetHeight + head.offsetHeight + Math.min(330, el.clientWidth * 0.8);
		const [w, h] = [el.clientWidth, Math.round(Math.max(el.clientHeight, least))];
		all.style.height = `${h}px`;
		const free = wide ? w - card.offsetWidth - 20 : w;
		const foot = wide ? h : card.offsetTop + 6;
		const sky = head.offsetTop + head.offsetHeight + 8;
		const water = ['swim', 'row'].includes(spec.sport) && !['rest', 'new'].includes(spec.kind);
		const cx = free * (spec.place.startsWith('swim') ? 0.57 : 0.5);
		const down = { rest: 50, goal: 46, new: 46 }[spec.kind] ?? 38;
		let base = foot - down - (wide ? 34 : 0);
		// Room above you for the tops and their minutes, and more when your arms go up.
		let k = Math.min(2.6, (base - sky - (spec.kind === 'easy' ? 14 : 52)) / 176, free / 215);
		if (spec.kind === 'done') k = Math.min(k, (base - sky - 6) / 226);
		if (spec.place.startsWith('swim')) {
			base = foot - Math.min(wide ? 330 : 200, (foot - sky) * 0.44);
			k = Math.min(2.5, free / 262);
		} else if (water) {
			base = foot - Math.min(wide ? 190 : 104, (foot - sky) * 0.26);
			k = Math.min(2.5, free / 255, (base - sky) / 150);
		} else if (spec.kind === 'rest') k = Math.min(2.1, free / 372, (base - sky) / 250);
		else if (spec.kind === 'goal') k = Math.min(2, (base - sky - 10) / 262, free / 268);
		else if (spec.kind === 'new') k = Math.min(2.2, (base - sky - 10) / 210, free / 288);
		const share = free / w;
		return {
			w,
			h,
			free,
			foot,
			q: sharp(),
			k,
			base,
			cx,
			y: (x) => base - (x - cx) * spec.slope,
			hz: base - (spec.place.startsWith('swim') ? 34 : 77) * k,
			sky: sky + 10,
			peaks: ['rest', 'goal', 'new'].includes(spec.kind)
				? []
				: peaksOf(spec.steps, [0.06 * share, 0.94 * share])
		};
	};
	/** Flags on the tops, when the work is done. */
	const flags = (scene, v) => {
		const ctx = scene.list[1].canvas.getContext('2d');
		for (const top of tops(v)) {
			ctx.fillStyle = '#4b2a30';
			ctx.fillRect(top.x - 1, top.y - 30, 2.4, 36);
			ctx.fillStyle = '#e23b30';
			ctx.beginPath();
			ctx.moveTo(top.x + 1, top.y - 30);
			ctx.bezierCurveTo(top.x + 11, top.y - 34, top.x + 17, top.y - 25, top.x + 29, top.y - 30);
			ctx.lineTo(top.x + 28, top.y - 13);
			ctx.bezierCurveTo(top.x + 17, top.y - 9, top.x + 11, top.y - 17, top.x + 1, top.y - 13);
			ctx.fill();
			ctx.strokeStyle = '#fff';
			ctx.lineWidth = 2.4;
			ctx.lineCap = ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(top.x + 9, top.y - 21);
			ctx.lineTo(top.x + 13, top.y - 17);
			ctx.lineTo(top.x + 20, top.y - 26);
			ctx.stroke();
		}
	};
	const build = (spec) => {
		const v = look(spec);
		const key = [spec.key, v.w, v.h, Math.round(v.base), Math.round(v.sky), day === TODAY].join(
			'/'
		);
		if (now?.key === key) return now;
		let scene = paintPlace(spec.place, v);
		if (spec.kind === 'done') flags(scene, v);
		if (spec.kind === 'night') scene = darken(scene, v);
		return { ...scene, key, spec };
	};
	/** The light in front of the bike, and the red one behind. */
	const lamp = (ctx, scene, ride) => {
		const { v } = scene;
		const [x, y] = ride
			? [v.cx + 46 * v.k, v.base - 88 * v.k]
			: [v.cx + 8 * v.k, v.base - 158 * v.k];
		ctx.save();
		ctx.globalCompositeOperation = 'screen';
		const long = 190 * v.k;
		const light = ctx.createRadialGradient(x, y, 0, x, y, long);
		light.addColorStop(0, glass('#fff2c0', 0.85));
		light.addColorStop(0.3, glass('#ffe7a0', 0.34));
		light.addColorStop(1, glass('#ffe7a0', 0));
		ctx.fillStyle = light;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.arc(x, y, long, ride ? 0.02 : 0.16, ride ? 0.66 : 0.84);
		ctx.fill();
		glow({ ctx }, x, y, 16 * v.k, [
			[0, glass('#fffbe6', 1)],
			[0.3, glass('#fff2c0', 0.5)],
			[1, glass('#fff2c0', 0)]
		]);
		if (ride)
			glow({ ctx }, v.cx - 74 * v.k, v.base - 84 * v.k, 20 * v.k, [
				[0, '#ff6a50'],
				[0.25, glass('#ff3b2e', 0.55)],
				[1, glass('#ff3b2e', 0)]
			]);
		ctx.restore();
	};
	const confetti = (ctx, v) => {
		const roll = dice(31);
		const colors = ['#e23b30', '#f6b53c', '#1d8388', '#ffffff', '#7b5ce0'];
		range(Math.round(v.w / 6), (i) => {
			ctx.save();
			ctx.translate(roll() * v.w, v.sky + roll() ** 1.2 * (v.base - v.sky - 30));
			ctx.rotate(roll() * 3);
			ctx.fillStyle = colors[i % 5];
			ctx.fillRect(-4, -2.2, 5 + roll() * 4, 3 + roll() * 2.5);
			ctx.restore();
		});
	};
	/** The pole of the sign, behind you. */
	const pole = (ctx, v) => {
		if (sign.hidden) return;
		const x = sign.offsetLeft + sign.offsetWidth / 2;
		const from = sign.offsetTop + sign.offsetHeight - 6;
		const to = Math.max(from + 30, v.base - 14 * v.k);
		ctx.fillStyle = '#8b979c';
		ctx.fillRect(x - 3, from, 6, to - from);
		ctx.fillStyle = '#c9d2d5';
		ctx.fillRect(x - 3, from, 2.4, to - from);
	};
	const you = (ctx, scene, phase) => {
		const { spec } = scene;
		person(ctx, people, scene, { name: spec.figure, who: state.who, phase });
		if (scene.night) lamp(ctx, scene, spec.sport === 'ride');
	};
	const still = (scene) => {
		const { v, list, road, extra, spec } = scene;
		const ctx = fit(canvas, v.w, v.h, v.q);
		[...list, null].forEach((sheet, i) => {
			if (extra && i === extra.at) {
				ctx.save();
				ctx.translate(extra.x, extra.y);
				ctx.scale(extra.k, extra.k);
				people.draw(ctx, 'bike', state.who, { tint: ['#3d2e80', 0.35] });
				ctx.restore();
			}
			if (i === road) {
				pole(ctx, v);
				you(ctx, scene, null);
			}
			if (sheet) ctx.drawImage(sheet.canvas, 0, 0, v.w, v.h);
			if (i === road) splash(ctx, scene, { name: spec.figure });
		});
		if (spec.kind === 'done') confetti(ctx, v);
	};
	/** The layers of a scene in three pictures, far, near and in front of you, as far down as you see them. */
	const packed = (scene) => {
		if (scene.packed) return scene.packed;
		const { v, list, road } = scene;
		const high = Math.min(v.h, el.classList.contains('wide') ? v.h : v.foot + 40);
		const join = (sheets) => {
			const c = document.createElement('canvas');
			const ctx = fit(c, v.w, high, v.q);
			for (const sheet of sheets) ctx.drawImage(sheet.canvas, 0, 0, v.w, v.h);
			return c;
		};
		const back = list.slice(0, road);
		scene.packed = {
			high,
			far: join(back.filter((sheet) => sheet.depth < 0.3)),
			near: join(back.filter((sheet) => sheet.depth >= 0.3)),
			front: join(list.slice(road))
		};
		return scene.packed;
	};
	/** The bushes that hide the place where two days meet. */
	const hedgeOf = (scene) => {
		if (scene.hedge) return scene.hedge;
		const { v, floor } = scene;
		const size = clamp(v.k / 1.7, 0.8, 1.3);
		const canvas = document.createElement('canvas');
		const ctx = fit(canvas, 300 * size, 190 * size, v.q);
		const g = { ctx, sun: 1, q: v.q, w: 300, h: 190 };
		bush(g, 110 * size, 120 * size, 74 * size, [floor, '#2b5a46', '#4b8a52', '#86bd62'], 4);
		bush(g, 186 * size, 134 * size, 62 * size, [floor, '#244d40', '#3f7a4c', '#74ad5a'], 9);
		scene.hedge = { canvas, w: 300 * size, h: 190 * size, x: 148 * size, y: 90 * size };
		return scene.hedge;
	};
	/** One moment of the ride from one day to the next: `t` goes from 0 to 1. */
	const between = (from, to, t, phase) => {
		const { v } = to;
		const ctx = fit(canvas, v.w, v.h, v.q);
		const fadeIn = ease(0.15, 0.85, t);
		const land = (s) => !['swim', 'row'].includes(s.spec.sport) || s.spec.kind === 'rest';
		const rolls = land(from) && land(to);
		const [a, b] = [packed(from), packed(to)];
		// On whole pixels of the screen a picture is copied and not worked out again: much faster.
		const snap = (x) => Math.round(x * v.q) / v.q;
		const put = (scene, name, x) => ctx.drawImage(scene[name], snap(x), 0, v.w, scene.high);
		// Far away the land passes slowly. What the old picture leaves open at the right is filled first.
		const shift = rolls ? v.w * 0.08 : 0;
		const open = Math.ceil(shift * t) + 1;
		if (rolls)
			ctx.drawImage(
				a.far,
				(v.w - open) * v.q,
				0,
				open * v.q,
				a.far.height,
				v.w - open,
				0,
				open,
				a.high
			);
		put(a, 'far', -shift * t);
		if (!rolls) put(a, 'near', 0);
		ctx.globalAlpha = fadeIn;
		const left = snap(shift * (1 - t));
		if (left) ctx.drawImage(b.far, 0, 0, left * v.q, b.far.height, 0, 0, left, b.high);
		put(b, 'far', shift * (1 - t));
		if (!rolls) put(b, 'near', 0);
		ctx.globalAlpha = 1;
		const row = (name) => {
			put(a, name, -v.w * t);
			put(b, name, v.w * (1 - t));
		};
		if (rolls) row('near');
		const scene = t < 0.5 ? from : to;
		const mid = {
			...scene,
			v: {
				...v,
				k: from.v.k + (v.k - from.v.k) * t,
				cx: from.v.cx + (v.cx - from.v.cx) * t,
				y: (x) => from.v.y(x) * (1 - t) + v.y(x) * t
			}
		};
		const { figure } = scene.spec;
		if (figure === 'rest') {
			ctx.globalAlpha = Math.abs(2 * t - 1);
			person(ctx, people, scene, { name: 'rest', who: state.who });
			ctx.globalAlpha = 1;
		} else
			person(ctx, people, mid, {
				name: { won: 'climb', wait: 'steady', ran: 'run' }[figure] ?? figure,
				who: state.who,
				phase
			});
		if (rolls) {
			row('front');
			const hedge = hedgeOf(to);
			ctx.drawImage(hedge.canvas, v.w * (1 - t) - hedge.x, v.base - hedge.y, hedge.w, hedge.h);
			return;
		}
		put(a, 'front', 0);
		ctx.globalAlpha = fadeIn;
		put(b, 'front', 0);
		ctx.globalAlpha = 1;
		if (figure !== 'rest') splash(ctx, mid, { name: figure, phase });
	};

	const box = (node) => {
		const [x, y] = [node.offsetLeft, node.offsetTop];
		return [x, y, x + node.offsetWidth, y + node.offsetHeight];
	};
	const hit = (a, b, room = 4) =>
		a[0] < b[2] + room && a[2] > b[0] - room && a[1] < b[3] + room && a[3] > b[1] - room;
	/** Puts the words on the picture: the bubble at your head, the sign beside the road, the minutes on the tops. */
	const place = (spec, v) => {
		const { head: face } = SIDES[spec.figure];
		const [hx, hy] = [v.cx + face[0] * v.k, v.y(v.cx) - face[1] * v.k - face[0] * v.k * spec.slope];
		const r = 21 * v.k;
		const faceBox = [hx - r, hy - r, hx + r, hy + r];
		sign.hidden = ['rest', 'goal', 'new'].includes(spec.kind);
		if (!sign.hidden) {
			const water = ['swim', 'row'].includes(spec.sport);
			const [w, h] = [sign.offsetWidth, sign.offsetHeight];
			const x = Math.min(v.free - w - 12, v.cx + 150 * v.k);
			const words =
				head.lastChild.offsetLeft + head.lastChild.offsetWidth > x - 8 ||
				head.firstChild.offsetWidth + 20 > x - 8;
			const y = Math.max(
				words ? v.sky - 6 : 60,
				water ? v.hz - h - 24 : Math.max(v.sky, v.y(x) - 112 * v.k - h)
			);
			sign.style.left = `${Math.round(x)}px`;
			sign.style.top = `${Math.round(y)}px`;
		}
		say.hidden = !spec.form;
		if (spec.form) {
			say.querySelector('span').textContent = spec.form[0];
			const defs = [];
			const art = bottle(spec.form[1], defs);
			say.querySelector('svg').innerHTML = `<defs>${defs.join('')}</defs>${art}`;
			const [w, h] = [say.offsetWidth, say.offsetHeight];
			// Behind the head for who looks right, and above it in the water and in the hammock.
			const above = ['swim', 'row', 'rest'].includes(spec.figure);
			let [x, y] = above
				? [hx - w * 0.3, hy - r - h - 12 - (spec.figure === 'swim' ? 40 * v.k : 0)]
				: [hx - r - w - 8, hy - h * 0.5];
			x = clamp(x, 12, v.free - w - 12);
			y = Math.max(y, v.sky);
			say.at = [x, y, x + w, y + h];
			if (!sign.hidden && above) x = Math.min(x, sign.offsetLeft - w - 10);
			say.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
			say.style.setProperty('--tail', above ? `${clamp(hx - x, 20, w - 20)}px` : `${w - 16}px`);
			say.at = [x, y, x + w, y + h];
		}
		labels.replaceChildren();
		if (['rest', 'goal', 'new', 'done'].includes(spec.kind)) return;
		const taken = [
			faceBox,
			box(head),
			...(say.hidden ? [] : [say.at]),
			...(sign.hidden ? [] : [box(sign)])
		];
		if (spec.sport !== 'ride' || !spec.place.startsWith('easy'))
			for (const top of tops(v)) {
				if (spec.place === 'swim' || spec.place === 'row' || spec.kind === 'easy') continue;
				const label = document.createElement('span');
				label.textContent = top.label;
				labels.append(label);
				const [w, h] = [label.offsetWidth, label.offsetHeight];
				const own = [top.x - w / 2, top.y - h - 5, top.x + w / 2, top.y - 5];
				if (taken.some((b) => hit(own, b)) || own[0] < 4) label.remove();
				else {
					label.style.left = `${Math.round(own[0])}px`;
					label.style.top = `${Math.round(own[1])}px`;
					taken.push(own);
				}
			}
	};
	const specOf = (i) => dayOf(state.sport, i === TODAY ? state.kind : WEEK[i][2], i);
	const days = at('.days');
	days.innerHTML = WEEK.map(
		([name, full], i) =>
			`<button aria-label="${full}" data-i="${i}"><span>${name}</span><i><canvas></canvas></i><small></small></button>`
	).join('');
	const fillCard = (spec) => {
		for (const [i, button] of [...days.children].entries()) {
			const own = specOf(i);
			const c = button.querySelector('canvas');
			const small = mini(
				own.place === 'new' ? 'easy' : own.place === 'goal' ? 'hard' : own.place,
				own.steps
			);
			const [W, H] = [96, 124];
			const ctx = fit(c, W, H, 1);
			const wide = (small.canvas.height * W) / H;
			ctx.drawImage(
				small.canvas,
				(small.canvas.width - wide) / 2,
				0,
				wide,
				small.canvas.height,
				0,
				0,
				W,
				H
			);
			button.classList.toggle('today', i === TODAY);
			button.classList.toggle(
				'done',
				Boolean(WEEK[i][3]) || (i === TODAY && state.kind === 'done')
			);
			button.setAttribute('aria-pressed', i === day);
			button.querySelector('small').textContent =
				own.kind === 'rest'
					? 'Rest'
					: hours(own.steps)
							.replace(/^(\d) h (\d\d)$/, '$1:$2')
							.replace(' min', '');
		}
		const fresh = state.kind === 'new';
		el.classList.toggle('fresh', fresh);
		at('.week span').textContent = {
			ride: '1 h of 4 h 20',
			run: '40 min of 3 h 05',
			swim: '30 min of 2 h',
			row: '45 min of 2 h 50'
		}[state.sport];
		const [go, soft] = at('.acts').children;
		const verb = { ride: 'Ride', run: 'Run', swim: 'Swim', row: 'Row' }[state.sport];
		[go.textContent, soft.textContent] =
			{
				rest: [`${verb} anyway`, ''],
				done: ['See your ' + NOUN[state.sport], ''],
				new: ['Pick a goal', `Just ${NOUN[state.sport]}`]
			}[spec.kind === 'rest' && day !== TODAY ? 'free' : WEEK[day][3] ? 'done' : spec.kind] ??
			(spec.kind === 'rest' ? ['', ''] : ['Start', 'Change']);
		at('.acts').hidden = !go.textContent;
		go.classList.toggle('soft', spec.kind === 'rest');
		soft.hidden = !soft.textContent;
		const [last, goal] = at('.rows').children;
		last.firstChild.textContent = `Last ${NOUN[state.sport]}`;
		last.lastChild.textContent = `Tuesday, ${LAST[state.sport]}`;
		goal.firstChild.textContent = GOAL[state.sport];
	};
	const finish = (scene) => {
		moving = 0;
		now = scene;
		place(scene.spec, scene.v);
		el.classList.remove('moving');
		still(scene);
	};
	const show = (animate = false) => {
		if (!el.clientWidth) return;
		if (wasKind !== `${state.sport}/${state.kind}`) day = TODAY;
		wasKind = `${state.sport}/${state.kind}`;
		cancelAnimationFrame(moving);
		const spec = specOf(day);
		head.firstChild.textContent = spec.words[0];
		head.lastChild.textContent = spec.words[1];
		fillCard(spec);
		const from = now;
		const scene = build(spec);
		el.style.setProperty('--ink', scene.ink);
		el.style.setProperty('--floor', scene.floor);
		if (
			!animate ||
			!from ||
			from === scene ||
			quiet.matches ||
			from.v.w !== scene.v.w ||
			from.v.h !== scene.v.h
		)
			return finish(scene);
		el.classList.add('moving');
		const start = performance.now();
		const long = 1300;
		const step = (time) => {
			const t = clamp((time - start) / long);
			if (t >= 1) return finish(scene);
			const s = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
			between(from, scene, s, s * (['run', 'swim', 'row'].includes(state.sport) ? 2 : 2.4));
			moving = requestAnimationFrame(step);
		};
		moving = requestAnimationFrame(step);
	};
	days.onclick = (e) => {
		const i = Number(e.target.closest('button')?.dataset.i ?? day);
		if (i === day) return;
		day = i;
		show(true);
	};
	return show;
};
