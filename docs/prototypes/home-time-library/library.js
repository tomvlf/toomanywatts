// SPDX-License-Identifier: Apache-2.0
// The Library: how hard is the land you move through, how long is how far along the road you are.
// Slide yourself along the road to choose the time; the stones beside it count the hours.
import { pose } from './people.js';
import { clamp, fade, glass, lerp, poly, shadow } from './scenery.js';
import { fit, mini, paintPlace, person, sharp, splash } from './view.js';
import { TIMES, counts, workouts, written } from './workouts.js';

const EFFORTS = [
	['easy', 'Easy'],
	['medium', 'Medium'],
	['hard', 'Hard'],
	['allout', 'All out']
];
/** The land for each effort. */
const PLACE = {
	ride: { easy: 'easy', medium: 'medium', hard: 'hard', allout: 'allout' },
	run: { easy: 'easy', medium: 'medium', hard: 'run', allout: 'allout' },
	swim: { easy: 'swim', medium: 'swimmedium', hard: 'swimhard', allout: 'swimhard' },
	row: { easy: 'row', medium: 'rowmedium', hard: 'rowhard', allout: 'rowhard' }
};
/** The mountains behind the road: as many and as high as the effort. */
const PEAKS = {
	easy: [],
	medium: [[0.62, 0.3, 0.5]],
	hard: [
		[0.5, 0.14, 0.72],
		[0.82, 0.17, 1]
	],
	allout: [
		[0.34, 0.1, 0.7],
		[0.57, 0.1, 0.86],
		[0.84, 0.14, 1]
	]
};
const ICONS = {
	search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
	saved: '<path d="M6.500 4h11v16L12 15.500 6.500 20z"/>',
	plus: '<path d="M12 5v14M5 12h14"/>'
};
/** The pool has a light floor; white words need a darker one. */
const floorOf = (color) => (color === '#85dbe6' ? '#0f6c8e' : color);
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const color = (effort) =>
	effort < 0.6
		? '#7588a0'
		: effort < 0.78
			? '#2f86d4'
			: effort < 0.9
				? '#3a975d'
				: effort < 1.03
					? '#d6a62a'
					: effort < 1.25
						? '#dd6b33'
						: '#cf3f34';
/** The shape of a workout: one block for every step. */
const shape = ({ steps, minutes }, high) => {
	let now = 0;
	const gap = minutes * 0.0035;
	return `<svg viewBox="0 0 ${minutes} 1.400" preserveAspectRatio="none" style="height:${high}rem" aria-hidden="true">${steps
		.map(([long, a, b = a]) => {
			const from = now;
			now += long;
			return `<path d="M${from} 1.400V${(1.4 - a).toFixed(3)}L${(now - Math.min(gap, long * 0.2)).toFixed(3)} ${(1.4 - b).toFixed(3)}V1.400z" fill="${color((a + b) / 2)}"/>`;
		})
		.join('')}</svg>`;
};

/** The Library page in `el`. Returns a function that shows the chosen sport and person. */
export const libraryPage = (el, state, people) => {
	el.innerHTML = `<div class="land"><canvas class="art"></canvas>
<header class="head"><h2>Library</h2><div class="tools"><button aria-label="Search">${icon('search')}</button><button aria-label="Saved">${icon('saved')}</button><button aria-label="New workout">${icon('plus')}</button></div><output class="long"></output></header>
<div class="bars" aria-hidden="true"></div><div class="thumb" aria-hidden="true"><svg viewBox="0 0 40 20"><path d="M12 4L6 10l6 6M28 4l6 6-6 6"/></svg></div><input type="range" step="5" aria-label="How long" />
<div class="efforts" role="group" aria-label="How hard">${EFFORTS.map(([id, name]) => `<button data-id="${id}"><canvas></canvas><span>${name}</span></button>`).join('')}</div></div>
<section class="sheet"><div class="graph"></div><div class="name"><div><b></b><span></span></div><div><b></b><span></span></div></div><div class="acts"><button class="go">Start</button><button class="soft">Another</button></div><div class="others"></div></section>`;
	const at = (name) => el.querySelector(name);
	const [land, canvas, long, bars, thumb, slider, efforts, sheet] = [
		'.land',
		'.art',
		'.long',
		'.bars',
		'.thumb',
		'input',
		'.efforts',
		'.sheet'
	].map(at);
	const quiet = matchMedia('(prefers-reduced-motion: reduce)');
	const scenes = new Map();
	let effort = 'hard';
	let minutes = 60;
	let chosen = 0;
	let now = null;
	let spot = null;
	let frame = 0;
	let turned = 0;

	const look = () => {
		const { sport } = state;
		const w = land.clientWidth;
		const h = bars.offsetTop + 6;
		const swim = sport === 'swim';
		const size = clamp(h / 420, 0.84, 1.55);
		const k = size * { ride: 1, run: 1, swim: 0.84, row: 0.68 }[sport];
		const base = h - (swim ? 150 * size : sport === 'row' ? 76 * size : 56 * size);
		const edge = clamp({ ride: 88, run: 62, swim: 122, row: 150 }[sport] * k, 56, w * 0.27);
		const steep = Math.min(
			{ easy: 0, medium: 0, hard: 0.11, allout: 0.2 }[effort],
			(46 * k) / (w / 2)
		);
		const water = swim || sport === 'row';
		const roll = effort === 'medium' && !water ? 7 * k : 0;
		return {
			w,
			h: h + 24,
			q: sharp(),
			k,
			base,
			cx: w / 2,
			edge,
			y: (x) =>
				base - (water ? 0 : (x - w / 2) * steep) - roll * Math.sin((x / w) * Math.PI * 3.4 + 0.6),
			hz: base - (swim ? 34 : 77) * k,
			sky: at('.head').offsetHeight * 0.62,
			peaks: PEAKS[effort].map(([x, half, high]) => ({ x, half, h: high, label: '' }))
		};
	};
	const { round } = Math;
	const xOf = (v, m) =>
		lerp(
			v.edge,
			v.w - v.edge,
			(m - TIMES[state.sport].from) / (TIMES[state.sport].to - TIMES[state.sport].from)
		);
	/** A white stone with a yellow head, as beside French roads; on the water a buoy. */
	const stone = (g, v, x, text) => {
		const { ctx } = g;
		const water = ['swim', 'row'].includes(state.sport);
		const s = clamp(v.k, 0.85, 1.4);
		const y = water
			? v.hz + (v.base - v.hz) * (state.sport === 'swim' ? 0.55 : 0.6)
			: v.y(x) - 13 * v.k;
		const [w, h] = [32 * s, 40 * s];
		ctx.font = `800 ${13 * s}px Figtree, sans-serif`;
		ctx.textAlign = 'center';
		if (water) {
			ctx.fillStyle = glass('#0b2c44', 0.25);
			ctx.beginPath();
			ctx.ellipse(x, y + 2, w * 0.66, 4 * s, 0, 0, 7);
			ctx.fill();
			ctx.fillStyle = '#f0603a';
			ctx.beginPath();
			ctx.ellipse(x, y - h * 0.34, w * 0.58, h * 0.42, 0, 0, 7);
			ctx.fill();
			ctx.fillStyle = glass('#ffd9b8', 0.55);
			ctx.beginPath();
			ctx.ellipse(x + w * 0.2 * g.sun, y - h * 0.54, w * 0.22, h * 0.1, 0.3 * g.sun, 0, 7);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.fillText(text, x, y - h * 0.22);
			return;
		}
		shadow(g, x, y, w * 0.8);
		const body = (from, tone) => {
			ctx.fillStyle = tone;
			ctx.beginPath();
			ctx.moveTo(x - w / 2, y);
			ctx.lineTo(x - w / 2, y - h * 0.62);
			ctx.bezierCurveTo(x - w / 2, y - h * 1.1, x + w / 2, y - h * 1.1, x + w / 2, y - h * 0.62);
			ctx.lineTo(x + w / 2, y);
			ctx.closePath();
			ctx.save();
			ctx.clip();
			ctx.fillRect(x - w, y - h * 1.2, w * 2, h * (1.2 - from));
			ctx.restore();
		};
		body(0, '#fbf7ec');
		body(0.6, '#f2b632');
		poly(
			g,
			[
				[x - w / 2, y],
				[x - w / 2, y - h * 0.62],
				[x - w * 0.36, y - h * 0.62],
				[x - w * 0.36, y]
			],
			glass('#5a4a52', 0.16)
		);
		ctx.fillStyle = '#3a2430';
		ctx.fillText(text, x, y - h * 0.2);
	};
	/** The land in two pictures, behind you and in front of you, so that sliding costs almost nothing. */
	const build = () => {
		const v = look();
		const key = [state.sport, effort, v.w, v.h].join('/');
		if (scenes.has(key)) return scenes.get(key);
		const scene = paintPlace(PLACE[state.sport][effort], v);
		scene.floor = floorOf(scene.floor);
		const water = ['swim', 'row'].includes(state.sport);
		if (water && effort === 'allout')
			for (const { canvas: c } of scene.list) {
				const ctx = c.getContext('2d');
				ctx.save();
				ctx.globalCompositeOperation = 'source-atop';
				ctx.fillStyle = glass('#ff3d2e', 0.24);
				ctx.fillRect(0, 0, v.w, v.h);
				ctx.restore();
			}
		const ctx = scene.list[scene.road - 1].canvas.getContext('2d');
		for (const m of TIMES[state.sport].stones)
			stone({ ctx, sun: 1 }, v, xOf(v, m), m % 60 ? `${m}` : `${m / 60} h`);
		const join = (list, last) => {
			const c = document.createElement('canvas');
			const to = fit(c, v.w, v.h, v.q);
			for (const { canvas: one } of list) to.drawImage(one, 0, 0, v.w, v.h);
			if (last) {
				to.fillStyle = fade({ ctx: to }, v.h - 64, v.h - 24, [glass(scene.floor, 0), scene.floor]);
				to.fillRect(0, v.h - 64, v.w, 65);
			}
			return c;
		};
		const made = {
			...scene,
			key,
			back: join(scene.list.slice(0, scene.road)),
			front: join(scene.list.slice(scene.road), true),
			figure: pose(state.sport, effort)
		};
		if (scenes.size > 8) scenes.delete(scenes.keys().next().value);
		scenes.set(key, made);
		return made;
	};
	const draw = (phase = null, old = null, share = 1) => {
		const { v } = now;
		const ctx = fit(canvas, v.w, v.h, v.q);
		const one = (scene) => {
			const x = spot;
			const look2 = { name: scene.figure, who: state.who, x, phase };
			ctx.drawImage(scene.back, 0, 0, v.w, v.h);
			person(ctx, people, scene, look2);
			ctx.drawImage(scene.front, 0, 0, v.w, v.h);
			splash(ctx, scene, look2);
		};
		if (old) one(old);
		ctx.globalAlpha = share;
		one(now);
		ctx.globalAlpha = 1;
	};
	/** Goes to the chosen time, or fades to other land. */
	const move = (old = null) => {
		cancelAnimationFrame(frame);
		const goal = xOf(now.v, minutes);
		if (spot === null || quiet.matches) {
			spot = goal;
			return draw();
		}
		const [from, start] = [spot, performance.now()];
		const time = old ? 380 : clamp(Math.abs(goal - from) * 5, 120, 420);
		const step = (t) => {
			const u = clamp((t - start) / time);
			const before = spot;
			spot = lerp(from, goal, 1 - (1 - u) ** 2);
			turned += (spot - before) / (now.v.k * 210);
			if (u >= 1) return draw();
			draw(turned, old, old ? u : 1);
			frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
	};
	const fill = () => {
		const list = workouts(state.sport, effort, minutes);
		const top = list[chosen % list.length];
		const text = written(minutes).split(/(?<=\d) /);
		long.innerHTML = text
			.map((t) => (/^\d+$/.test(t) ? `<b>${t}</b>` : `<small>${t}</small>`))
			.join(' ');
		at('.graph').innerHTML = shape(top, 6.2);
		const [a, b] = at('.name').children;
		[a.children[0].textContent, a.children[1].textContent] = [top.name, top.kind];
		[b.children[0].textContent, b.children[1].textContent] = [written(minutes), `${top.load} load`];
		at('.others').innerHTML = list
			.filter((one) => one !== top)
			.map(
				(one) =>
					`<button data-i="${list.indexOf(one)}">${shape(one, 2.6)}<span><b>${one.name}</b>${one.kind}</span><em>${written(minutes)}</em></button>`
			)
			.join('');
		const { from } = TIMES[state.sport];
		[...bars.children].forEach((bar, i) =>
			bar.classList.toggle('on', Math.abs(from + i * 5 - minutes) <= 5)
		);
		slider.value = minutes;
		slider.setAttribute('aria-valuetext', written(minutes));
		thumb.style.translate = `${round(xOf(now.v, minutes) - thumb.offsetWidth / 2)}px 0`;
	};
	const show = () => {
		if (!land.clientWidth) return;
		const { from, to } = TIMES[state.sport];
		minutes = clamp(minutes, from, to);
		[slider.min, slider.max] = [from, to];
		const old = now;
		now = build();
		el.style.setProperty('--ink', now.ink);
		el.style.setProperty('--floor', now.floor);
		bars.innerHTML = counts(state.sport, effort)
			.map((n) => `<i style="height:${Math.max(6, n * 2.5)}%"></i>`)
			.join('');
		const pad = now.v.edge - (now.v.w - 2 * now.v.edge) / (bars.children.length - 1) / 2;
		bars.style.paddingInline = slider.style.paddingInline = `${pad}px`;
		for (const button of efforts.children) {
			const id = button.dataset.id;
			button.setAttribute('aria-pressed', id === effort);
			const small = mini(
				PLACE[state.sport][id],
				[[1, { easy: 0.5, medium: 0.8, hard: 0.92, allout: 1 }[id]]],
				[300, 240]
			);
			const ctx = fit(button.querySelector('canvas'), 200, 124, 1);
			const high = (small.canvas.width * 124) / 200;
			ctx.drawImage(
				small.canvas,
				0,
				small.canvas.height - high,
				small.canvas.width,
				high,
				0,
				0,
				200,
				124
			);
			if (id === 'allout' && ['swim', 'row'].includes(state.sport)) {
				ctx.fillStyle = glass('#ff3d2e', 0.24);
				ctx.fillRect(0, 0, 200, 124);
			}
			button.style.setProperty('--own', floorOf(small.floor));
		}
		fill();
		const same =
			old &&
			old.key !== now.key &&
			old.v.w === now.v.w &&
			old.v.h === now.v.h &&
			old.key.split('/')[0] === state.sport;
		if (!same) spot = null;
		move(same ? old : null);
	};
	slider.oninput = () => {
		if (!now) return;
		minutes = Number(slider.value);
		chosen = 0;
		fill();
		move();
	};
	// You can also pull yourself along the road.
	const pull = (e) => {
		const v = now.v;
		const { from, to } = TIMES[state.sport];
		const x = e.clientX - land.getBoundingClientRect().left;
		const m = clamp(round(lerp(from, to, (x - v.edge) / (v.w - 2 * v.edge)) / 5) * 5, from, to);
		if (m === minutes) return;
		minutes = m;
		chosen = 0;
		fill();
		move();
	};
	for (const part of [canvas, slider]) {
		part.onpointerdown = (e) => {
			part.setPointerCapture(e.pointerId);
			if (part === slider) {
				e.preventDefault();
				slider.focus({ focusVisible: false });
			}
			pull(e);
		};
		part.onpointermove = (e) => e.buttons && pull(e);
	}
	efforts.onclick = (e) => {
		const id = e.target.closest('button')?.dataset.id;
		if (!id || id === effort) return;
		effort = id;
		chosen = 0;
		show();
	};
	sheet.onclick = (e) => {
		const other = e.target.closest('.others button');
		if (other) chosen = Number(other.dataset.i);
		else if (e.target.closest('.soft')) chosen += 1;
		else return;
		fill();
	};
	return show;
};
