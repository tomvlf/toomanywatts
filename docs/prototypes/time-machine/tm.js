// SPDX-License-Identifier: Apache-2.0
// Shared by the four Time machine prototypes: the app's frame, the two days that are compared, and
// the parts that stay the same (sport, the other day, the rows). The sample athlete comes from
// core.js, the climbs and races from places.js. Options: ?sport=run, ?state=new, ?dark.
globalThis.W = (() => {
	const { $, T, at, days, held, best, hold, runTime, clock, round, clamp, n1 } = A;
	const root = document.documentElement;
	if (new URLSearchParams(location.search).has('dark')) root.classList.add('dark');

	/* ---- the app around the page, with the app's own line icons ---- */
	const NAV = {
		Home: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
		Coach: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z',
		Calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
		Train: 'M13 2L4 14h7l-1 8 9-12h-7z',
		Library: 'M4 5h4v15H4zM10 5h4v15h-4zM16.5 5.5l3.8-1 3.2 14-3.8 1z',
		Activities: 'M3 12h4l3-7 4 14 3-7h4',
		Climbs: 'M2 20l7-12 4 6 3-4 6 10z',
		Heatmap: 'M3 7h18M3 12h18M3 17h18M7 3v18M12 3v18M17 3v18',
		Athlete: 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM4 21a8 8 0 0 1 16 0',
		'Time machine': 'M4.4 13.5a8 8 0 1 0 1.2-6L4 9.5M4 4.5v5h5M12.5 8v5l3.2 2',
		Settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4'
	};
	const icon = (name, size = 22) => A.line(`<path d="${NAV[name]}"/>`, size, 1.8);
	const item = (name, on, more = '') =>
		`<span class="${on ? 'on' : ''} ${more}">${icon(name)}${more === 'train' ? '' : name}</span>`;
	document.body.insertAdjacentHTML(
		'afterbegin',
		`<div class="switch" aria-hidden="true"><div><span>Athlete</span><span class="on">Time machine</span></div><span>${icon('Settings')}</span></div>`
	);
	document.body.insertAdjacentHTML(
		'beforeend',
		`<div class="tabbar" aria-hidden="true">${['Home', 'Coach', 'Train', 'Activities', 'Athlete'].map((name) => item(name, name === 'Athlete', name === 'Train' ? 'train' : '')).join('')}</div>
		<div class="sidebar" aria-hidden="true">${Object.keys(NAV)
			.map((name) =>
				item(
					name,
					name === 'Time machine',
					['Coach', 'Train', 'Activities', 'Athlete', 'Settings'].includes(name) ? 'gap' : ''
				)
			)
			.join('')}</div>`
	);

	/* ---- the two of you ---- */
	const ride = () => A.sport() === 'ride';
	const known = (i) => A.has && A.entries().some((e) => e.i <= i);
	const top = days.reduce((a, d) => (d.fitness > a.fitness ? d : a)).i;
	const state = { k: 0, tab: 'numbers', place: { ride: 0, run: 0 }, spot: 0.2 };
	const listeners = [];
	const tell = (what) => listeners.forEach((fn) => fn(what));
	/** Dates as the app writes them: 4 Feb 2027. */
	const shortDate = (i, year) => {
		const [d, m, y] = A.date(i, true).split(' ');
		return `${d} ${m === 'September' ? 'Sept' : m.slice(0, 3)}${year ? ` ${y}` : ''}`;
	};
	const then = () => (state.k === 0 ? 'A year ago' : shortDate(state.k));
	const than = () => (state.k === 0 ? 'a year ago' : shortDate(state.k));

	/* ---- numbers ---- */
	const hours = (i) => {
		const last = Math.max(i, 27);
		return days.filter((d) => d.i > last - 28 && d.i <= last).reduce((s, d) => s + d.min, 0) / 240;
	};
	const own = (i, fn) => (known(i) ? fn(held(i)) : null);
	const LINES = {
		ride: [
			['Fitness', (i) => at(i).fitness, round],
			['Hours a week', hours, (v) => v.toFixed(1)],
			['FTP', (i) => own(i, (e) => e.main), String],
			['W per kg', (i) => own(i, (e) => e.main / e.kg), (v) => v.toFixed(2)],
			['Sprint', (i) => best(5, i), String],
			['1 min', (i) => best(60, i), String],
			['5 min', (i) => best(300, i), String]
		],
		run: [
			['Fitness', (i) => at(i).fitness, round],
			['Hours a week', hours, (v) => v.toFixed(1)],
			['Pace', (i) => own(i, (e) => e.main), clock, true],
			['5 km', (i) => own(i, () => runTime(5000, i)), clock, true],
			['10 km', (i) => own(i, () => runTime(10000, i)), clock, true]
		]
	};
	const numbers = () =>
		LINES[A.sport()].map(([name, read, show, less]) => {
			const [a, b] = [read(T), read(state.k)];
			const [x, y] = [a, b].map((v) => (v === null ? '--' : show(v)));
			const none = a === null || b === null;
			return {
				name,
				now: x,
				then: y,
				win: none || x === y ? 0 : (less ? a < b : a > b) ? 1 : -1,
				by: none ? 0 : clamp(((less ? b / a : a / b) - 1) * 100, -25, 25)
			};
		});

	/* ---- climbs and races ---- */
	const PLACES = {
		ride: [
			['Mont Ventoux', 21000, 1569],
			["Alpe d'Huez", 14400, 1103],
			['Col du Galibier', 17000, 1168],
			['Mur de Huy', 1391, 128],
			['40 km flat', 40000, 0]
		],
		run: [
			['5 km', 5000, 0],
			['10 km', 10000, 0],
			['Half marathon', 21097, 0],
			['Marathon', 42195, 0]
		]
	};
	const places = () => PLACES[A.sport()];
	const place = () => places()[state.place[A.sport()]];
	/** Seconds on a day: the power held that long, against slope, tyres and air. */
	const takes = ([, metres, up], i) => {
		if (!known(i)) return null;
		if (!ride()) return runTime(metres, i);
		const mass = held(i).kg + 9;
		const slope = up / metres;
		const drag = up ? 0.36 : 0.3;
		let s = 3000;
		for (let n = 0; n < 30; n++) {
			const watts = hold(s, i) * 0.942;
			let [a, b] = [0.5, 25];
			for (let j = 0; j < 40; j++) {
				const v = (a + b) / 2;
				if (v * (mass * 9.81 * (slope + 0.005) + 0.6 * drag * v * v) > watts) b = v;
				else a = v;
			}
			s = (s + metres / a) / 2;
		}
		return s;
	};
	const placeText = ([, metres, up]) =>
		up ? `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km, ${up} m up, estimate` : 'Estimate';

	/* ---- how long ---- */
	/** Best output for `s` seconds: watts, or metres per second. */
	const output = (s, i) => {
		if (ride()) return hold(s, i);
		let [a, b] = [181, 90000];
		for (let n = 0; n < 40; n++) {
			const m = (a + b) / 2;
			if (runTime(m, i) > s) b = m;
			else a = m;
		}
		return a / s;
	};
	const ends = () => (ride() ? [5, 4 * 3600] : [120, 4 * 3600]);
	/** Seconds an output is held; null beyond the longest. */
	const holds = (v, i) => {
		if (!known(i)) return null;
		let [a, b] = ends();
		if (v >= output(a, i)) return a;
		if (v <= output(b, i)) return b;
		for (let n = 0; n < 40; n++) {
			const m = Math.sqrt(a * b);
			if (output(m, i) > v) a = m;
			else b = m;
		}
		return a;
	};
	const long = (s) => {
		if (s === null) return '--';
		const [a, b] = ends();
		if (s >= b) return '4 h +';
		if (s <= a) return a < 60 ? `< ${a} s` : `< ${a / 60} min`;
		if (s < 60) return `${Math.round(s)} s`;
		if (s < 600) return `${Math.round(s / 30) / 2} min`;
		if (s < 5400) return `${Math.round(s / 60)} min`;
		const tens = Math.round(s / 600);
		return tens % 6 ? `${Math.floor(tens / 6)} h ${(tens % 6) * 10}` : `${tens / 6} h`;
	};
	const WORDS = ['Easy', 'Easy', 'Medium', 'Hard', 'Hard', 'All out', 'All out'];
	const effort = () => {
		const [a, b] = ends();
		const [low, high] = [output(b, T) * 1.01, output(a, T) * 0.99].map(Math.log);
		const v = Math.exp(low + (high - low) * state.spot);
		const edges = A.zones().slice(1);
		const zone = edges.filter((z) => (ride() ? v >= z.low : 1000 / v <= z.low)).length;
		return {
			v,
			show: ride() ? `${Math.round(v)} W` : `${clock(1000 / v)} /km`,
			word: WORDS[zone],
			now: holds(v, T),
			then: holds(v, state.k)
		};
	};

	/* ---- the answer in words ---- */
	const answer = (tab = state.tab) => {
		if (tab === 'numbers') {
			const list = numbers();
			const [won, lost] = [1, -1].map((w) => list.filter((l) => l.win === w).length);
			return {
				line: `Today or ${than()}`,
				big: won === lost ? 'As strong' : won > lost ? 'Stronger now' : 'Stronger then',
				more: `${Math.max(won, lost)} of ${list.length} numbers better`
			};
		}
		if (tab === 'places') {
			const [a, b] = [takes(place(), T), takes(place(), state.k)];
			const gap = a === null || b === null ? 0 : Math.round(b) - Math.round(a);
			return {
				line: place()[0],
				big:
					a === null || b === null
						? '--'
						: !gap
							? 'As fast'
							: `${clock(Math.abs(gap))} ${gap > 0 ? 'faster' : 'slower'}`,
				more: placeText(place())
			};
		}
		const e = effort();
		const [a, b] = ends();
		const cut = [e.now, e.then].some((s) => s === null || s <= a || s >= b);
		const same = long(e.now) === long(e.then);
		return {
			line: `${e.show}, ${e.word.toLowerCase()}`,
			big:
				e.then === null
					? '--'
					: same
						? 'As long'
						: cut
							? `Longer ${e.now > e.then ? 'now' : 'then'}`
							: `${long(Math.abs(e.now - e.then))} ${e.now > e.then ? 'longer' : 'shorter'}`,
			more: `Than ${than()}, estimate`
		};
	};

	/* ---- drawings ---- */
	/** Today is a white badge, the other day an ink one; on every picture and in every scheme. */
	const rider = (who, x, y, r) => {
		const [fill, ink] = who === 'now' ? ['#ffffff', '#17212b'] : ['#17212b', '#ffffff'];
		return `<g class="r-${who}" transform="translate(${n1(x)} ${n1(y)})"><circle r="${n1(r + 2.5)}" fill="${ink}"/><circle r="${n1(r)}" fill="${fill}"/><g transform="translate(${n1(-r * 0.7)} ${n1(-r * 0.7)}) scale(${(r * 1.4) / 24})" style="color:${ink}">${A.icon[A.sport()](24)}</g></g>`;
	};
	const badge = (who) =>
		`<span class="badge ${who}" aria-hidden="true">${A.icon[A.sport()](24)}</span>`;
	const pine = (x, y, h, fill) =>
		`<path fill="${fill}" d="M${n1(x)} ${n1(y - h)}l${n1(h * 0.2)} ${n1(h * 0.4)}h${n1(-h * 0.09)}l${n1(h * 0.17)} ${n1(h * 0.32)}h${n1(-h * 0.1)}l${n1(h * 0.13)} ${n1(h * 0.3)}h${n1(-h * 0.62)}l${n1(h * 0.13)} ${n1(-h * 0.3)}h${n1(-h * 0.1)}l${n1(h * 0.17)} ${n1(-h * 0.32)}h${n1(-h * 0.09)}z"/>`;
	let ids = 0;
	/** A place's poster; its sky gradient gets a name of its own. */
	const poster = (name, w, h) => {
		const scene = Places.poster(name, w, h);
		const id = `sky${ids++}`;
		return {
			...scene,
			art: scene.art.replaceAll('id="sky"', `id="${id}"`).replaceAll('url(#sky)', `url(#${id})`)
		};
	};
	const thumb = (name) => {
		const scene = poster(name, 260, 200);
		return `<svg viewBox="0 0 260 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${scene.art}${road(scene, 600)}${scene.flag}${scene.fore}</svg>`;
	};
	/** The road up to a point, wider towards you. */
	const road = ({ points, wide, edge, road: fill, u }, to) => {
		const strip = (extra) => {
			const [one, two] = [[], []];
			for (let i = 0; i <= to; i++) {
				const [p, q] = [points[Math.max(0, i - 1)], points[Math.min(600, i + 1)]];
				const far = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
				const half = wide(points[i][1]) / 2 + extra;
				const [dx, dy] = [((q[1] - p[1]) / far) * half, ((p[0] - q[0]) / far) * half];
				one.push(`${n1(points[i][0] + dx)} ${n1(points[i][1] + dy)}`);
				two.push(`${n1(points[i][0] - dx)} ${n1(points[i][1] - dy)}`);
			}
			return `M${one.join('L')}L${two.reverse().join('L')}z`;
		};
		return `<path fill="${edge}" d="${strip(1.6 * u)}"/><path fill="${fill}" d="${strip(0)}"/>`;
	};
	/** Both of you on a place's road, the faster one at the flag. `a` and `b` are seconds. */
	let frame;
	const race = (svg, name, a, b, run, low = 0) => {
		const [w, h] = [svg.clientWidth, svg.clientHeight];
		svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
		const scene = poster(name, w, h - low);
		const r = clamp(17 * scene.u, 14, 24);
		svg.innerHTML = `<path d="M0 0H${w}V${low + 2}H0z" fill="${scene.sky[0]}"/><g transform="translate(0 ${low})">${scene.art}${road(scene, 600)}${scene.flag}${scene.fore}<g></g></g>`;
		const layer = svg.lastElementChild.lastElementChild;
		const first = Math.min(...[a, b].filter((s) => s !== null));
		const put = (t) => {
			const spot = (s) => scene.points[Math.round(clamp((first / s) * t, 0, 1) * 600)];
			layer.innerHTML =
				(b === null ? '' : rider('then', ...spot(b), r * 0.9)) +
				(a === null ? '' : rider('now', ...spot(a), r));
		};
		cancelAnimationFrame(frame);
		put(A.still || !run ? 1 : 0);
		if (A.still || !run) return scene;
		const start = performance.now();
		const step = (now) => {
			const t = clamp((now - start) / 1400, 0, 1);
			if (!layer.isConnected) return;
			put(t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
			if (t < 1) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
		return scene;
	};

	/* ---- what you can hold, in the Gran fondo poster's colors ---- */
	const C = {
		sky: '#ffd08a',
		sun: '#fff1d0',
		far: '#f7b472',
		near: '#f0955c',
		dune: '#f4a56c',
		shade: '#4c2238',
		fold: '#5d2c43',
		wine: '#8a3b41',
		road: '#ffe9c9',
		edge: '#c65f45'
	};
	const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
	const dune = (w, h, y, lift, off, color) =>
		fill(
			`M0 ${h}${Array.from({ length: 41 }, (_, i) => `L${n1((w * i) / 40)} ${n1(y - lift * (0.5 + 0.5 * Math.sin(i / 6.5 + off)))}`).join('')}V${h}z`,
			color
		);
	/* What you can hold is a hill: height is effort, length is time. The line is level. */
	const hills = (svg, over, low) => {
		const [w, h] = [svg.clientWidth, svg.clientHeight];
		const u = w > 700 ? 1.7 : 1;
		svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
		const foot = h - 34 * u;
		const from = low + 30 * u;
		const [a, b] = ends();
		const [bottom, top] = [Math.log(output(b, T) * 0.8), Math.log(output(a, T) * 1.02)];
		const x = (s) => (w * Math.log(s / a)) / Math.log(b / a);
		const y = (v) => foot - ((Math.log(v) - bottom) / (top - bottom)) * (foot - from);
		const hill = (i, color) =>
			known(i)
				? fill(
						`M0 ${n1(foot)}L${Array.from({ length: 81 }, (_, n) => {
							const s = a * (b / a) ** (n / 80);
							return `${n1(x(s))} ${n1(y(output(s, i)))}`;
						}).join('L')}V${n1(foot)}z`,
						color
					)
				: '';
		const e = effort();
		const level = y(e.v);
		const r = 15 * Math.min(u, 1.4);
		const put = (s) => clamp(x(s), r + 4, w - r - 4);
		const pair = [hill(T, C.near), hill(state.k, C.wine)];
		if (known(state.k) && output(1200, state.k) > output(1200, T)) pair.reverse();
		const marks = ride()
			? [
					[60, '1 min'],
					[300, '5 min'],
					[1200, '20 min'],
					[3600, '1 h']
				]
			: [
					[300, '5 min'],
					[1200, '20 min'],
					[3600, '1 h']
				];
		svg.innerHTML = `${fill(`M0 0H${w}V${h}H0z`, C.sky)}<circle cx="${n1(w * 0.78)}" cy="${n1(low + 26 * u)}" r="${n1(36 * u)}" fill="${C.sun}"/>${dune(w, h, foot - (foot - from) * 0.3, 60 * u, 3.2, C.far)}${pair.join('')}${fill(`M0 ${n1(foot)}H${w}V${h}H0z`, C.shade)}<path d="M0 ${n1(level)}H${n1(Math.max(put(e.now), e.then === null ? 0 : put(e.then)))}" stroke="${C.road}" stroke-width="${3 * Math.min(u, 1.3)}" stroke-dasharray="1 ${8 * Math.min(u, 1.3)}" stroke-linecap="round"/>${marks.map(([s, name]) => `<text x="${n1(x(s))}" y="${n1(foot + 22 * u)}" fill="${C.road}" text-anchor="middle" font-size="${n1(14 * Math.min(u, 1.25))}" font-weight="600">${name}</text>`).join('')}${e.then === null ? '' : rider('then', put(e.then), level, r * 0.9)}${rider('now', put(e.now), level, r)}`;
		over.style.setProperty('--from', `${n1(low)}px`);
		if (!$('.grip', over)) {
			over.innerHTML =
				'<div class="grip"></div><span class="pin then" aria-hidden="true"></span><span class="pin" aria-hidden="true"></span>';
			A.slide($('.grip', over), {
				vertical: true,
				count: 201,
				get: () => Math.round(state.spot * 200),
				set: (v) => ((state.spot = v / 200), tell('effort')),
				label: 'Effort',
				text: () => {
					const f = effort();
					return `${f.show}, ${f.word}. Today ${long(f.now)}, ${then()} ${long(f.then)}`;
				}
			});
		}
		const pins = [[...over.querySelectorAll('.pin')], [e.then, e.now], [r + 8, -r - 38]];
		pins[0].forEach((pin, i) => {
			const s = pins[1][i];
			pin.hidden = s === null;
			pin.textContent = long(s);
			pin.style.left = `${n1(clamp(put(s ?? a) - pin.offsetWidth / 2, 8, w - pin.offsetWidth - 8))}px`;
			pin.style.top = `${n1(clamp(level + pins[2][i], low, foot - 32))}px`;
		});
	};
	/** The same two hills as a small tile. */
	const hillThumb = () =>
		`<svg viewBox="0 0 260 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${fill('M0 0H260V200H0z', C.sky)}<circle cx="190" cy="50" r="24" fill="${C.sun}"/>${fill('M0 40C70 50 90 120 260 140V200H0z', C.near)}${fill('M0 60C60 70 80 140 260 165V200H0z', C.wine)}${fill('M0 178H260V200H0z', C.shade)}</svg>`;

	/* ---- controls ---- */
	const setDay = (k, what = 'drag') => {
		state.k = clamp(k, 0, T - 1);
		if (!known(state.k)) state.k = A.entries()[0]?.i ?? 0;
		tell(what);
	};
	const QUICK = [
		[0, 'Year ago'],
		[top, 'Best'],
		[T - 30, 'Month ago']
	];
	const quick = (host) => {
		host.className = 'quick';
		const draw = () =>
			(host.innerHTML = QUICK.map(
				([i, name]) =>
					`<button type="button" data-k="${i}" aria-pressed="${i === state.k}"${known(i) ? '' : ' disabled'}>${name}</button>`
			).join(''));
		host.onclick = ({ target }) => {
			if (!target.dataset.k) return;
			setDay(+target.dataset.k, 'jump');
			$(`[data-k="${target.dataset.k}"]`, host).focus();
		};
		draw();
		listeners.push(draw);
	};
	/** The twelve months under a year, first letters; the chosen day's month is marked. */
	const months = () => {
		const now = Math.min(11, Math.floor((state.k / T) * 12));
		return `<p aria-hidden="true">${Array.from({ length: 12 }, (_, m) => {
			const name = A.MONTHS[A.dateOf(((m + 0.5) / 12) * T).getUTCMonth()];
			return `<span${m === now ? ' class="on"' : ''}>${innerWidth > 999 ? name.slice(0, 3) : name[0]}</span>`;
		}).join('')}</p>`;
	};
	const dayText = () => shortDate(state.k, true);
	const year = (host) => {
		host.className = 'year';
		const draw = () => {
			const [w, h] = [
				host.clientWidth,
				innerWidth > 999
					? +getComputedStyle(host).getPropertyValue('--tall') || 90
					: innerHeight < 700
						? 36
						: 54
			];
			const high = days[top].fitness * 1.12;
			const y = (i) => h - (at(i).fitness / high) * h;
			const x = clamp((state.k / T) * w, 13, w - 13);
			host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path fill="var(--hill)" d="${A.path(
				days.map((d) => d.fitness),
				w,
				h,
				0,
				high
			)}L${w} ${h}L0 ${h}z"/>${rider('now', w - 12, y(T), 9)}${rider('then', x, y(state.k), 13)}</svg>${months()}`;
		};
		draw();
		A.slide(host, {
			count: T,
			get: () => state.k,
			set: (v) => setDay(v),
			label: 'Compare with',
			text: dayText
		});
		listeners.push(draw);
	};
	/* ---- the bottle from Athlete: taller is fitter, fuller is fresher (needs bottle.js) ---- */
	const INK = {
		glass: '#ffffff',
		drink: '#1477d4',
		foam: '#5db1ff',
		shade: '#14323f',
		stripe: '#ffffff',
		tick: '#14323f',
		cap: '#14323f',
		'cap-soft': '#285566'
	};
	const bottle = (fill, wave) => {
		const id = `b${ids++}`;
		return `<clipPath id="${id}"><path d="${Bottle.BOTTLE_BODY}"/></clipPath>${Bottle.bottleParts(
			fill,
			wave
		)
			.map(
				(p) =>
					`<path d="${p.d}" ${p.stroke ? `fill="none" stroke="${INK[p.role]}" stroke-width="${p.stroke}" stroke-linecap="round"` : `fill="${INK[p.role]}"`} opacity="${p.opacity ?? 1}" ${p.clipped ? `clip-path="url(#${id})"` : ''}/>`
			)
			.join('')}`;
	};
	const most = days[top].fitness;
	const tall = (d) => d.fitness / most;
	const full = (d) => clamp(0.5 + ((d.form / d.fitness) * 100) / 95, 0.05, 0.96);
	/** A bottle standing with its foot at x, y; `size` is the height of the fittest day's bottle. */
	const stand = (d, x, y, size, wave = true) => {
		const s = (size / 232) * tall(d);
		return `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(50 * s)}" ry="${n1(4 * s)}" fill="#17212b" opacity=".25"/><g transform="translate(${n1(x - 60 * s)} ${n1(y - 232 * s)}) scale(${s})">${bottle(full(d), wave)}</g>`;
	};
	/** The year as a shelf: a year ago, every month end and today, each at its own day. */
	const shelf = (host) => {
		host.className = 'shelf';
		const ends = days.filter(
			(d) => d.i === 0 || d.i === T || (d.i > 14 && A.dateOf(d.i + 1).getUTCDate() === 1)
		);
		const draw = () => {
			const w = host.clientWidth;
			const high = innerWidth > 999 ? 118 : innerHeight < 700 ? 56 : 68;
			const x = (i) => (i / T) * w;
			const near = ends.reduce((a, d) =>
				Math.abs(d.i - state.k) < Math.abs(a.i - state.k) ? d : a
			);
			const size = Math.min(high - 8, (x(26) / 78) * 232);
			host.innerHTML = `<svg viewBox="0 0 ${w} ${high}" style="height:${high}px" aria-hidden="true">${ends
				.map((d) => stand(d, x(d.i), high - 7, size, false))
				.join(
					''
				)}<circle cx="${n1(x(state.k))}" cy="${high - 5}" r="6" fill="#17212b" stroke="#fff" stroke-width="2.5"/></svg><p aria-hidden="true">${ends
				.map((d) => {
					const name = A.MONTHS[A.dateOf(d.i).getUTCMonth()];
					return `<span${d === near ? ' class="on"' : ''} style="left:${n1(x(d.i))}px">${name[0]}</span>`;
				})
				.join('')}</p>`;
		};
		draw();
		A.slide(host, {
			count: T + 1,
			get: () => state.k,
			set: (v) => setDay(v),
			label: 'Compare with',
			text: dayText
		});
		host.setAttribute('aria-valuemax', T - 1);
		listeners.push(draw);
	};

	const TABS = () => [
		['numbers', 'Numbers'],
		['places', ride() ? 'Climbs' : 'Races'],
		['long', 'How long']
	];
	/** One word pill, the same as Power and Heart rate on Athlete. */
	const tabs = (host) => {
		host.className = 'seg';
		host.setAttribute('role', 'tablist');
		host.setAttribute('aria-label', 'Compare');
		const draw = () =>
			(host.innerHTML = TABS()
				.map(
					([id, name]) =>
						`<button type="button" role="tab" data-tab="${id}" aria-selected="${id === state.tab}" tabindex="${id === state.tab ? 0 : -1}">${name}</button>`
				)
				.join(''));
		const choose = (id) => {
			state.tab = id;
			tell('tab');
			$(`[data-tab="${id}"]`, host).focus();
		};
		host.onclick = ({ target }) => target.dataset.tab && choose(target.dataset.tab);
		host.onkeydown = (event) => {
			const by = { ArrowLeft: 2, ArrowRight: 1 }[event.key];
			if (!by) return;
			event.preventDefault();
			const ids = TABS().map(([id]) => id);
			choose(ids[(ids.indexOf(state.tab) + by) % 3]);
		};
		draw();
		listeners.push(draw);
	};
	/** Rows of [name, today, other, who won]. */
	const table = (rows) =>
		`<table><thead><tr><th><span class="sr">What</span></th><th>${then()}</th><th>Today</th></tr></thead><tbody>${rows
			.map(
				([name, now, other, win]) =>
					`<tr><th scope="row">${name}</th><td${win < 0 ? ' class="won"' : ''}>${other}</td><td${win > 0 ? ' class="won"' : ''}>${now}</td></tr>`
			)
			.join('')}</tbody></table>`;
	const numberTable = () => table(numbers().map((l) => [l.name, l.now, l.then, l.win]));
	const pair = (now, other, less) => (now === other ? 0 : now < other === Boolean(less) ? 1 : -1);
	const placeRows = () =>
		places().map((p) => {
			const [a, b] = [takes(p, T), takes(p, state.k)];
			return [p[0], a === null ? '--' : clock(a), b === null ? '--' : clock(b), pair(a, b, true)];
		});
	/** The effort as a real range input, with its words above it. */
	const range = (host) => {
		host.className = 'effort';
		host.innerHTML = `<b></b><span></span><input type="range" min="0" max="200" value="${state.spot * 200}" aria-label="Effort">`;
		const input = $('input', host);
		const draw = () => {
			const e = effort();
			$('b', host).textContent = e.show;
			$('span', host).textContent = e.word;
			input.value = state.spot * 200;
			input.setAttribute(
				'aria-valuetext',
				`${e.show}, ${e.word}. Today ${long(e.now)}, ${then()} ${long(e.then)}`
			);
		};
		input.oninput = () => ((state.spot = input.value / 200), tell('effort'));
		draw();
		return draw;
	};

	/** Starts a page: `draw(what)` runs on every change; a new athlete gets the empty state. */
	const start = (draw) => {
		const art = $('.art');
		$('.art').insertAdjacentHTML('beforeend', A.sportSwitch());
		if (!A.has) {
			$('.panel').innerHTML = '';
			$('.says').innerHTML =
				'<p class="line"></p><h1>Ride for a month, then meet yourself here</h1>';
			return;
		}
		listeners.push(draw);
		A.change(() => {
			if (!known(state.k)) state.k = A.entries()[0].i;
			tell('sport');
		});
		if (!known(state.k)) state.k = A.entries()[0].i;
		tell('start');
		let size = `${art.clientWidth} ${art.clientHeight}`;
		const watch = new ResizeObserver(() => {
			const now = `${art.clientWidth} ${art.clientHeight}`;
			if (now === size) return;
			size = now;
			tell('size');
		});
		watch.observe(art);
		document.fonts?.ready.then(() => tell('size'));
	};
	const say = (host, { line, big, more }) =>
		(host.innerHTML = `<p class="line">${line}</p><h1>${big}</h1><p class="more">${more}</p>`);

	return {
		bottle,
		tall,
		full,
		stand,
		shelf,
		C,
		fill,
		dune,
		hills,
		hillThumb,
		state,
		ride,
		known,
		then,
		than,
		top,
		numbers,
		places,
		place,
		takes,
		effort,
		holds,
		output,
		ends,
		long,
		answer,
		rider,
		badge,
		pine,
		poster,
		thumb,
		race,
		road,
		quick,
		year,
		months,
		dayText,
		setDay,
		tabs,
		table,
		numberTable,
		placeRows,
		pair,
		range,
		start,
		say,
		tell,
		placeText
	};
})();
