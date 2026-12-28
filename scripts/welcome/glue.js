// SPDX-License-Identifier: Apache-2.0
// The welcome page's drawings, put in the place of the two old landscapes. This file is not loaded
// as it is: scripts/welcome-land.mjs appends it to the drawings it bundles into
// static/welcome-assets/land.js, where WELCOME is in scope. No imports and no style elements: the
// page's security policy allows neither, so the few layout rules the drawings ask for are set as
// style properties instead.
(() => {
	/** The first element matching `selector` under `from`. */
	const one = (selector, from = document) => from.querySelector(selector);
	/** All elements matching `selector` under `from`. */
	const all = (selector, from = document) => [...from.querySelectorAll(selector)];
	/** The size of `el` in pixels, and where it lies in `inside` (the page when null). */
	const box = (el, inside = null) => {
		const r = el.getBoundingClientRect();
		const p = inside ? inside.getBoundingClientRect() : { left: 0, top: 0 };
		return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height };
	};
	/** A computer from 900 px, as the drawings ask. */
	const wide = () => innerWidth >= 900;
	/** What the opening drawing measures of the hero: the words and the phone in front. */
	const hero = (part, w, h) => ({
		w,
		h,
		big: wide(),
		words: box(one('.acts', part), part),
		phone: box(one('.phone:not(.back)', part), part)
	});
	/** What the evening drawing measures of the start section: the steps, the title, the button. */
	const start = (part, w, h) => ({
		w,
		h,
		big: wide(),
		steps: all('li', part).map((li) => box(li, part)),
		title: box(one('h2', part), part),
		button: box(one('.go', part), part),
		last: Math.max(
			...all('li p', part)
				.slice(wide() ? 2 : 0)
				.map((p) => box(p, part))
				.map((b) => b.y + b.h)
		)
	});
	/** Puts a drawing in the place of the old landscape and hides that one. */
	const replace = (old, w, h, art) => {
		const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		el.setAttribute('viewBox', `0 0 ${w} ${h}`);
		el.setAttribute('class', `${old.getAttribute('class') ?? ''} new`);
		el.setAttribute('aria-hidden', 'true');
		el.innerHTML = art;
		old.after(el);
		old.style.display = 'none';
		// The stylesheet positions the old landscape for its own shape; the new one fills its part.
		el.style.top = '0';
		el.style.height = '100%';
		return el;
	};
	/** The room the drawings ask for around the words, on narrow pages only, as properties. */
	const room = () => {
		const narrow = !wide();
		const phones = one('.hero .phones');
		const start = one('.start');
		if (phones) phones.style.marginTop = narrow ? '6.25rem' : '';
		if (start) start.style.paddingBottom = narrow ? '17rem' : '';
	};
	/** Draws in the place of the old landscape, and again when the part gets another size. */
	const show = (part, facts, draw) => {
		const old = one('.land', part);
		let last = '';
		const paint = () => {
			const { width, height } = part.getBoundingClientRect();
			const size = `${Math.round(width)} ${Math.round(height)}`;
			if (size === last) return;
			last = size;
			one('.land.new', part)?.remove();
			replace(old, Math.round(width), Math.round(height), draw(facts(part, width, height)));
		};
		new ResizeObserver(paint).observe(part);
		paint();
	};
	room();
	addEventListener('resize', room);
	show(one('.hero'), hero, WELCOME.opening);
	show(one('.start'), start, WELCOME.evening);
})();
