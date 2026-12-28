// SPDX-License-Identifier: Apache-2.0
// Shared by the copied pages of the app: puts a new drawing in the place of the old one, and lets
// you walk from page to page (at the end). Add ?now to the address to see the drawings as the app has them today.
// Load after lands.js; the drawings of a page are in coach.js, posters.js and so on.
globalThis.A = (() => {
	const { page, size } = document.body.dataset;
	const query = new URLSearchParams(location.search);
	/** The app as it is today, without the new drawings. */
	const now = query.has('now');
	/** The first element, or all of them, in the page. */
	const one = (selector, from = document) => from.querySelector(selector);
	const all = (selector, from = document) => [...from.querySelectorAll(selector)];
	/** The size of an element in whole pixels, and where it lies in another one. */
	const box = (el, inside = null) => {
		const r = el.getBoundingClientRect();
		const p = inside ? inside.getBoundingClientRect() : { left: 0, top: 0 };
		return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height };
	};
	/** Draws in the place of an old drawing and hides that one. */
	const replace = (old, w, h, art, { slice = '' } = {}) => {
		const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		el.setAttribute('viewBox', `0 0 ${w} ${h}`);
		el.setAttribute('class', `${old.getAttribute('class') ?? ''} new`);
		el.setAttribute('aria-hidden', 'true');
		if (slice) el.setAttribute('preserveAspectRatio', slice);
		el.innerHTML = art;
		old.after(el);
		old.style.display = 'none';
		return el;
	};
	/** Extra rules for this page: small moves of words that the new drawing asks for. */
	const css = (rules) => {
		const el = document.createElement('style');
		el.textContent = rules;
		document.head.append(el);
	};
	/** Reads the points of a path of straight lines, as "M-2 735V350.4L24 348.0…". */
	const points = (d) => {
		const list = [];
		let [x, y] = [0, 0];
		for (const [, letter, rest] of d.matchAll(/([MLVH])([^MLVHz]*)/g)) {
			const v = rest
				.trim()
				.split(/[\s,]+/)
				.map(Number);
			if (letter === 'V') y = v[0];
			else if (letter === 'H') x = v[0];
			else [x, y] = v;
			list.push([x, y]);
		}
		return list;
	};
	/** The height of a line of points at x. */
	const heightOf = (list) => (x) => {
		const i = list.findIndex(([px]) => px >= x);
		if (i <= 0) return list[i < 0 ? list.length - 1 : 0][1];
		const [[x0, y0], [x1, y1]] = [list[i - 1], list[i]];
		return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
	};
	/**
	 * The view that figures.js and places.js draw in: a rider of `k` pixels per centimetre whose
	 * back wheel starts at `left` and stands on `low`; `top` is where the words above it end.
	 */
	const view = (w, h, { k, left, low, top, peak = top + 8, slope = 0, foot = -30, ...rest }) => ({
		move: `translate(${D.n(left + 33.5 * k)} ${D.n(low - 34 * k)}) scale(${Math.round(k * 1000) / 1000})`,
		tilt: slope ? `rotate(${-slope} 49.500 34)` : '',
		v: {
			x0: -33.5 - left / k,
			x1: -33.5 + (w - left) / k,
			y0: 34 - low / k,
			y1: 34 + (h - low) / k,
			clear: 34 - (low - top) / k,
			foot,
			peak: 34 - (low - peak) / k,
			rise: (x) => -(x - 49.5) * Math.tan((slope * Math.PI) / 180),
			who: 'man',
			water: 0.6,
			dark: false,
			...rest
		}
	});
	/** Puts a bike of `k` pixels per centimetre with both wheels on the line y(x), around x. */
	const ride = (y, x, k) => {
		const from = x - 49.5 * k;
		let to = x + 49.5 * k;
		for (let i = 0; i < 8; i++)
			to = from + Math.sqrt(Math.max(1, (99 * k) ** 2 - (y(to) - y(from)) ** 2));
		const angle = (Math.atan2(y(to) - y(from), to - from) * 180) / Math.PI;
		return `translate(${D.n(from)} ${D.n(y(from))}) rotate(${D.n(angle)}) scale(${Math.round(k * 1000) / 1000}) translate(0 -34)`;
	};
	return {
		page,
		size,
		phone: size === 'phone',
		now,
		one,
		all,
		box,
		replace,
		css,
		points,
		heightOf,
		view,
		ride
	};
})();

/* Walking from page to page: a link or a button opens the copy of the page that the app would open. */
(() => {
	const { page, size, one, all } = A;
	// The page around the prototype shows which page you are on.
	if (window.parent !== window) window.parent.postMessage({ page }, '*');
	if (page === 'welcome') return;
	const LINKS = {
		'/': '',
		'/coach': 'coach',
		'/player': 'train',
		'/library': 'library-hard',
		'/routes': 'routes',
		'/athlete': 'athlete',
		'/time-machine': 'time-numbers'
	};
	const CLIMBS = ['time-climbs', 'climb-alpe', 'climb-galibier', 'climb-huy', 'climb-flat'];
	const RACES = ['race-1', 'race-2', 'race-3', 'race-4'];
	const running = one('input[name="time-sport"][value="run"]')?.checked;
	const TABS = running
		? {
				numbers: 'time-run-numbers',
				road: RACES[0],
				power: 'time-run-pace',
				bottles: 'time-run-bottles'
			}
		: { numbers: 'time-numbers', road: CLIMBS[0], power: 'time-power', bottles: 'time-bottles' };
	/** The same page for the other sport. */
	const SPORT = {
		'time-run-numbers': 'time-numbers',
		'time-run-pace': 'time-power',
		'time-run-bottles': 'time-bottles'
	};
	const other = () =>
		SPORT[page] ??
		Object.keys(SPORT).find((name) => SPORT[name] === page) ??
		(running ? CLIMBS[0] : RACES[0]);
	/** Today, Home has the drawings of the app too. */
	const home = () => (A.now ? `${size}-home.html` : '../16-your-rider-2.html');
	const go = (name) => {
		if (name !== page)
			location.href = `${name ? `${size}-${name}.html` : home()}${location.search}`;
	};

	let gone;
	/** What the prototype has no page for. */
	const miss = () => {
		const note = one('.miss') ?? Object.assign(document.createElement('p'), { className: 'miss' });
		note.setAttribute('role', 'status');
		if (!note.isConnected) document.body.append(note);
		note.textContent = 'Not in this prototype';
		clearTimeout(gone);
		gone = setTimeout(() => note.remove(), 2200);
	};
	A.css(
		'.miss{position:fixed;left:50%;bottom:7rem;z-index:60;translate:-50% 0;margin:0;padding:.75rem 1.25rem;border-radius:99px;background:#1d1a2b;color:#fff;font-weight:650;white-space:nowrap}'
	);

	/** Where a button leads; undefined when it leads nowhere. */
	const target = (button) => {
		const at = (selector) => all(selector).indexOf(button);
		if (button.id.startsWith('time-tab-')) return TABS[button.id.slice(9)];
		if (button.matches('.spots button')) return (running ? RACES : CLIMBS)[at('.spots button')];
		if (button.matches('.feel button'))
			return ['library-easy', 'library-medium', 'library-hard', 'library-all-out'][
				at('.feel button')
			];
		if (button.matches('.poster'))
			return /fondo/i.test(button.textContent) ? 'goal-fondo' : undefined;
		if (button.getAttribute('aria-label') === 'Back to the goals') return 'goals';
	};
	document.addEventListener(
		'click',
		(e) => {
			const el = e.target.closest('a, button');
			if (!el || el.getAttribute('href')?.startsWith('#')) return;
			e.preventDefault();
			e.stopPropagation();
			const sheet = el.closest('dialog');
			const label = el.getAttribute('aria-label');
			if (label === 'Train' && !sheet) return one('dialog[aria-label="Train"]').showModal();
			if (label === 'Close' && sheet) return sheet.close();
			const name = el.matches('a') ? LINKS[el.getAttribute('href')] : target(el);
			if (name === undefined) return miss();
			go(name);
		},
		true
	);
	document.addEventListener('change', (e) => {
		if (e.target.name === 'time-sport') go(other());
		else if (/^athlete-/.test(e.target.name)) {
			const [run, woman] = [
				'[name="athlete-sport"][value="run"]',
				'[name="athlete-body"][value="woman"]'
			].map((s) => one(s).checked);
			go(`athlete${woman ? '-woman' : ''}${run ? '-run' : ''}`);
		}
	});
})();
