// SPDX-License-Identifier: Apache-2.0
// The proposal page: a live prototype beside every drawing of the app, the current one and the new.
{
	// Home in each situation: what the prototype opens with, its name, and the color around it.
	const DAYS = {
		hard: ['as=hard', 'Hard ride', '#ffd98f'],
		medium: ['as=medium', 'Medium ride', '#d3ea9f'],
		easy: ['as=easy', 'Easy ride', '#b5e2f5'],
		long: ['as=long', 'Long ride', '#ffcfae'],
		run: ['as=run', 'Easy run', '#ffcfdd'],
		rest: ['state=rest', 'Rest day', '#d3ccf8'],
		night: ['as=hard&hour=19', 'After dark', '#b9c0ee'],
		done: ['state=done', 'After your ride', '#ffd98f'],
		goal: ['state=goal', 'Goal day', '#c4e7f6'],
		held: ['state=held', 'Too sore to go hard', '#ecc9a0'],
		saturday: ['as=hard&day=5', 'A look at Saturday', '#ffcfae'],
		missed: ['state=missed&day=1', 'Nobody rode', '#cfd8da'],
		free: ['state=bare', 'No plan', '#b5e2f5'],
		new: ['state=new', 'First visit', '#fbdcc2'],
		woman: ['as=long&who=woman&hour=10', 'As a woman', '#ffcfae'],
		slate: ['as=hard&scheme=slate', 'Dark colors', '#ffd98f']
	};
	// Every other page: its name, the color around it and what the drawing says. A page without that
	// last line is only in the menu.
	const PAGES = {
		Coach: {
			coach: ['Your plan', '#ffd98f', 'One road to your goal. Each stone is a week.'],
			goals: ['Pick a goal', '#dfe8d6', 'Every goal is a place, with someone in it.'],
			'goal-fondo': ['A goal, opened', '#ffd9a8', 'You at the start, the finish at the end.']
		},
		Train: {
			train: ['Up next', '#cbb6e8', 'The ring is the workout, the label where you ride it.']
		},
		Routes: {
			routes: ['A route', '#f8dc83', 'The hills are its heights. Drag a flag to ride a part.']
		},
		Library: {
			'library-easy': ['Easy', '#b5e2f5', 'Flat, along the canal.'],
			'library-medium': ['Medium', '#d3ea9f', 'Up and down through the woods.'],
			'library-hard': ['Hard', '#ffd98f', 'One long climb.'],
			'library-all-out': ['All out', '#ffbfa8', 'A wall, between the fans.']
		},
		Athlete: {
			athlete: ['On the bike', '#c9e7e2', 'The same numbers, now with a face and a view.'],
			'athlete-woman-run': ['Running, as a woman', '#d9d0f6', 'Other clothes for another sport.'],
			'athlete-woman': ['On the bike, as a woman', '#d9d0f6'],
			'athlete-run': ['Running', '#c9e7e2']
		},
		'Time machine': {
			'time-numbers': ['Numbers', '#ffd9a0', 'The dark side is then, the sunny side is now.'],
			'time-power': ['Power', '#ffd9a0', 'The yellow edge is what you gained.'],
			'time-bottles': ['Bottles', '#d9ee9f', 'Taller is fitter, fuller is fresher.'],
			'time-climbs': ['Mont Ventoux', '#ffcf9f', 'White rock and the mast.'],
			'climb-alpe': ['Alpe d’Huez', '#a9c8f0', 'Hairpins, chalets and fans.'],
			'climb-galibier': ['Col du Galibier', '#cbb7ea', 'Above the trees, at dusk.'],
			'climb-huy': ['Mur de Huy', '#ffe0a0', 'Chapels all the way up.'],
			'climb-flat': ['40 km flat', '#bfe4f7', 'Tulips and a mill.'],
			'race-1': ['5 km', '#c8ecd2', 'Around the park.'],
			'race-2': ['10 km', '#bfe3dd', 'Along the water.'],
			'race-3': ['Half marathon', '#ffc9bb', 'By the sea to the lighthouse.'],
			'race-4': ['Marathon', '#ffbfa0', 'Into the city.'],
			'time-run-numbers': ['Numbers, running', '#ffd9a0'],
			'time-run-pace': ['Pace, running', '#ffd9a0'],
			'time-run-bottles': ['Bottles, running', '#d9ee9f']
		},
		'Nothing there yet': {
			'time-new': ['Time machine', '#ffd9a0', 'You, a month from now.'],
			'activities-new': ['Activities', '#dcebdf', 'A frame that waits for your first ride.'],
			'heatmap-new': ['Heatmap', '#bdaee2', 'The road lights up behind you.'],
			'routes-new': ['Routes', '#f8dc83', 'A signpost without names.'],
			error: ['Page not found', '#cfe9e0', 'The road ends here.']
		},
		'Welcome page': {
			welcome: ['Top of the page', '#ffd9a0', 'The road from you to the flag.'],
			start: ['Get started', '#a9c0ea', 'The way up, now with the lights on.']
		}
	};
	const FLAT = Object.assign({}, ...Object.values(PAGES));
	// Each thing in the picture of Home: its cut, the situation it opens, and what it tells you.
	const TELLS = [
		[
			'place',
			'medium',
			'The place is the kind of day',
			'Rock is hard, lavender is long, a garden is rest.'
		],
		['hills', 'hard', 'The hills are your workout', 'Wider is longer, higher is harder.'],
		['pose', 'easy', 'The rider shows how it feels', 'Pushing, cruising or lying down.'],
		[
			'bottle',
			'goal',
			'The bottle is your form',
			'Empty is tired, full is fresh, like on Athlete.'
		],
		['sign', 'run', 'The road sign is your goal', 'The days to go. Tap it for the coach.'],
		[
			'week',
			'saturday',
			'Your week is seven small views',
			'Taller is longer. Tap a day and you ride there.'
		],
		['dark', 'long', 'When you are back', 'And if it gets dark on the way.'],
		['barrier', 'held', 'A closed road is “not today”', 'The button offers an easy ride instead.'],
		['flags', 'done', 'A flag for each part you held', 'After the ride, with a crowd.']
	];
	const $ = (id) => document.getElementById(id);
	const all = (selector) => [...document.querySelectorAll(selector)];
	const small = matchMedia('(max-width: 899px)');
	const still = matchMedia('(prefers-reduced-motion: reduce)');
	let at = 'hard';
	let size = 'phone';
	let current = false;
	const nameOf = (id) => (DAYS[id] ? `Home: ${DAYS[id][1].toLowerCase()}` : FLAT[id][0]);
	const colorOf = (id) => (DAYS[id] ? DAYS[id][2] : FLAT[id][1]);

	const pair = (id, name, line, { high = 519, file = id, screen = '' } = {}) => {
		const pictures = ['-now', '']
			.map(
				(when) =>
					`<img src="thumbs/app/${file}${when}.webp" width="440" height="${high}" loading="lazy" alt="${when ? 'Current' : 'New'}">`
			)
			.join('');
		return `<li><button type="button" class="pick" data-id="${id}"${screen && ` data-screen="${screen}"`}><span class="both">${pictures}</span><b>${name}</b><span>${line}</span></button></li>`;
	};
	/** The goals on a wide screen are other, taller drawings. */
	const wide = pair('goals', 'Pick a goal, on a wide screen', 'Taller posters, with more to see.', {
		file: 'goals-wide',
		screen: 'desk'
	});
	const group = (name, pairs) =>
		`<div class="group${pairs.length === 1 ? ' single' : ''}"><h2>${name}</h2><ul class="pairs">${pairs.join('')}</ul></div>`;
	$('list').innerHTML =
		group('Home', [
			pair('hard', 'A hard ride', 'The hills are your workout, the place is the kind of day.', {
				file: 'home'
			}),
			pair('rest', 'A rest day', 'Nothing to do, and you can see it.')
		]) +
		Object.entries(PAGES)
			.map(([name, pages]) =>
				group(
					name,
					Object.entries(pages)
						.filter(([, [, , line]]) => line)
						.map(([id, [title, , line]]) =>
							pair(id, title, line, name === 'Nothing there yet' ? { high: 891 } : {})
						)
						.concat(name === 'Coach' ? wide : [])
				)
			)
			.join('');
	$('tells').innerHTML = TELLS.map(
		([cut, id, name, line]) =>
			`<li><button type="button" class="pick" data-id="${id}"><img class="one" src="thumbs/rider/cut-${cut}.webp" width="720" height="450" loading="lazy" alt=""><b>${name}</b><span>${line}</span></button></li>`
	).join('');
	$('all').innerHTML = Object.entries(DAYS)
		.map(
			([id, [, name]]) =>
				`<li><button type="button" class="pick" data-id="${id}"><img class="one" src="thumbs/rider/${id}.webp" width="390" height="844" loading="lazy" alt=""><b>${name}</b></button></li>`
		)
		.join('');
	const options = (list) =>
		list.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
	all('[data-page]').forEach((box) => {
		box.innerHTML =
			`<optgroup label="Home">${options(Object.entries(DAYS).map(([id, [, name]]) => [id, name]))}</optgroup>` +
			Object.entries(PAGES)
				.map(
					([name, pages]) =>
						`<optgroup label="${name}">${options(Object.entries(pages).map(([id, [title]]) => [id, title]))}</optgroup>`
				)
				.join('');
	});

	const fit = () => {
		const [w, h] = size === 'phone' ? [390, 844] : [1392, 850];
		const tools = size === 'phone' ? 190 : 124;
		const scale = Math.min(($('fit').clientWidth - 24) / w, (innerHeight - tools) / h, 1);
		Object.assign($('frame').style, {
			width: `${w}px`,
			height: `${h}px`,
			transform: `translateY(12px) scale(${scale}) translateX(-50%)`,
			borderRadius: size === 'phone' ? '44px' : '16px'
		});
		$('fit').style.height = `${h * scale + 24}px`;
	};
	const address = () => {
		const now = current ? '?now' : '';
		const screen = small.matches ? 'phone' : size;
		if (at === 'welcome' || at === 'start')
			return `app/welcome.html${now}${at === 'start' ? '#start' : ''}`;
		if (!DAYS[at]) return `app/${screen}-${at}.html${now}`;
		if (current) return `app/${screen}-home${at === 'rest' ? '-rest' : ''}.html${now}`;
		return `16-your-rider-2.html?${DAYS[at][0].includes('scheme') ? '' : 'scheme=sage&'}${DAYS[at][0]}`;
	};
	/** Marks the page that is open, everywhere on this page. */
	const mark = () => {
		all('.pick').forEach((b) =>
			b.setAttribute(
				'aria-current',
				String(
					b.dataset.id === at && (b.dataset.screen ?? (at === 'goals' ? 'phone' : size)) === size
				)
			)
		);
		all('[data-page]').forEach((box) => (box.value = at));
		all('[data-when]').forEach((b) =>
			b.setAttribute('aria-pressed', String((b.dataset.when === 'current') === current))
		);
		// On a phone one button switches between the two; it says what you get.
		$('over-when').textContent = current ? 'New' : 'Current';
		document.documentElement.style.setProperty('--stage', colorOf(at));
	};
	const load = () => {
		const frame = $(small.matches ? 'over-frame' : 'frame');
		// A page inside the frame may have moved on, so the address always counts as new.
		frame.src = address();
		frame.title = `Prototype: ${nameOf(at)}`;
	};
	/** Shows a page; `open` also brings it into view, or opens it over the page on a phone. */
	const show = (id, open) => {
		at = id;
		mark();
		if (!small.matches) {
			fit();
			load();
			if (open && (size === 'desk' || $('try').getBoundingClientRect().bottom < 80))
				$('two').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
		} else if (open) {
			load();
			if (!$('over').open) $('over').showModal();
		}
	};
	const known = (id) => Object.hasOwn(DAYS, id) || Object.hasOwn(FLAT, id);
	const fromHash = () => (known(location.hash.slice(1)) ? location.hash.slice(1) : null);
	const choose = (id) => {
		show(id, true);
		history.replaceState(null, '', `#${id}`);
	};
	const when = (value) => {
		current = value;
		show(at, true);
	};
	const setSize = (value) => {
		size = value;
		$('two').classList.toggle('desk', size === 'desk');
		all('[data-size]').forEach((b) =>
			b.setAttribute('aria-pressed', String(b.dataset.size === size))
		);
	};
	document.addEventListener('click', (e) => {
		const { id, screen } = e.target.closest('[data-id]')?.dataset ?? {};
		if (!id) return;
		if (screen && !small.matches) setSize(screen);
		choose(id);
	});
	all('[data-page]').forEach((box) => (box.onchange = () => choose(box.value)));
	all('[data-when]').forEach((b) => (b.onclick = () => when(b.dataset.when === 'current')));
	$('over-when').onclick = () => when(!current);
	all('[data-size]').forEach((button) => {
		button.onclick = () => {
			setSize(button.dataset.size);
			show(at);
		};
	});
	// You can walk from page to page inside the frame; the menu follows.
	addEventListener('message', ({ source, data }) => {
		if (source !== $('frame').contentWindow && source !== $('over-frame').contentWindow) return;
		const page = data?.page;
		if (page?.startsWith?.('home')) {
			if (!DAYS[at]) at = 'hard';
		} else if (typeof page === 'string' && Object.hasOwn(FLAT, page)) {
			if (!(page === 'welcome' && at === 'start')) at = page;
		} else return;
		mark();
	});
	$('over-close').onclick = () => $('over').close();
	$('over').addEventListener('close', () => $('over-frame').removeAttribute('src'));
	addEventListener('hashchange', () => fromHash() && show(fromHash(), true));
	small.addEventListener('change', () => show(at));
	const sizer = new ResizeObserver(() => !small.matches && fit());
	sizer.observe($('fit'));
	addEventListener('resize', () => !small.matches && fit());
	show(fromHash() ?? 'hard', Boolean(fromHash()));
}
