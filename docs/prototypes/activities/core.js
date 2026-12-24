// SPDX-License-Identifier: Apache-2.0
// Shared by the ten activities prototypes: three invented years of activities, week, month and
// year totals, small drawings, and the three sheets every page can open (activity, period, search).
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- global A is used by the prototype HTML pages
const A = (() => {
	const query = new URLSearchParams(location.search);
	const state = query.get('state') ?? 'normal';
	const TODAY = '2026-12-24';
	const ms = (d) => Date.parse(d + 'T00:00:00Z');
	const iso = (t) => new Date(t).toISOString().slice(0, 10);
	const add = (d, n) => iso(ms(d) + n * 864e5);
	const gap = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
	const dow = (d) => (new Date(ms(d)).getUTCDay() + 6) % 7;
	const monday = (d) => add(d, -dow(d));
	const say = (d, o) => new Date(ms(d)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
	const rng = (seed) => () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

	/* ---------- Sample data ---------- */
	const SPORTS = {
		ride: { label: 'Ride', many: 'Rides' },
		run: { label: 'Run', many: 'Runs' },
		swim: { label: 'Swim', many: 'Swims' },
		gym: { label: 'Strength', many: 'Strength' }
	};
	// name, sport, km, metres up, direction in degrees, wobble, shape, kind
	const ROUTES = [
		['River loop', 'ride', 42, 180, 80, 0.25, 'loop', 'Road ride'],
		['Lakes loop', 'ride', 62, 540, 20, 0.35, 'loop', 'Road ride'],
		['Forest and back', 'ride', 35, 240, 200, 0.5, 'line', 'Road ride'],
		['North hills', 'ride', 78, 1080, 300, 0.45, 'loop', 'Road ride'],
		['Three valleys', 'ride', 104, 1560, 250, 0.5, 'loop', 'Road ride'],
		['Coast and back', 'ride', 118, 420, 330, 0.3, 'line', 'Road ride'],
		['Ridge road', 'ride', 55, 820, 170, 0.4, 'loop', 'Road ride'],
		['Coffee ride', 'ride', 48, 260, 130, 0.3, 'loop', 'Road ride'],
		['Gravel in the woods', 'ride', 38, 410, 215, 0.55, 'loop', 'Gravel ride'],
		['Long way home', 'ride', 88, 690, 45, 0.45, 'loop', 'Road ride'],
		['Canal run', 'run', 8.2, 24, 95, 0.4, 'line', 'Run'],
		['Park laps', 'run', 6, 30, 10, 0.2, 'loop', 'Run'],
		['Trail through the woods', 'run', 12.4, 260, 210, 0.55, 'loop', 'Trail run'],
		['Long run', 'run', 18, 110, 60, 0.45, 'loop', 'Run'],
		['Easy run', 'run', 7, 40, 150, 0.35, 'loop', 'Run']
	];
	const WORKOUTS = [
		['4 × 8 min threshold', 66, 78, [2, 3, 7, 2, 7, 2, 7, 2, 7, 2]],
		['3 × 12 min sweet spot', 70, 74, [2, 3, 6, 6, 2, 6, 6, 2, 6, 6, 2]],
		['6 × 3 min VO2max', 58, 72, [2, 3, 9, 2, 9, 2, 9, 2, 9, 2, 9, 2, 9, 2]],
		['Easy spin', 50, 32, [2, 3, 3, 4, 4, 4, 3, 3, 2]]
	];
	/** The road of a route in kilometres from home, y pointing north. */
	const shapes = ROUTES.map(([, , km, , dir, wob, shape], i) => {
		const r = rng(i * 77 + 5);
		const wave = [1, 2, 3, 4, 6].map((k) => [
			k,
			(wob * (r() * 0.7 + 0.3)) / Math.sqrt(k),
			r() * 6.28
		]);
		const turn = (dir * Math.PI) / 180;
		const [squash, tilt] = [0.5 + r() * 0.4, turn + Math.PI + (r() - 0.5) * 1.6];
		let pts = [];
		if (shape === 'loop')
			for (let s = 0; s <= 90; s++) {
				const p = (s / 90) * Math.PI * 2;
				const R = 1 + wave.reduce((sum, [k, a, o]) => sum + a * 0.85 * Math.sin(k * p + o), 0);
				const [x, y] = [Math.cos(p) * R, Math.sin(p) * R * squash];
				pts.push([
					x * Math.cos(tilt) - y * Math.sin(tilt),
					x * Math.sin(tilt) + y * Math.cos(tilt)
				]);
			}
		else {
			for (let s = 0; s <= 45; s++) {
				const side = wave.reduce(
					(sum, [k, a, o]) => sum + a * 0.3 * (Math.sin((k * s) / 14 + o) - Math.sin(o)),
					0
				);
				const a = s / 24;
				pts.push([
					Math.cos(turn) * a - Math.sin(turn) * side,
					Math.sin(turn) * a + Math.cos(turn) * side
				]);
			}
			pts = [...pts, ...pts.slice(0, -1).reverse()];
		}
		pts = pts.map(([x, y], n) =>
			n && n < pts.length - 1 ? [x + (r() - 0.5) * 0.035, y + (r() - 0.5) * 0.035] : [x, y]
		);
		const [hx, hy] = pts[0];
		let len = 0;
		for (let n = 1; n < pts.length; n++)
			len += Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]);
		return pts.map(([x, y]) => [((x - hx) * km) / len, ((y - hy) * km) / len]);
	});

	const all = [];
	{
		const r = rng(2026);
		const pick = (list) => list[Math.floor(r() * list.length)];
		const make = (date, what, at) => {
			const good = 0.94 + r() * 0.12;
			const a = {
				id: 'a' + all.length,
				date,
				at,
				km: null,
				up: null,
				load: null,
				hr: null,
				watts: null,
				route: null,
				bars: null
			};
			if (typeof what === 'number') {
				const [name, sport, km, up, , , , kind] = ROUTES[what];
				const pace = sport === 'run' ? 5.6 + up / km / 25 : 60 / (30 - up / km / 1.9);
				Object.assign(a, {
					name,
					sport,
					kind,
					route: what,
					km: +(km * (0.985 + r() * 0.03)).toFixed(1)
				});
				a.up = Math.round((up * (0.97 + r() * 0.06)) / 5) * 5;
				a.min = Math.round(km * pace * good);
				a.hr = Math.round((sport === 'run' ? 148 : 136) + r() * 14);
				a.watts = sport === 'ride' ? Math.round(178 + r() * 34) : null;
				a.load = Math.round(a.min * (sport === 'run' ? 0.95 : 0.78) * good);
			} else if (what === 'swim')
				Object.assign(a, {
					name: 'Pool swim',
					sport: 'swim',
					kind: 'Swim',
					km: +(1.4 + r() * 0.8).toFixed(1),
					min: Math.round(38 + r() * 14)
				});
			else if (what === 'gym')
				Object.assign(a, {
					name: 'Strength',
					sport: 'gym',
					kind: 'Strength',
					min: Math.round(32 + r() * 14)
				});
			else {
				const [name, min, load, bars] = what;
				Object.assign(a, {
					name,
					sport: 'ride',
					kind: 'Indoor ride',
					min,
					load,
					bars,
					hr: Math.round(138 + r() * 16),
					watts: Math.round(182 + r() * 30)
				});
			}
			all.push(a);
		};
		const RIDES = [0, 1, 2, 3, 6, 7, 8, 9];
		for (let d = '2024-01-01'; d <= '2026-12-20'; d = add(d, 1)) {
			const day = dow(d);
			const month = +d.slice(5, 7);
			const winter = month < 3 || month > 10;
			const grow = 0.8 + (+d.slice(0, 4) - 2024) * 0.09;
			// Ill in March 2025, away in August 2026.
			if ((d > '2025-03-08' && d < '2025-03-24') || (d > '2026-08-10' && d < '2026-08-19'))
				continue;
			const yes = (p) => r() < p * grow;
			if (d === '2026-06-14') {
				make(d, 4, '07:02');
				all.at(-1).name = 'Midsummer gran fondo';
			} else if (day === 1 && yes(0.85))
				make(d, winter ? pick(WORKOUTS) : pick([0, 2, 7]), '18:10');
			else if (day === 2 && yes(0.75)) make(d, pick([10, 11, 14]), '12:25');
			else if (day === 3 && yes(0.8)) make(d, winter ? pick(WORKOUTS) : pick([0, 6, 8]), '18:20');
			else if (day === 4 && yes(0.4)) make(d, pick(['swim', 'gym']), '07:10');
			else if (day === 5 && yes(0.95))
				make(d, winter ? pick(RIDES) : pick([1, 3, 4, 5, 6, 9]), '09:05');
			else if (day === 6 && yes(0.72)) make(d, pick([12, 13, 0, 7, 11]), '10:15');
			if (day === 3 && yes(0.22)) make(d, 'gym', '07:05');
		}
		make('2026-12-22', WORKOUTS[0], '18:12');
		make('2026-12-23', 10, '12:31');
		make('2026-12-23', 'gym', '18:30');
		make('2026-12-24', 1, '08:14');
	}
	all.reverse();
	if (state === 'new') all.length = 0;
	if (state === 'quiet')
		all.splice(
			0,
			all.findIndex((a) => a.date < '2026-12-16')
		);

	/* ---------- Numbers ---------- */
	const n0 = (v) => Math.round(v).toLocaleString('en-GB');
	const f = {
		time: (m) =>
			m == null
				? '--'
				: m >= 6000
					? `${n0(m / 60)}h`
					: m >= 60
						? `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`
						: `${Math.round(m)}m`,
		km: (v) => (v == null ? '--' : `${v >= 100 ? n0(v) : (+v).toFixed(1).replace('.0', '')} km`),
		up: (v) => (v == null ? '--' : `${n0(v)} m`),
		load: (v) => (v == null ? '--' : n0(v)),
		day: (d) => {
			const back = gap(d, TODAY);
			return back === 0
				? 'Today'
				: back === 1
					? 'Yesterday'
					: back > 0 && back < 7
						? say(d, { weekday: 'long' })
						: say(d, {
								weekday: 'short',
								day: 'numeric',
								month: 'short',
								...(d.slice(0, 4) !== TODAY.slice(0, 4) && { year: 'numeric' })
							});
		},
		speed: (a) =>
			a.km == null
				? '--'
				: a.sport === 'run'
					? `${Math.floor(a.min / a.km)}:${String(Math.floor(((a.min / a.km) % 1) * 60)).padStart(2, '0')} /km`
					: `${((a.km / a.min) * 60).toFixed(1)} km/h`
	};
	/** Totals; a measure nobody recorded stays null and shows as --. */
	const sum = (list) => {
		const plus = (key) => list.reduce((s, a) => (a[key] == null ? s : (s ?? 0) + a[key]), null);
		return { n: list.length, min: plus('min'), km: plus('km'), up: plus('up'), load: plus('load') };
	};
	const between = (from, to, sport = 'all') =>
		all.filter((a) => a.date >= from && a.date <= to && (sport === 'all' || a.sport === sport));
	const span = (unit, k) => {
		if (unit === 'week') {
			const from = add(monday(TODAY), 7 * k);
			return [from, add(from, 6)];
		}
		const [y, m] = TODAY.split('-').map(Number);
		if (unit === 'month') return [iso(Date.UTC(y, m - 1 + k, 1)), iso(Date.UTC(y, m + k, 0))];
		return [`${y + k}-01-01`, `${y + k}-12-31`];
	};
	/** One week, month or year; k = 0 is now, -1 the one before. `was` is the previous one at the same point. */
	const period = (unit, k = 0, sport = 'all') => {
		const [from, to] = span(unit, k);
		const [pf, pt] = span(unit, k - 1);
		const end = add(pf, Math.min(gap(from, k === 0 ? TODAY : to), gap(pf, pt)));
		const list = between(from, to, sport);
		const old = from.slice(0, 4) !== TODAY.slice(0, 4);
		const title =
			unit === 'week'
				? k === 0
					? 'This week'
					: k === -1
						? 'Last week'
						: from.slice(5, 7) === to.slice(5, 7)
							? `${+from.slice(8)}–${say(to, { day: 'numeric', month: 'short', ...(old && { year: 'numeric' }) })}`
							: `${say(from, { day: 'numeric', month: 'short' })} – ${say(to, { day: 'numeric', month: 'short', ...(old && { year: 'numeric' }) })}`
				: unit === 'month'
					? say(from, { month: 'long', ...(old && { year: 'numeric' }) })
					: from.slice(0, 4);
		const was = sum(between(pf, k === 0 ? end : pt, sport));
		return { unit, k, from, to, title, list, sum: sum(list), was };
	};
	/** Which period of a unit holds a day. */
	const at = (unit, d) =>
		unit === 'week'
			? Math.round(gap(monday(TODAY), monday(d)) / 7)
			: unit === 'month'
				? (+d.slice(0, 4) - +TODAY.slice(0, 4)) * 12 + +d.slice(5, 7) - +TODAY.slice(5, 7)
				: +d.slice(0, 4) - +TODAY.slice(0, 4);
	const oldest = { week: at('week', '2024-01-01'), month: at('month', '2024-01-01'), year: -2 };
	/** The days of a week or month, or the months of a year. */
	const parts = (p) => {
		const out = [];
		if (p.unit === 'year')
			for (let m = 1; m <= 12; m++) {
				const from = `${p.from.slice(0, 4)}-${String(m).padStart(2, '0')}-01`;
				out.push([from, iso(Date.UTC(+from.slice(0, 4), m, 0)), say(from, { month: 'short' })]);
			}
		else
			for (let d = p.from; d <= p.to; d = add(d, 1))
				out.push([d, d, p.unit === 'week' ? say(d, { weekday: 'short' }) : String(+d.slice(8))]);
		return out.map(([from, to, label]) => {
			const list = p.list.filter((a) => a.date >= from && a.date <= to);
			return {
				from,
				to,
				label,
				list,
				sum: sum(list),
				future: from > TODAY,
				now: from <= TODAY && to >= TODAY
			};
		});
	};
	/** "40m more" than the period before at the same point; null without anything to compare. */
	const versus = (p, key = 'min') => {
		if (p.was[key] == null) return null;
		const by = (p.sum[key] ?? 0) - p.was[key];
		return { by, up: by >= 0, text: f[key === 'min' ? 'time' : key](Math.abs(by)) };
	};

	/* ---------- Drawings ---------- */
	const ICONS = {
		ride: '<circle cx="5.5" cy="16.5" r="3.7"/><circle cx="18.5" cy="16.5" r="3.7"/><path d="M5.5 16.5 9.5 9h6l3 7.5M9.5 9l3 7.5 3-7.5-.8-3H17M8 6.500h3"/>',
		run: '<circle cx="15" cy="4.5" r="1.8"/><path d="M7 9.500l4-2 3.5 2-2.5 5 3.5 2.500V22M12 14.5 10 18l-5 .5M14.5 9.500l2 2.500H20"/>',
		swim: '<circle cx="17" cy="8.5" r="2"/><path d="M3 13.500l6-5 5 4.500M2 17.500c2 0 2 1.5 4 1.500s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5"/>',
		gym: '<path d="M7 7v10M17 7v10M4 9.500v5M20 9.500v5M7 12h10"/>',
		search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
		left: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
		right: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
		close: '<path d="M6 6l12 12M18 6 6 18"/>',
		list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
		train: '<circle cx="12" cy="12" r="9"/><path d="M10 8.500v7l5.5-3.500z"/>',
		library: '<path d="M5 4v16M10 4v16M14.5 4.5 19 19.5"/>',
		coach: '<path d="M3 19 9 8l4 6 3-4 5 9z"/>',
		more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>'
	};
	const icon = (name, size = 24) =>
		`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
	/** The route as a path fitted into a box, or null for an activity without one. */
	const route = (a, w, h, pad = 6) => {
		if (a.route == null) return null;
		const pts = shapes[a.route];
		const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
		const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
		const s = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
		const [ox, oy] = [(w - (x1 - x0) * s) / 2, (h - (y1 - y0) * s) / 2];
		return (
			'M' +
			pts
				.map(([x, y]) => `${(ox + (x - x0) * s).toFixed(1)} ${(oy + (y1 - y) * s).toFixed(1)}`)
				.join('L')
		);
	};
	/** A small picture of any activity: its route, its intervals, or its sport. */
	const glyph = (a, w = 56, h = 56, line = 2.5) => {
		const d = route(a, w, h, line + 2);
		let body = d
			? `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="round"/>`
			: '';
		if (a.bars) {
			const step = (w - 8) / a.bars.length;
			body = a.bars
				.map(
					(v, i) =>
						`<rect x="${(4 + i * step).toFixed(1)}" y="${(h * 0.86 - (v / 9) * h * 0.68).toFixed(1)}" width="${(step - Math.max(1, w / 60)).toFixed(1)}" height="${((v / 9) * h * 0.68).toFixed(1)}" rx="${w > 100 ? 3 : 1}" fill="currentColor"/>`
				)
				.join('');
		} else if (!d) {
			const s = Math.min(w, h) * 0.6;
			body = `<g transform="translate(${(w - s) / 2} ${(h - s) / 2}) scale(${s / 24})" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[a.sport]}</g>`;
		}
		return `<svg class="glyph" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;
	};
	/** The one number that sizes an activity: distance where there is one, else time. */
	const main = (a) => (a.km != null ? f.km(a.km) : f.time(a.min));
	const row = (a, extra = '') =>
		`<li><button class="act s-${a.sport}" data-id="${a.id}"><span class="pic">${glyph(a, 48, 48, 2.4)}</span><span class="what"><b>${esc(a.name)}</b><small>${f.day(a.date)}${extra}</small></span><span class="num"><b>${main(a)}</b><small>${a.km != null ? f.time(a.min) : a.kind}</small></span></button></li>`;
	const rows = (list) =>
		list.length
			? `<ul class="acts">${list.map((a) => row(a)).join('')}</ul>`
			: '<p class="none">No activities</p>';
	const bars = (p, key = 'min') => {
		const list = parts(p);
		const top = Math.max(1, ...list.map((b) => b.sum[key] ?? 0));
		return `<div class="bars u-${p.unit}" role="img" aria-label="${p.title}: ${f.time(p.sum.min)}">${list
			.map(
				(b, i) =>
					`<span class="${b.now ? 'now' : ''}${b.future ? ' later' : ''}"><i style="height:${((b.sum[key] ?? 0) / top) * 100}%"></i><em>${p.unit === 'month' ? (i % 7 === 0 ? b.label : '') : b.label[0]}</em></span>`
			)
			.join('')}</div>`;
	};
	const seg = (unit, name = 'Period') =>
		`<div class="seg" role="group" aria-label="${name}">${['week', 'month', 'year'].map((u) => `<button data-unit="${u}" aria-pressed="${u === unit}">${u[0].toUpperCase() + u.slice(1)}</button>`).join('')}</div>`;
	const step = (p) =>
		`<div class="step"><button class="round" data-step="-1" aria-label="Earlier" ${p.k <= oldest[p.unit] ? 'disabled' : ''}>${icon('left')}</button><h2 aria-live="polite">${p.title}</h2><button class="round" data-step="1" aria-label="Later" ${p.k >= 0 ? 'disabled' : ''}>${icon('right')}</button></div>`;
	const totals = (s) =>
		`<dl class="totals"><div><dt>Time</dt><dd>${f.time(s.min)}</dd></div><div><dt>Distance</dt><dd>${f.km(s.km)}</dd></div><div><dt>Climbing</dt><dd>${f.up(s.up)}</dd></div><div><dt>Load</dt><dd>${f.load(s.load)}</dd></div></dl>`;
	const empty = () =>
		`<section class="empty"><h2>Your first activity goes here</h2><button class="go">Record one</button><button class="go quiet">Import files</button><button class="go quiet">Connect Intervals.icu</button></section>`;

	/* ---------- Sheets ---------- */
	const sheet = document.createElement('dialog');
	sheet.className = 'sheet';
	sheet.addEventListener('click', (e) => e.target === sheet && sheet.close());
	const show = (label, html) => {
		sheet.setAttribute('aria-label', label);
		sheet.innerHTML = html;
		if (!sheet.open) sheet.showModal();
		sheet.scrollTop = 0;
	};
	const head = (html) =>
		`<div class="sheet-top">${html}<button class="round" data-close aria-label="Close">${icon('close')}</button></div>`;
	const open = (id) => {
		const a = all.find((x) => x.id === id);
		const cell = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
		show(
			a.name,
			`${head(`<h2>${esc(a.name)}</h2>`)}<p class="when">${f.day(a.date)}, ${a.at} <span>${a.kind}</span></p><div class="big s-${a.sport}">${glyph(a, 340, 220, 4)}</div>
			<dl class="totals">${cell('Distance', f.km(a.km))}${cell('Time', f.time(a.min))}${cell('Climbing', f.up(a.up))}${cell('Average', f.speed(a))}${cell('Heart rate', a.hr ? `${a.hr} bpm` : '--')}${cell('Power', a.watts ? `${a.watts} W` : '--')}${cell('Load', f.load(a.load))}</dl>`
		);
	};
	const openPeriod = (unit, k = 0) => {
		const p = period(unit, k);
		sheet.dataset.unit = unit;
		sheet.dataset.k = k;
		const v = versus(p);
		show(
			p.title,
			`${head(seg(unit))}${step(p)}<p class="total"><b>${f.time(p.sum.min)}</b>${v ? `<small>${v.text} ${v.up ? 'more' : 'less'} than ${k === 0 ? `last ${unit} by now` : `the ${unit} before`}</small>` : ''}</p>${bars(p)}${totals(p.sum)}${rows(p.list)}`
		);
	};
	const openDay = (d) => show(f.day(d), `${head(`<h2>${f.day(d)}</h2>`)}${rows(between(d, d))}`);
	/** Finds words in the name, sport, kind, month or year: "june fondo", "gravel 2025". */
	const find = (text) => {
		const words = text.toLowerCase().split(/\s+/).filter(Boolean);
		return all.filter((a) => {
			const hay =
				`${a.name} ${a.kind} ${SPORTS[a.sport].label} ${say(a.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`.toLowerCase();
			return words.every((w) => hay.includes(w));
		});
	};
	let sport = 'all';
	const openSearch = () => {
		show(
			'Search',
			`<div class="sheet-top"><input id="q" type="search" placeholder="Name, sport or month" aria-label="Search activities" autocomplete="off" /><button class="round" data-close aria-label="Close">${icon('close')}</button></div><div class="chips" role="group" aria-label="Sport">${['all', ...Object.keys(SPORTS)].map((s) => `<button data-find="${s}" aria-pressed="${s === sport}">${s === 'all' ? 'All' : SPORTS[s].many}</button>`).join('')}</div><p class="count" role="status"></p><div class="found"></div>`
		);
		const input = sheet.querySelector('#q');
		const run = () => {
			const hits = find(input.value).filter((a) => sport === 'all' || a.sport === sport);
			sheet.querySelector('.count').textContent =
				`${hits.length} ${hits.length === 1 ? 'activity' : 'activities'}`;
			sheet.querySelector('.found').innerHTML = hits.length
				? rows(hits.slice(0, 40))
				: '<p class="none">No matches. Try a month or a sport.</p>';
		};
		input.addEventListener('input', run);
		sheet.addEventListener('refind', run);
		run();
		input.focus();
	};
	const top = (title = 'Activities') =>
		`<header class="top"><h1>${title}</h1><button class="round" data-search aria-label="Search">${icon('search')}</button></header>`;

	document.addEventListener('click', (e) => {
		const hit = (s) => e.target.closest(s);
		let el;
		if (hit('[data-close]')) sheet.close();
		else if ((el = hit('[data-id]'))) open(el.dataset.id);
		else if ((el = hit('[data-period]'))) openPeriod(el.dataset.period, +(el.dataset.k ?? 0));
		else if (hit('[data-search]')) openSearch();
		else if ((el = hit('.sheet [data-unit]'))) openPeriod(el.dataset.unit, 0);
		else if ((el = hit('.sheet [data-step]')))
			openPeriod(sheet.dataset.unit, +sheet.dataset.k + +el.dataset.step);
		else if ((el = hit('[data-find]'))) {
			sport = el.dataset.find;
			for (const b of sheet.querySelectorAll('[data-find]')) b.ariaPressed = b === el;
			sheet.dispatchEvent(new Event('refind'));
		}
	});
	/** Page clicks, outside the sheets: on('[data-unit]', (value, element) => ...). */
	const on = (selector, fn) =>
		document.addEventListener('click', (e) => {
			const el = e.target.closest(selector);
			if (el && !el.closest('.sheet') && !el.disabled) fn(el, e);
		});
	document.addEventListener('DOMContentLoaded', () => {
		document.body.append(sheet);
		document.body.insertAdjacentHTML(
			'beforeend',
			`<nav class="app-nav" aria-label="Main">${[
				['Activities', 'list'],
				['Train', 'train'],
				['Library', 'library'],
				['Coach', 'coach'],
				['More', 'more']
			]
				.map(([t, i], n) => `<span ${n ? '' : 'data-here'}>${icon(i)}${t}</span>`)
				.join('')}</nav>`
		);
	});
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	return {
		all,
		state,
		TODAY,
		SPORTS,
		shapes,
		ROUTES,
		add,
		gap,
		dow,
		monday,
		say,
		rng,
		esc,
		f,
		n0,
		sum,
		between,
		span,
		period,
		parts,
		at,
		oldest,
		versus,
		icon,
		route,
		glyph,
		main,
		row,
		rows,
		bars,
		seg,
		step,
		totals,
		empty,
		open,
		openDay,
		openPeriod,
		openSearch,
		top,
		on,
		still,
		sheet
	};
})();
