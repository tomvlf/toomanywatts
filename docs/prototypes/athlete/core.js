// SPDX-License-Identifier: Apache-2.0
// Shared by the ten athlete page prototypes: one sample athlete with a year of training, scored
// with the app's own rules (42 and 7 day load, Coggan and Friel zones, 95% of the best 20 minutes),
// plus the second level: zones, changing a threshold, history, and fitness over time.
// Options in the address: ?state=ready|rested|new, ?sport=ride|run.
globalThis.A = (() => {
	const ask = new URLSearchParams(location.search);
	const pick = (key, options) => (options.includes(ask.get(key)) ? ask.get(key) : options[0]);
	const state = pick('state', ['ready', 'rested', 'new']);
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const $ = (selector, root = document) => root.querySelector(selector);
	const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const mix = (a, b, t) => a + (b - a) * t;
	const n1 = (v) => Math.round(v * 10) / 10;

	/* ---- days ---- */
	const DAY = 86_400_000;
	const TODAY = Date.UTC(2026, 11, 23);
	const YEAR = 365;
	const LEAD = 120;
	/** Day index: 0 is a year ago, YEAR is today. */
	const T = YEAR;
	const dayOf = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - TODAY) / DAY) + T;
	const dateOf = (i) => new Date(TODAY + (i - T) * DAY);
	const MONTHS = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	];
	const date = (i, year = false) => {
		const d = dateOf(i);
		return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ''}`;
	};
	const when = (i) => (i === T ? 'Today' : i === T - 1 ? 'Yesterday' : date(i));

	/* ---- a year of training ---- */
	let seed = 7;
	const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	/** How much the athlete trains through the year: [day, share of a full week]. */
	const SEASON = [
		[-120, 0.7],
		[-40, 0.6],
		[0, 0.55],
		[30, 0.72],
		[75, 0.95],
		[120, 1.12],
		[165, 1.3],
		[185, 1.32],
		[212, 1.15],
		[221, 0.12],
		[240, 0.1],
		[246, 0.6],
		[270, 0.82],
		[300, 0.92],
		[330, 1.05],
		[350, 1.14],
		[T, 1.2]
	];
	const along = (knots, x) => {
		const i = knots.findIndex(([at]) => at >= x);
		if (i <= 0) return knots[i === 0 ? 0 : knots.length - 1][1];
		const [[a, p], [b, q]] = [knots[i - 1], knots[i]];
		return mix(p, q, (x - a) / (b - a));
	};
	const WEEK = [0, 58, 38, 78, 0, 104, 118];
	const loads = [];
	for (let i = -LEAD; i <= T; i++) {
		const weekday = (dateOf(i).getUTCDay() + 6) % 7;
		const week = Math.floor((i + LEAD) / 7);
		const easy = week % 4 === 1 ? 0.62 : 1;
		const rest = state === 'rested' && i > T - 6 ? 0.42 : 1;
		const plan = WEEK[weekday] * along(SEASON, i) * easy * rest;
		const did = plan > 4 && rand() > 0.07 ? plan * (0.78 + rand() * 0.44) : 0;
		const run = weekday === 2 || (weekday === 5 && i > 280 && week % 2 === 0);
		loads.push({
			i,
			load: Math.round(did),
			sport: run ? 'run' : 'ride',
			min: Math.round((did / (run ? 62 : 54)) * 60)
		});
	}
	let ctl = 31;
	let atl = 31;
	/** Fitness, fatigue and form per day, by the app's 42 and 7 day averages. */
	const days = loads
		.map((d) => {
			ctl += (d.load - ctl) / 42;
			atl += (d.load - atl) / 7;
			return { ...d, fitness: ctl, fatigue: atl, form: ctl - atl };
		})
		.filter((d) => d.i >= 0);
	const has = state !== 'new';
	const at = (i) => (has ? days[clamp(Math.round(i), 0, T)] : null);
	/** The bands Intervals.icu and today's page use: form as a share of fitness. */
	const share = (d) => (d ? (d.form / d.fitness) * 100 : null);
	const BANDS = [
		{ below: -30, word: 'Very tired', line: 'Rest first' },
		{ below: -10, word: 'Training well', line: 'Tired, and getting fitter' },
		{ below: 5, word: 'In balance', line: 'Room for more' },
		{ below: 20, word: 'Fresh', line: 'A good day to go hard' },
		{ below: Infinity, word: 'Very fresh', line: 'Time to train again' }
	];
	const status = (d) =>
		d
			? BANDS.find((b) => share(d) < b.below)
			: { word: 'No rides yet', line: 'Ride or import one to start' };
	/** Weeks run Monday to Sunday; the last one is still going. */
	const weeks = [];
	for (let end = T + (6 - ((dateOf(T).getUTCDay() + 6) % 7)); weeks.length < 52; end -= 7) {
		const list = days.filter((d) => d.i > end - 7 && d.i <= end);
		const last = list.at(-1);
		weeks.push({
			from: end - 6,
			to: Math.min(end, T),
			list,
			last,
			load: list.reduce((s, d) => s + d.load, 0),
			min: list.reduce((s, d) => s + d.min, 0)
		});
	}

	/* ---- thresholds: dated entries per sport, the newest one counts ---- */
	const entry = (iso, main, hr, kg, estimate) => ({
		i: dayOf(iso),
		main,
		hr,
		kg,
		estimate: Boolean(estimate)
	});
	const book = {
		ride: [
			entry('2025-12-07', 232, 166, 75.4),
			entry('2026-02-08', 241, 166, 74.8, true),
			entry('2026-04-12', 252, 168, 73.2),
			entry('2026-06-21', 264, 168, 71.8, true),
			entry('2026-09-06', 246, 168, 73.4, true),
			entry('2026-10-18', 255, 168, 72.6)
		],
		run: [
			entry('2026-03-01', 312, 171, 74.2),
			entry('2026-09-20', 304, 172, 73.2),
			entry('2026-11-22', 292, 172, 72.6, true)
		]
	};
	if (state === 'rested') book.ride.push(entry('2026-12-13', 263, 168, 72.4, true));
	if (!has) book.ride = book.run = [];
	const tip =
		state === 'ready' ? { sport: 'ride', value: 263, best: 277, i: dayOf('2026-12-13') } : null;
	let tipOpen = Boolean(tip);

	let sport = pick('sport', ['ride', 'run']);
	const listeners = [];
	const change = (fn) => listeners.push(fn);
	const tell = (what) => listeners.forEach((fn) => fn(what));
	const entries = (id = sport) => [...book[id]].sort((a, b) => a.i - b.i);
	const held = (i = T, id = sport) =>
		entries(id)
			.filter((e) => e.i <= i)
			.at(-1) ??
		(entries(id)[0] || null);
	const suggestion = (id = sport) => (tipOpen && tip.sport === id ? tip : null);

	const setSport = (id) => {
		if (id === sport) return;
		sport = id;
		$$('[data-sport]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.sport === sport));
		tell('sport');
	};

	/* ---- words and numbers ---- */
	const clock = (s) => {
		s = Math.round(s);
		const [h, m, x] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
		const two = (v) => String(v).padStart(2, '0');
		return h ? `${h}:${two(m)}:${two(x)}` : `${m}:${two(x)}`;
	};
	const hm = (min) =>
		min < 60
			? `${Math.round(min)} min`
			: `${Math.floor(min / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`;
	const esc = (text) =>
		String(text).replace(
			/[&<>"]/g,
			(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
		);
	const signed = (v, digits = 0) => {
		const text = Math.abs(v).toFixed(digits);
		return +text === 0 ? '0' : `${v < 0 ? '−' : '+'}${text}`;
	};
	const round = (v) =>
		v === null || v === undefined ? '--' : String(Math.round(v)).replace('-', '−');
	/** The sport's own threshold, in words: FTP in watts, or pace per km. */
	const FIELDS = {
		main: () =>
			sport === 'ride'
				? { name: 'FTP', unit: 'W', show: (v) => String(v) }
				: { name: 'Threshold pace', unit: '/km', show: clock },
		hr: () => ({ name: 'Threshold heart rate', unit: 'bpm', show: (v) => String(v) }),
		kg: () => ({ name: 'Weight', unit: 'kg', show: (v) => v.toFixed(1) })
	};
	const value = (field, i = T) => {
		const e = held(i);
		return e ? FIELDS[field]().show(e[field]) : '--';
	};
	const perKg = (i = T) => {
		const e = held(i, 'ride');
		return e ? (e.main / e.kg).toFixed(1) : '--';
	};

	/* ---- zones, by the app's tables ---- */
	const EASY = ['Very easy', 'Easy', 'Steady', 'Hard', 'Very hard', 'All out', 'Sprint'];
	const EASY_HR = ['Very easy', 'Easy', 'Steady', 'Hard', 'Very hard', 'Nearly all out', 'All out'];
	const POWER = [55, 76, 91, 106, 121, 151];
	const PACE = [1.29, 1.14, 1.06, 1, 0.97, 0.9];
	const HR = { ride: [0.81, 0.9, 0.94, 1, 1.03, 1.06], run: [0.85, 0.9, 0.95, 1, 1.03, 1.06] };
	/** kind: 'main' (power or pace) or 'hr'. Returns seven rows: name, low, high, text. */
	const zones = (kind = 'main', e = held()) => {
		if (!e) return null;
		const [names, bounds, step] =
			kind === 'hr'
				? [EASY_HR, HR[sport].map((s) => Math.round(s * e.hr)), 1]
				: sport === 'ride'
					? [EASY, POWER.map((p) => Math.round((p * e.main) / 100)), 1]
					: [EASY, PACE.map((s) => Math.round(s * e.main)), 0];
		const pace = kind === 'main' && sport === 'run';
		const show = pace ? clock : String;
		return names.map((name, k) => {
			const low = k ? bounds[k - 1] : null;
			const high = k < 6 ? bounds[k] - step : null;
			const text =
				low === null
					? pace
						? `${show(high)} or slower`
						: `up to ${show(high)}`
					: high === null
						? pace
							? `${show(low)} or faster`
							: `${show(low)} and up`
						: pace
							? `${show(high)}–${show(low)}`
							: `${show(low)}–${show(high)}`;
			return { z: k + 1, name, low, high, text, color: `var(--z${k + 1})` };
		});
	};
	const zoneOf = (watts, e = held(T, 'ride')) =>
		POWER.filter((p) => watts >= Math.round((p * e.main) / 100)).length + 1;

	/* ---- what the athlete can hold: best efforts in the 90 days up to a day ---- */
	const SHAPE = [
		[0, 238],
		[47, 243],
		[110, 255],
		[180, 269],
		[205, 268],
		[257, 249],
		[299, 257],
		[355, 264],
		[T, 264]
	];
	const wobble = (key) => {
		const x = Math.sin(key * 12.9898) * 43758.5453;
		return x - Math.floor(x);
	};
	const DURATIONS = [5, 60, 300, 1200, 3600];
	const DURATION = { 5: '5 s', 60: '1 min', 300: '5 min', 1200: '20 min', 3600: '1 h' };
	/** Best watts for `s` seconds on day `i`: a two-part power model over the season's shape. */
	const hold = (s, i = T) => {
		const cp = along(SHAPE, i) - 2.5;
		const work = 19000;
		const top = 905 + (along(SHAPE, i) - 240) * 1.9;
		const w = cp + work / (s + work / (top - cp));
		return w * (Math.max(s, 1200) / 1200) ** -0.06 * (Math.max(s, 3600) / 3600) ** -0.1;
	};
	const best = (s, i = T) =>
		has ? Math.round(s === 1200 && i === T && tip ? tip.best : hold(s, i)) : null;
	/** The day of that effort: a Saturday or Sunday within the 90 days before. */
	const bestDay = (s, i = T) => {
		if (s === 1200 && i > dayOf('2026-12-13')) return dayOf('2026-12-13');
		const day = i - 4 - Math.floor(wobble(s + 1) * 40);
		return day - ((dateOf(day).getUTCDay() + 6) % 7) + 5;
	};
	/** How long a power can be held, in seconds; null beyond the longest and shortest effort. */
	const lasts = (watts, i = T) => {
		if (watts > hold(1, i)) return 0;
		if (watts < hold(4 * 3600, i)) return null;
		let [a, b] = [1, 4 * 3600];
		for (let k = 0; k < 40; k++) {
			const m = Math.sqrt(a * b);
			if (hold(m, i) > watts) a = m;
			else b = m;
		}
		return a;
	};
	/** Heart rate that goes with a power, from threshold heart rate at threshold power. */
	const beats = (watts, e = held(T, 'ride')) =>
		Math.round(clamp(e.hr * (0.5 + (0.5 * watts) / e.main), 80, e.hr * 1.1));
	/** Run times from threshold pace: critical speed up to 10 km, then Riegel's 1.06. */
	const runTime = (metres, i = T) => {
		const e = held(i, 'run');
		if (!e) return null;
		const quick = (m) => (m - 180) / (1000 / e.main);
		return metres <= 10000 ? quick(metres) : quick(10000) * (metres / 10000) ** 1.06;
	};
	/** Overnight readings as Intervals.icu supplies them; a night without the watch is null. */
	const morning = (i) => {
		if (!has || wobble(i * 3.7) < 0.08) return null;
		const d = at(i);
		return {
			rest: Math.round(57 - d.fitness * 0.17 + d.fatigue * 0.035 + wobble(i) * 3),
			hrv: Math.round(46 + d.fitness * 0.42 - d.fatigue * 0.12 + wobble(i + 0.5) * 12),
			sleep: 410 + wobble(i + 0.9) * 80
		};
	};
	const mean = (list) => {
		const real = list.filter((v) => v !== null && v !== undefined);
		return real.length ? real.reduce((s, v) => s + v, 0) / real.length : null;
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
		heart: (s = 22) =>
			line(
				'<path d="M12 20C5 15.5 3.5 12 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.5-8.5 11z"/>',
				s,
				2.2
			),
		bolt: (s = 22) => line('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', s, 2.2),
		bars: (s = 22) => line('<path d="M5 19V9M12 19V5M19 19v-7"/>', s, 3),
		line: (s = 22) => line('<path d="m3.5 17 5.5-6 4 3.5L20.5 6"/>', s, 2.4),
		scale: (s = 22) => line('<path d="M5 5h14l1.5 14h-17zM12 9v4M8.5 9.5a5 5 0 0 1 7 0"/>', s, 2),
		close: (s = 22) => line('<path d="M6 6l12 12M18 6 6 18"/>', s, 2.4),
		next: (s = 20) => line('<path d="m9 5 7 7-7 7"/>', s, 2.5),
		back: (s = 20) => line('<path d="m15 5-7 7 7 7"/>', s, 2.5),
		down: (s = 20) => line('<path d="m5 9 7 7 7-7"/>', s, 2.5),
		up: (s = 20) => line('<path d="M12 20V5M5.5 11.5 12 5l6.5 6.5"/>', s, 2.6),
		plus: (s = 22) => line('<path d="M12 5v14M5 12h14"/>', s, 2.4),
		minus: (s = 22) => line('<path d="M5 12h14"/>', s, 2.4),
		check: (s = 20) => line('<path d="m5 12.5 4.5 4.5L19 7.5"/>', s, 3),
		bin: (s = 20) => line('<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13"/>', s)
	};
	/** A line through values over a box; gaps stay gaps. */
	const path = (values, w, h, lo, hi, pad = 0) => {
		let pen = 'M';
		let d = '';
		values.forEach((v, k) => {
			if (v === null) return (pen = 'M');
			d += `${pen}${n1((k / (values.length - 1)) * w)} ${n1(h - pad - ((v - lo) / (hi - lo)) * (h - 2 * pad))}`;
			pen = 'L';
		});
		return d;
	};

	/* ---- the second level ---- */
	function sheet(title, html, ready) {
		const box = document.createElement('dialog');
		box.className = 'sheet';
		box.setAttribute('aria-labelledby', 'sheet-title');
		box.innerHTML = `<div class="sheet-top"><h2 id="sheet-title" tabindex="-1">${esc(title)}</h2><button type="button" class="round" data-close aria-label="Close">${icon.close()}</button></div><div class="body">${html}</div>`;
		document.body.append(box);
		box.addEventListener('click', (event) => event.target === box && box.close());
		$('[data-close]', box).onclick = () => box.close();
		box.addEventListener('close', () => box.remove());
		box.showModal();
		$('h2', box).focus({ preventScroll: true });
		ready?.($('.body', box), box);
		return box;
	}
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
		setTimeout(() => box.remove(), undo ? 6000 : 2400);
	}
	/** Saves an entry for a day; one per day, as in the app. */
	const save = (fields, i = T, id = sport) => {
		const before = [...book[id]];
		const open = tipOpen;
		const old = held(i, id) ?? { main: null, hr: null, kg: null };
		book[id] = [...book[id].filter((e) => e.i !== i), { ...old, estimate: false, ...fields, i }];
		if (id === tip?.sport && 'main' in fields) tipOpen = false;
		tell('saved');
		toast('Saved', () => {
			book[id] = before;
			tipOpen = open;
			tell('saved');
		});
	};
	const useTip = () => {
		const now = suggestion();
		if (now) save({ main: now.value, estimate: true }, now.i);
	};
	const keep = () => {
		tipOpen = false;
		tell('kept');
		toast(`Keeping ${value('main')} ${FIELDS.main().unit}`, () => {
			tipOpen = true;
			tell('saved');
		});
	};

	const zoneRows = (kind) => {
		const rows = zones(kind);
		if (!rows) return `<p class="note">--</p>`;
		const unit = kind === 'hr' ? 'bpm' : FIELDS.main().unit;
		return `<ul class="zones">${rows.map((z) => `<li><i style="background:${z.color}"></i><span>${z.name}</span><b>${z.text} <small>${unit}</small></b></li>`).join('')}</ul>`;
	};
	const kinds = () => [
		['main', sport === 'ride' ? 'Power' : 'Pace'],
		['hr', 'Heart rate']
	];
	const openZones = (kind = 'main') =>
		sheet('Zones', '', (body) => {
			const draw = () => {
				body.innerHTML = `<div class="seg" role="group" aria-label="Zones by">${kinds()
					.map(
						([id, name]) =>
							`<button type="button" data-kind="${id}" aria-pressed="${id === kind}">${name}</button>`
					)
					.join(
						''
					)}</div>${zoneRows(kind)}<button type="button" class="go quiet" data-field="${kind}">${FIELDS[kind]().name} ${value(kind)}${held() ? ` ${FIELDS[kind]().unit}` : ''}</button>`;
				$$('[data-kind]', body).forEach((b) => {
					b.onclick = () => {
						kind = b.dataset.kind;
						draw();
						$(`[data-kind="${kind}"]`, body).focus();
					};
				});
			};
			draw();
			change((what) => body.isConnected && what === 'saved' && draw());
		});

	/** Change one threshold: the suggestion if there is one, the value, and every earlier value. */
	const openField = (field = 'main') => {
		const f = FIELDS[field]();
		const step = field === 'kg' ? 0.1 : 1;
		return sheet(f.name, '', (body, box) => {
			const draw = () => {
				const e = held();
				const hint = field === 'main' ? suggestion() : null;
				let v = e ? e[field] : { main: sport === 'ride' ? 200 : 330, hr: 165, kg: 70 }[field];
				let from = T;
				const list = entries();
				const spread = list.map((x) => x[field]);
				const flip = field === 'main' && sport === 'run';
				const [lo, hi] = [Math.min(...spread) - 4 * step, Math.max(...spread) + 2 * step];
				body.innerHTML = `${hint ? `<div class="hint"><p><b>${f.show(hint.value)} ${f.unit}</b><span>20 min at ${hint.best} W, ${date(hint.i)}</span></p><button type="button" class="go" data-use>Use ${f.show(hint.value)}</button></div>` : ''}
					<div class="dial"><button type="button" class="round" data-step="${flip ? 1 : -1}" aria-label="${flip ? 'Slower' : 'Less'}">${icon.minus()}</button><label><input id="field" value="${f.show(v)}" inputmode="${flip ? 'text' : 'decimal'}" aria-label="${f.name}" /><span>${f.unit}</span></label><button type="button" class="round" data-step="${flip ? -1 : 1}" aria-label="${flip ? 'Faster' : 'More'}">${icon.plus()}</button></div>
					<label class="from">From<input id="from" type="date" max="2026-12-23" value="2026-12-23" /></label>
					<p class="after" aria-live="polite"></p>
					<button type="button" class="go" data-save>Save</button>
					${
						list.length
							? `<h3>Earlier</h3><ul class="past">${[...list]
									.reverse()
									.map(
										(x) =>
											`<li><span>${date(x.i, true)}</span><i style="--w:${clamp(((flip ? hi - x[field] : x[field] - lo) / (hi - lo)) * 100, 4, 100)}%"></i><b>${f.show(x[field])}</b><button type="button" class="round" data-bin="${x.i}" aria-label="Remove ${date(x.i, true)}">${icon.bin()}</button></li>`
									)
									.join('')}</ul>`
							: ''
					}`;
				const input = $('#field', body);
				const read = () => {
					const text = input.value.trim().replace(',', '.');
					const [, m, s] = /^(\d+):(\d\d)$/.exec(text) ?? [];
					const number = flip ? (m ? +m * 60 + +s : NaN) : +text;
					const [min, max] = { main: flip ? [150, 900] : [30, 2500], hr: [80, 230], kg: [30, 250] }[
						field
					];
					return number >= min && number <= max ? number : null;
				};
				const after = () => {
					v = read();
					const p = $('.after', body);
					$('[data-save]', body).disabled = v === null;
					if (v === null)
						return (p.textContent = flip
							? 'Use minutes and seconds, like 4:52'
							: `Not a possible ${f.name === 'FTP' ? 'FTP' : f.name.toLowerCase()}`);
					const count = days.filter(
						(d) => has && d.i >= from && d.load && d.sport === sport
					).length;
					const zone =
						field === 'kg'
							? null
							: zones(field, { ...(e ?? { main: 200, hr: 165 }), [field]: v })[1];
					p.textContent = `${zone ? `Easy becomes ${zone.text} ${f.unit}. ` : ''}${count ? `${count} ${sport === 'ride' ? 'ride' : 'run'}${count === 1 ? '' : 's'} recalculated.` : ''}`;
				};
				input.oninput = after;
				$('#from', body).onchange = (event) => {
					from = clamp(event.target.value ? dayOf(event.target.value) : T, 0, T);
					after();
				};
				$$('[data-step]', body).forEach((b) => {
					b.onclick = () => {
						const next = (read() ?? v ?? 200) + b.dataset.step * step;
						input.value = f.show(field === 'kg' ? n1(next) : next);
						after();
					};
				});
				$('[data-save]', body).onclick = () => {
					box.close();
					save({ [field]: v }, from);
				};
				$('[data-use]', body)?.addEventListener('click', () => {
					box.close();
					useTip();
				});
				$$('[data-bin]', body).forEach((b) => {
					b.onclick = () => {
						const before = [...book[sport]];
						book[sport] = book[sport].filter((x) => x.i !== +b.dataset.bin);
						draw();
						tell('saved');
						toast('Removed', () => {
							book[sport] = before;
							draw();
							tell('saved');
						});
					};
				});
				after();
			};
			draw();
		});
	};

	/** Makes an element draggable over `count` steps, with arrow keys, as one slider. */
	const slide = (host, { count, get, set, label, text, vertical = false }) => {
		host.tabIndex = 0;
		host.setAttribute('role', 'slider');
		host.setAttribute('aria-label', label);
		host.setAttribute('aria-valuemin', 0);
		host.setAttribute('aria-valuemax', count - 1);
		if (vertical) host.setAttribute('aria-orientation', 'vertical');
		host.style.touchAction = vertical ? 'none' : 'pan-y';
		const put = (k) => {
			set(clamp(Math.round(k), 0, count - 1));
			host.setAttribute('aria-valuenow', get());
			host.setAttribute('aria-valuetext', text());
		};
		const move = (event) => {
			const box = host.getBoundingClientRect();
			const part = vertical
				? 1 - (event.clientY - box.top) / box.height
				: (event.clientX - box.left) / box.width;
			put(part * (count - 1));
		};
		host.onpointerdown = (event) => {
			host.setPointerCapture(event.pointerId);
			move(event);
		};
		host.onpointermove = (event) =>
			(event.buttons || (event.pointerType === 'mouse' && host.dataset.hover)) && move(event);
		host.onkeydown = (event) => {
			const by = {
				ArrowLeft: -1,
				ArrowDown: -1,
				ArrowRight: 1,
				ArrowUp: 1,
				PageDown: -10,
				PageUp: 10
			}[event.key];
			const to = { Home: 0, End: count - 1 }[event.key];
			if (by === undefined && to === undefined) return;
			event.preventDefault();
			put(to ?? get() + by);
		};
		host.setAttribute('aria-valuenow', get());
		host.setAttribute('aria-valuetext', text());
		return put;
	};

	/** Fitness and fatigue as two lines you can drag along; `from` is the first day shown. */
	const chart = (
		host,
		{ from = 0, height = 190, colors = ['var(--text)', 'var(--second)'], onmove } = {}
	) => {
		if (!has) return (host.innerHTML = '');
		const shown = days.slice(from);
		const top = Math.max(...shown.map((d) => Math.max(d.fitness, d.fatigue))) * 1.06;
		let k = shown.length - 1;
		const w = host.clientWidth || 340;
		host.innerHTML = `<svg viewBox="0 0 ${w} ${height}" width="100%" height="${height}" aria-hidden="true"><path d="${path(
			shown.map((d) => d.fatigue),
			w,
			height,
			0,
			top
		)}" fill="none" stroke="${colors[1]}" stroke-width="1.75" opacity=".75"/><path d="${path(
			shown.map((d) => d.fitness),
			w,
			height,
			0,
			top
		)}" fill="none" stroke="${colors[0]}" stroke-width="3" stroke-linejoin="round"/><line y1="0" y2="${height}" stroke="${colors[0]}" stroke-width="1.5" stroke-dasharray="2 4"/><circle r="6" fill="${colors[0]}" stroke="var(--surface)" stroke-width="2.5"/></svg>`;
		const draw = () => {
			const x = (k / (shown.length - 1)) * w;
			const [rule, dot] = [$('line', host), $('circle', host)];
			rule.setAttribute('x1', x);
			rule.setAttribute('x2', x);
			dot.setAttribute('cx', clamp(x, 8, w - 8));
			dot.setAttribute('cy', height - (shown[k].fitness / top) * height);
			onmove?.(shown[k]);
		};
		slide(host, {
			count: shown.length,
			get: () => k,
			set: (v) => ((k = v), draw()),
			label: 'Day',
			text: () =>
				`${date(shown[k].i)}: fitness ${round(shown[k].fitness)}, fatigue ${round(shown[k].fatigue)}, form ${round(shown[k].form)}`
		});
		draw();
	};
	const openLoad = () =>
		sheet('Fitness', '', (body) => {
			if (!has) return (body.innerHTML = `<p class="note">--</p>`);
			let range = 0;
			const draw = () => {
				body.innerHTML = `<div class="seg" role="group" aria-label="Period">${[
					[T - 41, '6 weeks'],
					[T - 181, '6 months'],
					[0, 'Year']
				]
					.map(
						([from, name]) =>
							`<button type="button" data-from="${from}" aria-pressed="${from === range}">${name}</button>`
					)
					.join(
						''
					)}</div><p class="day"></p><dl class="three"></dl><div class="plot"></div><p class="key"><span><i style="background:var(--text)"></i>Fitness, 6 weeks</span><span><i style="background:var(--second)"></i>Fatigue, 1 week</span></p><p class="note">All sports. Not medical advice.</p>`;
				chart($('.plot', body), {
					from: range,
					onmove: (d) => {
						$('.day', body).textContent = `${when(d.i)}, ${status(d).word.toLowerCase()}`;
						$('.three', body).innerHTML = three(d);
					}
				});
				$$('[data-from]', body).forEach((b) => {
					b.onclick = () => {
						range = +b.dataset.from;
						draw();
						$(`[data-from="${range}"]`, body).focus();
					};
				});
			};
			draw();
		});
	const three = (d) =>
		[
			['Fitness', d?.fitness],
			['Fatigue', d?.fatigue],
			['Form', d?.form]
		]
			.map(([name, v]) => `<div><dt>${name}</dt><dd>${round(v)}</dd></div>`)
			.join('');

	/** Rows that lead to the second level; `which` picks them. */
	const rows = (which = ['main', 'hr', 'zones', 'load']) => {
		const hint = suggestion();
		const make = {
			main: () => [
				'data-field="main"',
				icon.bolt(),
				FIELDS.main().name,
				value('main'),
				held() ? FIELDS.main().unit : '',
				hint ? `<mark>${hint.value}?</mark>` : ''
			],
			hr: () => [
				'data-field="hr"',
				icon.heart(),
				'Threshold heart rate',
				value('hr'),
				held() ? 'bpm' : '',
				''
			],
			kg: () => ['data-field="kg"', icon.scale(), 'Weight', value('kg'), held() ? 'kg' : '', ''],
			zones: () => [
				'data-zones',
				icon.bars(),
				'Zones',
				'',
				'',
				`<span class="strip">${[1, 2, 3, 4, 5, 6, 7].map((z) => `<i style="background:var(--z${z})"></i>`).join('')}</span>`
			],
			load: () => ['data-load', icon.line(), 'Fitness', round(at(T)?.fitness), '', ''],
			form: () => ['data-load', icon.line(), 'Form', has ? status(at(T)).word : '--', '', '']
		};
		return `<ul class="rows">${which
			.map((id) => make[id]())
			.map(
				([go, mark, name, v, unit, extra]) =>
					`<li><button type="button" class="row" ${go}>${mark}<span>${name}</span>${extra}${v ? `<b>${v}${unit ? ` <small>${unit}</small>` : ''}</b>` : ''}${icon.next(18)}</button></li>`
			)
			.join('')}</ul>`;
	};
	/** The side panel: rows, and on a wide screen the zones as well. */
	const side = (host, which = ['main', 'hr', 'zones', 'kg']) => {
		let kind = 'main';
		const draw = () => {
			host.innerHTML = `${rows(which)}${
				held()
					? `<div class="wide-only"><div class="seg" role="group" aria-label="Zones by">${kinds()
							.map(
								([id, name]) =>
									`<button type="button" data-side="${id}" aria-pressed="${id === kind}">${name}</button>`
							)
							.join('')}</div>${zoneRows(kind)}</div>`
					: ''
			}`;
			$$('[data-side]', host).forEach((b) => {
				b.onclick = () => {
					kind = b.dataset.side;
					draw();
					$(`[data-side="${kind}"]`, host).focus();
				};
			});
		};
		draw();
		change(draw);
	};
	const sportSwitch = () =>
		`<div class="sport" role="group" aria-label="Sport">${['ride', 'run'].map((id) => `<button type="button" data-sport="${id}" aria-pressed="${sport === id}" aria-label="${id === 'ride' ? 'Ride' : 'Run'}">${icon[id](22)}</button>`).join('')}</div>`;
	document.addEventListener('click', (event) => {
		const b = event.target.closest?.(
			'[data-sport], [data-field], [data-zones], [data-load], [data-use-tip], [data-keep]'
		);
		if (!b) return;
		if (b.dataset.sport) setSport(b.dataset.sport);
		else if (b.dataset.field) openField(b.dataset.field);
		else if ('zones' in b.dataset) openZones(b.dataset.zones || 'main');
		else if ('load' in b.dataset) openLoad();
		else if ('useTip' in b.dataset) useTip();
		else keep();
	});

	/* ---- the app's navigation ---- */
	const NAV = [
		['Home', '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>', 1],
		['Train', '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', 1],
		['Library', '<path d="M5 4v16M9 4v16M13 5l5 15"/>', 1],
		['Coach', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>', 1],
		['Activities', '<path d="M3 12h4l3-8 4 16 3-8h4"/>', 1],
		[
			'Athlete',
			'<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1-4.5 4-6 7.5-6s6.5 1.5 7.5 6"/>',
			0
		],
		['Climbs', '<path d="m3 19 6-10 4 6 3-4 5 8z"/>', 0],
		['More', '<path d="M5 12v.01M12 12v.01M19 12v.01" stroke-width="3.5"/>', 1]
	];
	document.body.insertAdjacentHTML(
		'beforeend',
		`<div class="app-nav" aria-hidden="true">${NAV.map(([name, d, tab]) => `<span class="${tab ? '' : 'wide'}${name === 'More' ? ' tab-more' : ''}"${name === 'Athlete' || name === 'More' ? ' data-here' : ''}>${line(d, 22)}${name}</span>`).join('')}</div>`
	);

	return {
		state,
		still,
		has,
		$,
		$$,
		clamp,
		mix,
		n1,
		T,
		YEAR,
		MONTHS,
		dayOf,
		dateOf,
		date,
		when,
		days,
		at,
		share,
		status,
		BANDS,
		weeks,
		entries,
		held,
		suggestion,
		tip,
		clock,
		hm,
		esc,
		signed,
		round,
		FIELDS,
		value,
		perKg,
		zones,
		zoneOf,
		DURATIONS,
		DURATION,
		hold,
		best,
		bestDay,
		lasts,
		beats,
		runTime,
		morning,
		mean,
		icon,
		line,
		path,
		sheet,
		toast,
		save,
		useTip,
		keep,
		zoneRows,
		openZones,
		openField,
		openLoad,
		slide,
		chart,
		three,
		rows,
		side,
		sportSwitch,
		change,
		sport: () => sport,
		setSport
	};
})();
