// SPDX-License-Identifier: Apache-2.0
// Shared by the copied pages of the app: puts a new drawing in the place of the old one, and lets
// you walk from page to page (at the end). Add ?now to the address to see the drawings as the app has them today.
// Load after lands.js; the drawings of a page are in coach.js, posters.js and so on.
globalThis.A = (() => {
	const { page, size } = document.body.dataset;
	const query = new URLSearchParams(location.search);
	/** The app as it is today, without the new drawings. */
	const now = query.has('now');
	/** ?sport=swim or ?sport=row shows a page for a sport on the water, with its own drawings. */
	const water = ['swim', 'row'].includes(query.get('sport')) ? query.get('sport') : '';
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
	return {
		page,
		size,
		phone: size === 'phone',
		now,
		water,
		one,
		all,
		box,
		replace,
		css,
		points
	};
})();

/* The drawings and the words of the water, before the drawings of this page look for them. */
if (A.water)
	document.write(
		[
			'swimmers',
			'waters',
			'fronts',
			'behind',
			'library',
			'goals',
			'posters',
			'time',
			'train',
			'pages'
		]
			.map((name) => `<script src="../../water/${name}.js"></scr` + 'ipt>')
			.join('')
	);

/* Walking from page to page: a link or a button opens the copy of the page that the app would open. */
(() => {
	const { page, size, one, all } = A;
	const query = new URLSearchParams(location.search);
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
	if (A.water)
		Object.assign(LINKS, { '/time-machine': 'time-run-numbers', '/athlete': 'athlete-run' });
	// A phone does not record a swim, so a swim is not on Train.
	if (A.water === 'swim') delete LINKS['/player'];
	const home = () =>
		A.water
			? `../18-on-the-water.html?as=${A.water}&`
			: A.now
				? `${size}-home.html`
				: '../16-your-rider-2.html';
	const go = (name) => {
		if (name !== page)
			location.href = name
				? `${size}-${name}.html${location.search}`
				: A.water
					? home()
					: `${home()}${location.search}`;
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
			if (!el || el.matches('.stop, .pill') || el.getAttribute('href')?.startsWith('#')) return;
			e.preventDefault();
			e.stopPropagation();
			if (el.dataset.water) {
				query.set('goal', el.dataset.water);
				location.href = `${size}-goal-fondo.html?${query}`;
				return;
			}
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
