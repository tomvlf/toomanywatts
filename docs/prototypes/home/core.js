// SPDX-License-Identifier: Apache-2.0
// Shared by the ten home page prototypes: one sample athlete in week 7 of a gran fondo plan, the
// workout of today that can be changed, and the second level (change, day, last ride, form).
// Options in the address: ?state=ready|done|rest|new, and for the chosen page, Tiles, also
// warn (a check asks for care), missed (days without a recording), held (the coach holds today back), goal (the day itself) and
// bare (rides but no plan).
globalThis.H = (() => {
	const wanted = new URLSearchParams(location.search).get('state');
	const state = ['ready', 'done', 'rest', 'new', 'missed', 'held', 'goal', 'bare', 'warn'].includes(
		wanted
	)
		? wanted
		: 'ready';
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const $ = (selector, root = document) => root.querySelector(selector);
	const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const n1 = (v) => Math.round(v * 10) / 10;
	const hm = (min) =>
		min < 60
			? `${min} min`
			: `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`;
	const minus = (v) => String(v).replace('-', '−');

	/* ---- workouts: any length and effort, built from the same steps as the library ---- */
	const FTP = 255;
	const build = (sport, effort, min) => {
		const run = sport === 'run';
		const share = { easy: 0.65, medium: 0.82, hard: 0.9 }[effort];
		const pace = { easy: '5:50', medium: '5:05', hard: '4:45' }[effort];
		const target = run ? `${pace} /km` : `${Math.round((FTP * share) / 5) * 5} W`;
		const kind = { easy: 'Steady', medium: 'Tempo', hard: run ? 'Threshold' : 'Sweet spot' }[
			effort
		];
		const long = effort === 'easy' && min >= 120;
		const title = `${long ? 'Long' : { easy: 'Easy', medium: 'Medium', hard: 'Hard' }[effort]} ${run ? 'run' : 'ride'}`;
		let steps;
		let sets = '';
		if (effort === 'easy') {
			const edge = min < 45 ? 5 : 10;
			steps = [
				[edge, 0.52],
				[min - edge * 2, share],
				[edge, 0.48]
			];
		} else {
			const n = min < 40 ? 2 : min < 100 ? 3 : min < 130 ? 4 : 5;
			const long = Math.round((min * (effort === 'hard' ? 0.48 : 0.56)) / n);
			const rest = min < 50 ? 3 : 5;
			const warm = Math.round(min * 0.16);
			sets = `${n} × ${long} min`;
			steps = [[warm, 0.55]];
			for (let i = 0; i < n; i++) steps.push([long, share], ...(i < n - 1 ? [[rest, 0.5]] : []));
			steps.push([min - steps.reduce((s, [m]) => s + m, 0), 0.48]);
		}
		const load = Math.round(steps.reduce((s, [m, p]) => s + (m / 60) * p * p * 105, 0));
		return {
			sport,
			effort,
			min,
			title,
			kind,
			sets,
			target,
			steps,
			load,
			detail: sets ? `${kind}, ${sets}` : `${kind}, ${target}`
		};
	};
	const zone = (p) => `var(--z${p < 0.56 ? 1 : p < 0.76 ? 2 : p < 0.88 ? 3 : p < 1 ? 4 : 5})`;
	const bars = (s, h = 56, gap = 2, paint = zone) => {
		let x = 0;
		return `<svg class="bars" viewBox="0 0 300 ${h}" height="${h}" preserveAspectRatio="none" aria-hidden="true">${s.steps
			.map(([m, p]) => {
				const w = (m / s.min) * 300;
				const tall = ((p - 0.25) / 0.68) * h;
				const bar = `<rect x="${n1(x)}" y="${n1(h - tall)}" width="${n1(Math.max(1, w - gap))}" height="${n1(tall)}" rx="1.5" fill="${paint(p)}"/>`;
				x += w;
				return bar;
			})
			.join('')}</svg>`;
	};

	/* ---- the plan: this week and the next, Monday first ---- */
	const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
	const T = state === 'rest' ? 4 : state === 'goal' ? 6 : 3;
	const START = Date.UTC(2026, 11, 21);
	const day = (i, s, did) => {
		const d = new Date(START + i * 86_400_000);
		const own = state !== 'new';
		return {
			i,
			name: NAMES[i % 7],
			short: NAMES[i % 7].slice(0, 3),
			date: d.getUTCDate(),
			month: ['January', 'December'][d.getUTCMonth() ? 1 : 0],
			s: own ? s : undefined,
			did: own ? did : undefined
		};
	};
	const hard = build('ride', 'hard', 75);
	const RIDES = {
		tue: {
			title: 'Easy ride',
			min: 62,
			km: 25.4,
			up: 140,
			load: 48,
			word: 'Tuesday',
			line: 'Easy, as planned'
		},
		thu: {
			title: 'Hard ride',
			min: 77,
			km: 36.8,
			up: 310,
			load: 74,
			word: state === 'rest' ? 'Yesterday' : 'Today',
			line: '3 × 12 min, all three held'
		}
	};
	if (state === 'goal')
		RIDES.sat = {
			title: 'Easy ride',
			min: 31,
			km: 13.1,
			up: 60,
			load: 19,
			word: 'Yesterday',
			line: 'Easy, as planned'
		};
	if (state === 'missed')
		RIDES.tue = {
			title: 'Long ride',
			min: 128,
			km: 54.2,
			up: 420,
			load: 88,
			word: 'Sunday',
			line: 'Easy, as planned'
		};
	if (state === 'bare')
		RIDES.tue = {
			title: 'Indoor ride',
			min: 45,
			km: null,
			up: null,
			load: 41,
			word: 'Tuesday',
			line: 'Indoors'
		};
	const over = state === 'done' || state === 'rest' || state === 'goal';
	const days = [
		state === 'missed' ? day(0, build('run', 'easy', 45)) : day(0),
		day(1, build('ride', 'easy', 60), state === 'missed' ? undefined : RIDES.tue),
		day(2),
		day(3, hard, over ? RIDES.thu : undefined),
		day(4),
		day(5, build('ride', 'easy', 150)),
		day(6, build('run', 'easy', 60)),
		day(7),
		day(8, build('ride', 'medium', 75)),
		day(9),
		day(10, build('ride', 'hard', 90)),
		day(11),
		day(12, build('ride', 'easy', 165)),
		day(13, build('run', 'easy', 60))
	];
	// Said by the athlete; Tuesday only has nothing recorded, which proves nothing.
	if (state === 'missed') days[0].missed = true;
	if (state === 'goal')
		days.splice(4, 3, day(4), day(5, build('ride', 'easy', 30), RIDES.sat), day(6));
	if (state === 'bare') for (const d of days) d.s = undefined;
	const known = state !== 'new';
	const last = known ? (RIDES.sat ?? (over ? RIDES.thu : RIDES.tue)) : null;
	const form = !known
		? null
		: {
				ready: {
					fitness: 50,
					fatigue: 58,
					form: -8,
					word: 'Training well',
					line: 'Tired, and getting fitter'
				},
				done: {
					fitness: 51,
					fatigue: 62,
					form: -11,
					word: 'Training well',
					line: 'Tired, and getting fitter'
				},
				warn: {
					fitness: 50,
					fatigue: 64,
					form: -14,
					word: 'Training well',
					line: 'Tired, and getting fitter'
				},
				missed: {
					fitness: 47,
					fatigue: 45,
					form: 2,
					word: 'In balance',
					line: 'Room for more'
				},
				held: {
					fitness: 50,
					fatigue: 66,
					form: -16,
					word: 'Very tired',
					line: 'Rest first'
				},
				goal: {
					fitness: 53,
					fatigue: 45,
					form: 8,
					word: 'Fresh',
					line: 'A good day to go hard'
				},
				bare: {
					fitness: 22,
					fatigue: 20,
					form: 2,
					word: 'In balance',
					line: 'Room for more'
				},
				rest: {
					fitness: 50,
					fatigue: 53,
					form: -3,
					word: 'In balance',
					line: 'Rest makes you fresher'
				}
			}[state];
	const goal =
		known && state !== 'bare'
			? {
					name: 'Gran fondo',
					days: state === 'goal' ? 0 : 76 - T,
					date: 'Sunday 7 March',
					week: 7,
					weeks: 17
				}
			: null;
	const week = () => {
		const list = days.slice(0, 7);
		return {
			done: list.reduce((s, d) => s + (d.did?.min ?? 0), 0),
			plan: list.reduce((s, d) => s + (d.s?.min ?? d.did?.min ?? 0), 0)
		};
	};
	let free = null;
	const today = () => days[T];
	/** train: something to do today; done: it is done; rest: nothing planned; new: no plan, no rides. */
	const phase = () =>
		free ? 'train' : !known ? 'new' : today().did ? 'done' : today().s ? 'train' : 'rest';
	const session = () => free ?? (known ? today().s : null);
	const next = () => (known ? days.find((d) => d.i > T && d.s) : null);
	const when = (d) =>
		d.i === T ? 'Today' : d.i === T + 1 ? 'Tomorrow' : d.i === T - 1 ? 'Yesterday' : d.name;

	const listeners = [];
	const tell = () => listeners.forEach((fn) => fn());
	/** Draws now and after every change. */
	const draw = (fn) => (listeners.push(fn), fn());
	const keep = (text) => {
		const before = [free, today().s];
		return () => toast(text, () => (([free, days[T].s] = before), tell()));
	};
	const use = (s, quiet) => {
		const say = keep(`${s.title}, ${hm(s.min)}`);
		if (known && !today().did) days[T].s = s;
		else free = s;
		tell();
		if (!quiet) say();
	};
	const skip = () => {
		const say = keep('Rest today');
		free = null;
		if (known) days[T].s = undefined;
		tell();
		say();
	};

	/* ---- small drawings ---- */
	const line = (d, size = 24, width = 2) =>
		`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
	const icon = {
		ride: (s = 24) =>
			line(
				'<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5h-6.5M14 6h2.5L15 9"/>',
				s
			),
		run: (s = 24) =>
			line(
				'<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 9.5 12 8l3 2.5 3 .5M12 8l-1.5 5.5 3.5 2.5-1 5M10.5 13.5 9 17l-4 .5"/>',
				s
			),
		play: (s = 18) =>
			`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>`,
		swap: (s = 20) => line('<path d="M4 8h14l-4-4M20 16H6l4 4"/>', s, 2.4),
		moon: (s = 20) =>
			line('<path d="M19.5 14A8 8 0 0 1 10 4.500a8 8 0 1 0 9.500 9.500z"/>', s, 2.2),
		flag: (s = 20) => line('<path d="M6 21V4h12l-3 4 3 4H6"/>', s, 2.2),
		plan: (s = 20) =>
			line('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>', s, 2.2),
		into: (s = 20) => line('<path d="M12 4v11M7 10.500l5 5 5-5M5 20h14"/>', s, 2.4),
		close: (s = 22) => line('<path d="M6 6l12 12M18 6 6 18"/>', s, 2.4),
		next: (s = 20) => line('<path d="m9 5 7 7-7 7"/>', s, 2.5),
		back: (s = 20) => line('<path d="m15 5-7 7 7 7"/>', s, 2.5),
		check: (s = 20) => line('<path d="m5 12.500 4.500 4.500L19 7.500"/>', s, 3)
	};
	const TRACE =
		'M40 150C70 140 62 108 92 104S120 128 146 112 150 66 182 58s44 26 66 14 26-42 54-36 18 40 2 58-42 14-52 34-32 30-60 22-34-20-62-10-40 22-66 16-28-8-24-10z';
	const trace = (color = '#1d5c3a', width = 5) =>
		`<svg viewBox="20 14 316 160" width="100%" height="100%" aria-hidden="true"><path d="${TRACE}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="40" cy="150" r="${width * 1.6}" fill="${color}"/></svg>`;

	/* ---- the second level ---- */
	function toast(text, undo) {
		$('.toast')?.remove();
		const box = document.createElement('p');
		box.className = 'toast';
		box.role = 'status';
		box.textContent = text;
		if (undo) {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = 'Undo';
			button.onclick = () => (undo(), box.remove());
			box.append(button);
		}
		($$('dialog[open]').at(-1) ?? document.body).append(box);
		setTimeout(() => box.remove(), undo ? 5000 : 2200);
	}
	function open(name, html) {
		const box = document.createElement('dialog');
		box.className = name;
		box.setAttribute('aria-labelledby', 'sheet-title');
		box.innerHTML = html;
		document.body.append(box);
		box.addEventListener(
			'click',
			(e) => (e.target === box || e.target.closest('[data-close]')) && box.close()
		);
		box.addEventListener('close', () => box.remove());
		box.showModal();
		$('h2', box).focus({ preventScroll: true });
		return box;
	}
	const sheet = (title, html) =>
		open(
			'sheet',
			`<div class="sheet-top"><h2 id="sheet-title" tabindex="-1">${title}</h2><button type="button" class="round" data-close aria-label="Close">${icon.close()}</button></div><div class="body">${html}</div>`
		);
	const start = () => {
		const s = session();
		$$('dialog[open]').forEach((d) => d.close());
		open(
			'recorder',
			`<h2 id="sheet-title" tabindex="-1">${s ? s.title : 'Free ride'}</h2><b>0:00</b><p>The recorder opens here</p><button type="button" class="go" data-close>Back to home</button>`
		);
	};
	const TIMES = [30, 45, 60, 75, 90, 120, 150, 180];
	const openChange = () => {
		const now = session() ?? build('ride', 'easy', 60);
		const pick = { sport: now.sport, effort: now.effort, min: now.min };
		const box = sheet('Today', '');
		const body = $('.body', box);
		const seg = (key, list) =>
			`<div class="${key === 'min' ? 'chips' : 'seg'}" role="group" aria-label="${{ sport: 'Sport', effort: 'Effort', min: 'Time' }[key]}">${list.map(([v, text]) => `<button type="button" data-${key}="${v}" aria-pressed="${pick[key] === v}">${text}</button>`).join('')}</div>`;
		const show = () => {
			const s = build(pick.sport, pick.effort, pick.min);
			body.innerHTML = `${seg(
				'min',
				TIMES.map((m) => [m, hm(m)])
			)}${seg('effort', [
				['easy', 'Easy'],
				['medium', 'Medium'],
				['hard', 'Hard']
			])}${seg('sport', [
				['ride', 'Ride'],
				['run', 'Run']
			])}${bars(s, 64)}<p class="what"><span>${s.title}</span><span>${hm(s.min)}</span></p><p class="note">${s.detail}</p><button type="button" class="go" data-use>Use this</button>${session() && phase() === 'train' ? '<button type="button" class="go quiet" data-skip>Rest today</button>' : ''}`;
		};
		show();
		body.addEventListener('click', (e) => {
			const b = e.target.closest('button');
			if (!b) return;
			if ('use' in b.dataset) return (box.close(), use(build(pick.sport, pick.effort, pick.min)));
			if ('skip' in b.dataset) return (box.close(), skip());
			const [key] = Object.keys(b.dataset);
			pick[key] = key === 'min' ? Number(b.dataset.min) : b.dataset[key];
			show();
			$(`[data-${key}="${pick[key]}"]`, body).focus();
		});
	};
	const openLast = (r = last) =>
		r &&
		sheet(
			r.title,
			`<div class="trace">${trace()}</div><p class="what"><span>${r.word}</span></p><p class="note">${r.line}</p><dl class="facts"><div><dt>Time</dt><dd>${hm(r.min)}</dd></div><div><dt>Distance</dt><dd>${r.km} km</dd></div><div><dt>Climbed</dt><dd>${r.up} m</dd></div></dl><button type="button" class="go" data-go="Activity">Open activity</button>`
		);
	const openDay = (i) => {
		const d = days[i];
		if (d.did) return openLast(d.did);
		if (i === T && known) return openChange();
		sheet(
			when(d),
			d.s
				? `${bars(d.s, 64)}<p class="what"><span>${d.s.title}</span><span>${hm(d.s.min)}</span></p><p class="note">${d.s.detail}</p><button type="button" class="go" data-go="Workout">Open workout</button>`
				: `<p class="what"><span>Rest</span></p><button type="button" class="go" data-go="Library">Add a workout</button>`
		);
	};
	const openForm = () =>
		form &&
		sheet(
			form.word,
			`<p class="note">${form.line}</p><dl class="facts"><div><dt>Fitness</dt><dd>${form.fitness}</dd></div><div><dt>Fatigue</dt><dd>${form.fatigue}</dd></div><div><dt>Form</dt><dd>${minus(form.form)}</dd></div></dl><button type="button" class="go" data-go="Athlete">Open Athlete</button>`
		);

	document.addEventListener('click', (e) => {
		const b = e.target.closest?.(
			'[data-start], [data-change], [data-day], [data-last], [data-form], [data-go]'
		);
		if (!b) return;
		const d = b.dataset;
		if ('start' in d) start();
		else if ('change' in d) openChange();
		else if ('day' in d) openDay(Number(d.day));
		else if ('last' in d) openLast();
		else if ('form' in d) openForm();
		else toast(`${d.go} opens here`);
	});

	/* ---- the app's navigation ---- */
	const NAV = [
		['Home', '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>', 1],
		['Train', '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', 1],
		['Library', '<path d="M5 4v16M9 4v16M13 5l5 15"/>', 1],
		['Coach', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>', 1],
		['Activities', '<path d="M3 12h4l3-8 4 16 3-8h4"/>', 1],
		[
			'Athlete',
			'<circle cx="12" cy="8" r="4"/><path d="M4.500 20c1-4.500 4-6 7.500-6s6.500 1.500 7.500 6"/>',
			0
		],
		['Climbs', '<path d="m3 19 6-10 4 6 3-4 5 8z"/>', 0],
		['More', '<path d="M5 12v.01M12 12v.01M19 12v.01" stroke-width="3.500"/>', 1]
	];
	document.body.insertAdjacentHTML(
		'beforeend',
		`<div class="app-nav" aria-hidden="true">${NAV.map(([name, d, tab]) => `<span class="${tab ? '' : 'wide'}${name === 'More' ? ' tab-more' : ''}"${name === 'Home' ? ' data-here' : ''}>${line(d, 22)}${name}</span>`).join('')}</div>`
	);

	return {
		state,
		still,
		known,
		$,
		$$,
		clamp,
		n1,
		hm,
		minus,
		build,
		zone,
		bars,
		T,
		days,
		today,
		phase,
		session,
		next,
		when,
		week,
		last,
		form,
		goal,
		draw,
		use,
		skip,
		line,
		icon,
		trace,
		toast,
		sheet,
		start,
		change: openChange
	};
})();
