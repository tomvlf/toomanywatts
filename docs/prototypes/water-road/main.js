// SPDX-License-Identifier: Apache-2.0
// The preview: the water scene in a scroller that works like the one on the Coach page.
import {
	measureRoad,
	roadFrame,
	roadRests,
	goalPlace,
	spot
} from '../../../src/lib/contexts/coaching/ui/road/road.ts';
import { stoneStop } from '../../../src/lib/contexts/coaching/ui/road/stones.ts';
import { waterRoad } from './scene.js';
import { FIGURES, loadFrames } from './figures.js';

/** The six goals, with how many weeks the made-up plan has and which week is now. */
const GOALS = [
	['open3', '3 km swim', 'Lake', 12, 6],
	['open5', '5 km swim', 'Sea', 16, 7],
	['swim1500', '1,500 m swim', 'Outdoor pool', 10, 3],
	['row2000', '2,000 m race', 'Regatta', 10, 4],
	['head', 'Head race', 'River', 14, 6],
	['rowhalf', 'Half marathon row', 'Night', 12, 5]
];
const state = { goal: 'open3', who: 'man' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const time = (min) =>
	min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;

/** One scene with its own scroller. */
function stage(pull) {
	const wide = pull.dataset.wide === 'yes';
	const track = pull.querySelector('.track');
	const box = pull.querySelector('.stage');
	const canvas = pull.querySelector('canvas');
	const stops = pull.querySelector('.stops');
	const head = pull.querySelector('.head');
	const back = pull.querySelector('.back');
	const endSign = pull.querySelector('.end');
	let [size, season, scene, buttons, goal] = [null, null, null, [], 1];
	let waiting = 0;
	let bound = null;
	const place = () => Math.min(goal, Math.max(1, goal - pull.scrollTop / size.step));
	/** Paints the picture and the words in the same step. */
	const draw = () => {
		const at = place();
		pull.dataset.at = at;
		scene.draw(at);
		const frame = roadFrame(size, season, at);
		const shown = new Map(frame.stops.map((s) => [s.index, s]));
		buttons.forEach((el, i) => {
			const stop = shown.get(i);
			el.hidden = !stop;
			if (!stop) return;
			const here = stop.here;
			const me = scene.spot(at, at);
			const p = !scene.label
				? stoneStop(stop, size, season, at, wide, scene.lane)
				: here
					? { x: me.x - 26, y: me.y + 8, size: 76, left: false }
					: scene.label(i, at);
			el.className = `stop${p.left ? ' left' : ''}${here ? ' here' : ''}`;
			// The sign stays clear of the hands; in a boat it is beside the stern, below the oars.
			const clear = here ? (p.left ? -1 : 1) * (scene.swims ? 20 : 6) : 0;
			const below = here && !scene.swims ? (wide ? 84 : 64) : 0;
			el.style.transform = `translate(${p.x + clear}px, ${p.y + below}px)`;
			el.style.setProperty('--size', `${here ? 76 : p.size}px`);
			el.style.setProperty('--s', stop.scale);
			el.firstChild.textContent = here ? '' : i < season.current ? '✓' : i + 1;
			const min = time(season.minutes[i]);
			const words = here
				? `<b>Week ${i + 1}</b>${i < season.current ? min : i === season.current ? `0 min of ${min}` : min}`
				: i === season.current
					? 'Today'
					: min;
			if (el.words !== words) el.lastChild.innerHTML = el.words = words;
			el.lastChild.style.opacity = stop.opacity;
		});
		endSign.hidden = !frame.end;
		// The name of the goal comes under you, where there is always room for it.
		if (frame.end) {
			const half = endSign.offsetWidth / 2;
			const x = Math.min(size.w - half - 4, Math.max(half + 4, scene.spot(at, at).x));
			endSign.style.transform = `translate(${x + half - size.w}px, ${size.me + 44}px)`;
		}
		back.hidden = Math.abs(at - season.now) < 0.5;
	};
	const redraw = () => {
		waiting ||= requestAnimationFrame(() => {
			waiting = 0;
			draw();
		});
	};
	const goTo = (at, smooth = true) => {
		bound = smooth && !calm ? at : null;
		pull.scrollTo({
			top: (goal - at) * size.step,
			behavior: smooth && !calm ? 'smooth' : 'instant'
		});
	};
	const settle = () => {
		const at = place();
		const rest =
			bound ?? roadRests(season).reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
		const there = Math.abs(rest - at) * size.step <= 1.5;
		bound = null;
		if (!there) goTo(rest);
	};
	const open = () => {
		const [id, name, , count, current] = GOALS.find(([g]) => g === state.goal);
		const minutes = Array.from({ length: count }, (_, i) =>
			i > count - 3
				? 70 - (i - count + 3) * 20
				: Math.round((75 + i * 8 - (i % 4 === 3 ? 35 : 0)) / 5) * 5
		);
		season = { minutes, current, now: current + 1, started: true };
		goal = goalPlace(season);
		head.querySelector('h2').textContent = name;
		head.querySelector('p').textContent = `${(count - current) * 7 - 3} days to go`;
		endSign.innerHTML = `<span><b>${name}</b>Sun 28 Feb</span>`;
		const [w, h] = [pull.clientWidth, pull.clientHeight];
		if (!w) return;
		size = measureRoad(
			w,
			h,
			wide ? 0 : pull.parentNode.querySelector('.card').offsetHeight,
			head.offsetHeight,
			wide
		);
		box.style.height = `${h}px`;
		track.style.height = `${h + (goal - 1) * size.step}px`;
		const dark = id === 'rowhalf';
		pull.style.setProperty('--on-sky', dark ? '#fff' : '#12344f');
		scene = waterRoad(canvas, {
			goalId: id,
			size,
			spot: (p, at) => spot(size, p, at),
			goal,
			weeks: minutes,
			current,
			now: season.now,
			wide,
			people,
			who: state.who
		});
		stops.replaceChildren();
		buttons = minutes.map((_, i) => {
			const el = document.createElement('button');
			el.append(document.createElement('i'), document.createElement('span'));
			el.ariaLabel = `Week ${i + 1}, ${time(minutes[i])}`;
			el.onclick = () => goTo(i === current ? season.now : i + 1);
			stops.append(el);
			return el;
		});
		goTo(season.now, false);
		draw();
	};
	pull.preview = (at) => scene.draw(at);
	pull.addEventListener('scroll', redraw, { passive: true });
	pull.addEventListener('scrollend', () => !grip && settle());
	for (const name of ['wheel', 'pointerdown', 'pointercancel'])
		pull.addEventListener(name, () => (bound = null), { passive: true });
	pull.addEventListener('keydown', (event) => {
		const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
		if (!by) return;
		event.preventDefault();
		const rests = roadRests(season);
		const from = bound ?? place();
		const i = rests.reduce(
			(best, r, j) => (Math.abs(r - from) < Math.abs(rests[best] - from) ? j : best),
			0
		);
		goTo(rests[Math.min(rests.length - 1, Math.max(0, i + by))]);
	});
	let grip = null;
	pull.addEventListener('pointerdown', (e) => {
		if (e.pointerType === 'mouse' && !e.target.closest('button'))
			grip = { y: e.clientY, top: pull.scrollTop };
	});
	addEventListener('pointermove', (e) => {
		if (grip) pull.scrollTop = grip.top + grip.y - e.clientY;
	});
	addEventListener('pointerup', () => {
		if (!grip) return;
		grip = null;
		settle();
	});
	back.onclick = () => goTo(season.now);
	let was = '';
	const watch = new ResizeObserver(() => {
		if (!ready) return;
		const is = `${pull.clientWidth} ${pull.clientHeight}`;
		if (is !== was) {
			was = is;
			open();
		}
	});
	watch.observe(pull);
	return open;
}

/** The frames of the swimmers and rowers; build.mjs puts them in the page. */
const people = { swimmer: {}, rower: {} };
let ready = false;
const stages = [...document.querySelectorAll('.pull')].map(stage);
const tabs = document.querySelector('#goals');
const show = () => {
	for (const el of tabs.children) el.setAttribute('aria-pressed', el.dataset.id === state.goal);
	for (const el of document.querySelectorAll('#who button'))
		el.setAttribute('aria-pressed', el.dataset.who === state.who);
	for (const open of stages) open();
};
for (const [id, name, where] of GOALS) {
	const el = document.createElement('button');
	el.dataset.id = id;
	el.innerHTML = `${name} <small>${where}</small>`;
	el.onclick = () => {
		state.goal = id;
		show();
	};
	tabs.append(el);
}
for (const el of document.querySelectorAll('#who button'))
	el.onclick = () => {
		state.who = el.dataset.who;
		show();
	};
Promise.all([
	document.fonts.ready,
	...Object.keys(FIGURES).flatMap((figure) =>
		['man', 'woman'].map(async (who) => {
			const frames = document.querySelector(`#${figure}-${who}`).textContent;
			people[figure][who] = await loadFrames(figure, frames);
		})
	)
]).then(() => {
	ready = true;
	show();
});
