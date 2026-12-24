// SPDX-License-Identifier: Apache-2.0
// Shared by the ten heatmap prototypes: the invented rider of data.js, a small canvas map (drag,
// pinch, wheel, buttons and keys), the filter, search and the second level: one place, one ride.
// Options in the address: ?state=full|few|new.
globalThis.H = (() => {
	const ask = new URLSearchParams(location.search);
	const state = ['few', 'new'].includes(ask.get('state')) ? ask.get('state') : 'full';
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const $ = (s, root = document) => root.querySelector(s);
	const $$ = (s, root = document) => [...root.querySelectorAll(s)];
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const mix = (a, b, t) => a + (b - a) * t;
	const esc = (text) =>
		String(text).replace(
			/[&<>"]/g,
			(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
		);

	/* ---- words and numbers ---- */
	const DAY = 86_400_000;
	const TODAY = Date.UTC(2026, 11, 24);
	const MONTHS =
		'January February March April May June July August September October November December'.split(
			' '
		);
	const WEEK = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
	const date = (ms) => {
		const d = new Date(ms);
		const year = d.getUTCFullYear();
		return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year === 2026 ? '' : ` ${year}`}`;
	};
	/** Today, Yesterday, Sunday, or the date. */
	const when = (ms) => {
		const days = Math.round((TODAY - ms) / DAY);
		if (days < 2) return days ? 'Yesterday' : 'Today';
		return days < 7 ? WEEK[new Date(ms).getUTCDay()] : date(ms);
	};
	/** The same in the middle of a sentence: "today", "Sunday", "on 3 May". */
	const whenIn = (ms) => {
		const text = when(ms);
		return /^\d/.test(text)
			? `on ${text}`
			: /day$/.test(text) && text.length < 10
				? text.replace(/^(Today|Yesterday)$/, (t) => t.toLowerCase())
				: text;
	};
	/** 3 days, 5 weeks, 7 months: how long since then. */
	const since = (ms) => {
		const days = Math.round((TODAY - ms) / DAY);
		if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
		if (days < 60) return `${Math.round(days / 7)} weeks`;
		if (days < 700) return `${Math.round(days / 30.4)} months`;
		return `${Math.round(days / 365)} years`;
	};
	const km = (v) =>
		v < 100 ? (Math.round(v * 10) / 10).toFixed(1) : Math.round(v).toLocaleString('en-US');
	const time = (s) =>
		`${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
	const times = (n) => (n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`);

	/* ---- the rider ---- */
	const PI = Math.PI;
	const merc = (lon, lat) => [
		lon / 360 + 0.5,
		0.5 - Math.log(Math.tan(PI / 4 + (lat * PI) / 360)) / (2 * PI)
	];
	const lonLat = (x, y) => [
		(x - 0.5) * 360,
		(360 / PI) * Math.atan(Math.exp((0.5 - y) * 2 * PI)) - 90
	];
	/** Mercator units per metre at this height on the map. */
	const perMetre = (y) => 1 / (40075017 * Math.cos((lonLat(0, y)[1] * PI) / 180));
	const unpack = (flat) => {
		const line = new Float64Array(flat.length);
		let [x, y] = [0, 0];
		for (let i = 0; i < flat.length; i += 2) {
			x += flat[i];
			y += flat[i + 1];
			[line[i], line[i + 1]] = merc(x / 1e5, y / 1e5);
		}
		return line;
	};
	const boxOf = (lines) => {
		const box = [Infinity, Infinity, -Infinity, -Infinity];
		for (const l of lines)
			for (let i = 0; i < l.length; i += 2) {
				if (l[i] < box[0]) box[0] = l[i];
				if (l[i + 1] < box[1]) box[1] = l[i + 1];
				if (l[i] > box[2]) box[2] = l[i];
				if (l[i + 1] > box[3]) box[3] = l[i + 1];
			}
		return box;
	};
	const home = merc(...HEAT.home);
	const roads = HEAT.roads.map((flat, id) => {
		const line = unpack(flat);
		let m = 0;
		for (let i = 2; i < line.length; i += 2)
			m += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
		return { id, line, box: boxOf([line]), km: m / perMetre(line[1]) / 1000 };
	});
	const [HOME, AWAY] = ['Home', 'Mallorca'];
	for (const r of roads) r.region = r.box[1] > home[1] + 0.01 ? AWAY : HOME;
	const every = HEAT.rides.map(([day, sport, name, dist, s, on], id) => ({
		id,
		day: Date.parse(day),
		year: +day.slice(0, 4),
		sport,
		name,
		km: dist,
		s,
		on,
		region: roads[on[0]].region
	}));
	const rides = state === 'full' ? every : state === 'few' ? every.slice(-4) : [];
	// The first ride on each road: what every ride added to the map.
	const first = new Map();
	for (const r of rides) {
		r.fresh = r.on.filter((id) => !first.has(id));
		for (const id of r.fresh) first.set(id, r);
		r.newKm = r.fresh.reduce((sum, id) => sum + roads[id].km, 0);
	}
	const sportWord = { ride: ['ride', 'rides'], run: ['run', 'runs'] };
	const amount = (list) =>
		['ride', 'run']
			.map((s) => [s, list.filter((r) => r.sport === s).length])
			.filter(([, n]) => n)
			.map(([s, n]) => `${n} ${sportWord[s][n === 1 ? 0 : 1]}`)
			.join(' and ') || 'Nothing';
	const newest = (list) => [...list].sort((a, b) => b.day - a.day || b.id - a.id);
	const last = rides.findLast((r) => r.sport === 'ride') ?? null;

	/** Does the line come within `reach` (mercator) of a point? */
	const gap = (line, x, y) => {
		let best = Infinity;
		for (let i = 2; i < line.length; i += 2) {
			const [ax, ay] = [line[i - 2], line[i - 1]];
			const [dx, dy] = [line[i] - ax, line[i + 1] - ay];
			const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
			best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
		}
		return best;
	};
	const roadsAt = (x, y, metres) => {
		const reach = metres * perMetre(y);
		return roads.filter(
			({ box: b, line }) =>
				x > b[0] - reach &&
				x < b[2] + reach &&
				y > b[1] - reach &&
				y < b[3] + reach &&
				gap(line, x, y) <= reach
		);
	};
	const ridesOn = (ids, list = filtered()) => {
		const on = new Set(ids);
		return newest(list.filter((r) => r.on.some((id) => on.has(id))));
	};
	const away = (x, y) => Math.hypot(x - home[0], y - home[1]) / perMetre(home[1]) / 1000;
	const places = HEAT.places.map(([name, lon, lat, rank], id) => {
		const [x, y] = merc(lon, lat);
		return { id, name, x, y, rank, region: lat < 45 ? AWAY : HOME, km: away(x, y) };
	});
	/** The roads through each place, found once. */
	const through = (p) => (p.roads ??= roadsAt(p.x, p.y, 700).map((r) => r.id));
	const visits = (p, list) => ridesOn(through(p), list);
	const COMPASS = 'north northeast east southeast south southwest west northwest'.split(' ');
	const side = (x, y) =>
		COMPASS[Math.round((Math.atan2(x - home[0], home[1] - y) / (2 * PI)) * 8 + 8) % 8];
	const nearestPlace = (x, y) =>
		places.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b));

	/* ---- the filter ---- */
	const filter = { sport: 'all', year: 0, region: HOME };
	const filtered = (region) =>
		rides.filter(
			(r) =>
				(filter.sport === 'all' || r.sport === filter.sport) &&
				(!filter.year || r.year === filter.year) &&
				(!region || r.region === region)
		);
	/** How often each road was used, by every ride in the list. */
	const count = (list = filtered()) => {
		const n = new Uint16Array(roads.length);
		for (const r of list) for (const id of r.on) n[id]++;
		return n;
	};
	const listeners = [];
	const onFilter = (fn) => listeners.push(fn);
	const setFilter = (change) => {
		const moved = change.region && change.region !== filter.region;
		Object.assign(filter, change);
		for (const b of $$('[data-filter-text]')) b.textContent = filterText();
		for (const fn of listeners) fn(moved);
	};
	const years = [...new Set(rides.map((r) => r.year))].reverse();
	const filterText = () => {
		const what = { all: '', ride: 'Rides', run: 'Runs' }[filter.sport];
		const text = [what, filter.year || ''].filter(Boolean).join(', ');
		return (
			[filter.region === HOME ? '' : filter.region, text].filter(Boolean).join(', ') || 'All years'
		);
	};
	/** The part of the map where most of the riding is: far one-off trips do not shrink it. */
	const focus = (region = filter.region, part = 0.94) => {
		const n = count(rides);
		const pts = roads
			.filter((r) => r.region === region && n[r.id])
			.map((r) => [r.line[0], r.line[1], n[r.id] * r.km]);
		if (!pts.length) return [home[0] - 5e-4, home[1] - 5e-4, home[0] + 5e-4, home[1] + 5e-4];
		const total = pts.reduce((sum, p) => sum + p[2], 0);
		const at = (axis, share) => {
			let left = total * share;
			for (const p of [...pts].sort((a, b) => a[axis] - b[axis]))
				if ((left -= p[2]) <= 0) return p[axis];
			return pts.at(-1)[axis];
		};
		const cut = (1 - (region === HOME ? part : 1)) / 2;
		return [at(0, cut), at(1, cut), at(0, 1 - cut), at(1, 1 - cut)];
	};

	/* ---- icons ---- */
	const draw = (d, size = 24) =>
		`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
	const ICONS = {
		map: '<path d="M4 17c3-9 6 3 9-5s4-6 7-7"/><circle cx="4" cy="19.5" r="1.4"/><circle cx="20.3" cy="3.8" r="1.4"/>',
		train: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/>',
		library: '<path d="M5 4v16M10 4v16M14.5 4.5 19 19.5"/>',
		coach: '<path d="m3 18 6-10 4 6 2.5-3.5L21 18z"/>',
		more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
		search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
		close: '<path d="M6 6l12 12M18 6 6 18"/>',
		plus: '<path d="M12 5v14M5 12h14"/>',
		minus: '<path d="M5 12h14"/>',
		tune: '<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/>',
		next: '<path d="m9 5 7 7-7 7"/>',
		back: '<path d="m15 5-7 7 7 7"/>',
		up: '<path d="m5 15 7-7 7 7"/>',
		play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
		pause: '<path d="M8.5 6v12M15.5 6v12" stroke-width="3.4"/>',
		ride: '<circle cx="5.8" cy="16" r="3.8"/><circle cx="18.2" cy="16" r="3.8"/><path d="m5.8 16 4-7.5h5.4l3 7.5M9.8 8.5l3 7.5 3.2-6.5M8 6h3.2"/>',
		run: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="M7 10.5 11 8l3 2.5 1 3 3.5 1M12 9l-1.5 5 3 2.5.5 4.5M10.5 14.5 8.5 18H5"/>'
	};
	const icon = (name, size) => draw(ICONS[name], size);

	/* ---- the map ---- */
	/**
	 * A canvas map. `paint(pen, map)` draws one frame; `pad()` says how much of the canvas is
	 * under cards, so a place is centred in what can be seen; `tap(x, y)` gets mercator units.
	 */
	function chart(
		canvas,
		{
			paint,
			pad = () => [0, 0, 0, 0],
			tap,
			move,
			label = 'Map of your roads',
			min = 9e4,
			max = 9e6,
			fixed
		}
	) {
		const pen = canvas.getContext('2d');
		const map = { x: home[0], y: home[1], k: 4e5, w: 0, h: 0, pen, canvas };
		let goal = null;
		let frame = 0;
		let flight = 0;
		canvas.tabIndex = 0;
		canvas.setAttribute('role', 'application');
		canvas.setAttribute('aria-label', label);
		map.at = (x, y) => [(x - map.x) * map.k + map.w / 2, (y - map.y) * map.k + map.h / 2];
		map.from = (px, py) => [(px - map.w / 2) / map.k + map.x, (py - map.h / 2) / map.k + map.y];
		map.metres = (m) => m * perMetre(map.y) * map.k;
		map.draw = () => {
			frame ||= requestAnimationFrame(() => {
				frame = 0;
				if (!map.w) return;
				const dpr = canvas.width / map.w;
				pen.setTransform(dpr, 0, 0, dpr, 0, 0);
				paint(pen, map);
			});
		};
		const viewOf = (box) => {
			const [top, right, bottom, left] = pad();
			const [w, h] = [map.w - left - right - 32, map.h - top - bottom - 32];
			const k = clamp(
				Math.min(w / (box[2] - box[0] || 1e-9), h / (box[3] - box[1] || 1e-9)),
				min,
				max * 0.3
			);
			return {
				k,
				x: (box[0] + box[2]) / 2 + (right - left) / 2 / k,
				y: (box[1] + box[3]) / 2 + (bottom - top) / 2 / k
			};
		};
		map.fit = (box, jump) => {
			goal = box;
			if (!map.w) return;
			const to = viewOf(box);
			cancelAnimationFrame(flight);
			if (jump || still) {
				Object.assign(map, to);
				return map.draw();
			}
			const from = { k: map.k, x: map.x, y: map.y };
			const t0 = performance.now();
			const step = (now) => {
				const t = clamp((now - t0) / 420, 0, 1);
				const e = 1 - (1 - t) ** 3;
				map.k = from.k * (to.k / from.k) ** e;
				// Follow the zoom, so the target does not swing past.
				const f = to.k === from.k ? e : (1 / from.k - 1 / map.k) / (1 / from.k - 1 / to.k);
				map.x = mix(from.x, to.x, f);
				map.y = mix(from.y, to.y, f);
				map.draw();
				if (t < 1) flight = requestAnimationFrame(step);
			};
			flight = requestAnimationFrame(step);
		};
		map.zoom = (by, px = map.w / 2, py = map.h / 2) => {
			cancelAnimationFrame(flight);
			goal = null;
			const [x, y] = map.from(px, py);
			map.k = clamp(map.k * by, min * 0.5, max);
			map.x = x - (px - map.w / 2) / map.k;
			map.y = y - (py - map.h / 2) / map.k;
			map.draw();
			move?.();
		};
		const pan = (dx, dy) => {
			cancelAnimationFrame(flight);
			goal = null;
			map.x -= dx / map.k;
			map.y -= dy / map.k;
			map.draw();
			move?.();
		};
		new ResizeObserver(() => {
			const box = canvas.getBoundingClientRect();
			const dpr = Math.min(2, devicePixelRatio);
			[map.w, map.h] = [box.width, box.height];
			canvas.width = Math.round(box.width * dpr);
			canvas.height = Math.round(box.height * dpr);
			if (goal) map.fit(goal, true);
			else map.draw();
		}).observe(canvas);
		if (!fixed) {
			const fingers = new Map();
			let travel = 0;
			canvas.style.touchAction = 'none';
			canvas.onpointerdown = (e) => {
				canvas.setPointerCapture(e.pointerId);
				fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
				if (fingers.size === 1) travel = 0;
			};
			canvas.onpointermove = (e) => {
				const was = fingers.get(e.pointerId);
				if (!was) return;
				const now = [e.offsetX, e.offsetY];
				const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
				if (other) {
					const span = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
					map.zoom(span(now) / span(was), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
					travel = 99;
				}
				travel += Math.hypot(now[0] - was[0], now[1] - was[1]);
				if (travel > 5) pan((now[0] - was[0]) / fingers.size, (now[1] - was[1]) / fingers.size);
				fingers.set(e.pointerId, now);
			};
			canvas.onpointerup = (e) => {
				if (fingers.delete(e.pointerId) && !fingers.size && travel <= 5)
					tap?.(...map.from(e.offsetX, e.offsetY), e.offsetX, e.offsetY);
			};
			canvas.onpointercancel = (e) => fingers.delete(e.pointerId);
			canvas.addEventListener(
				'wheel',
				(e) => {
					e.preventDefault();
					map.zoom(Math.exp(-clamp(e.deltaY, -120, 120) / 320), e.offsetX, e.offsetY);
				},
				{ passive: false }
			);
			canvas.onkeydown = (e) => {
				const step = {
					ArrowLeft: [60, 0],
					ArrowRight: [-60, 0],
					ArrowUp: [0, 60],
					ArrowDown: [0, -60]
				}[e.key];
				if (step) pan(...step);
				else if (e.key === '+' || e.key === '=') map.zoom(1.5);
				else if (e.key === '-') map.zoom(1 / 1.5);
				else if (e.key === 'Enter') tap?.(map.x, map.y, map.w / 2, map.h / 2);
				else return;
				e.preventDefault();
			};
		}
		document.fonts.ready.then(map.draw);
		return map;
	}
	const trace = (pen, map, line) => {
		const [ox, oy] = [map.w / 2 - map.x * map.k, map.h / 2 - map.y * map.k];
		pen.moveTo(line[0] * map.k + ox, line[1] * map.k + oy);
		for (let i = 2; i < line.length; i += 2)
			pen.lineTo(line[i] * map.k + ox, line[i + 1] * map.k + oy);
	};
	const inView = (map, b, room = 40) => {
		const [x0, y0] = map.at(b[0], b[1]);
		const [x1, y1] = map.at(b[2], b[3]);
		return x1 > -room && y1 > -room && x0 < map.w + room && y0 < map.h + room;
	};
	const rivers = HEAT.rivers.map(unpack).map((line) => ({ line, box: boxOf([line]) }));
	const coast = HEAT.coast.map(unpack);
	/** Land, sea and rivers, in two flat colours. */
	const ground = (pen, map, land, water, width = 4) => {
		pen.fillStyle = land;
		pen.fillRect(0, 0, map.w, map.h);
		if (map.y > home[1] + 0.01) {
			pen.fillStyle = water;
			pen.fillRect(0, 0, map.w, map.h);
			pen.fillStyle = land;
			pen.beginPath();
			for (const line of coast) trace(pen, map, line);
			pen.fill();
		}
		pen.strokeStyle = water;
		pen.lineWidth = width * clamp(map.k / 5e5, 0.6, 2.4);
		pen.lineJoin = pen.lineCap = 'round';
		pen.beginPath();
		for (const r of rivers) if (inView(map, r.box)) trace(pen, map, r.line);
		pen.stroke();
	};
	/** Draw roads in groups: `style(id)` gives [order, colour, width] or null. */
	const strokes = (pen, map, style) => {
		const groups = new Map();
		for (const r of roads) {
			if (!inView(map, r.box)) continue;
			const s = style(r.id);
			if (!s) continue;
			const key = s.join();
			(groups.get(key) ?? groups.set(key, [s, []]).get(key))[1].push(r.line);
		}
		pen.lineJoin = pen.lineCap = 'round';
		for (const [[, colour, width], lines] of [...groups.values()].sort(
			(a, b) => a[0][0] - b[0][0]
		)) {
			pen.strokeStyle = colour;
			pen.lineWidth = width;
			pen.beginPath();
			for (const line of lines) trace(pen, map, line);
			pen.stroke();
		}
	};
	const scale = (map) => clamp((map.k / 5e5) ** 0.45, 0.75, 2.6);
	/** Names of places, most visited first, never over each other or under `keep` boxes. */
	const labels = (
		pen,
		map,
		{ font, color, halo, size = 14, only, keep = [], most = 26, order }
	) => {
		// Nor under what lies on the map: buttons, titles and cards.
		const frame = map.canvas.getBoundingClientRect();
		const taken = [...keep];
		for (const el of $$(
			'.tools > *, .zoom, .says > *, .card, [data-over]',
			map.canvas.parentElement
		)) {
			const b = el.getBoundingClientRect();
			taken.push([
				b.left - frame.left - 4,
				b.top - frame.top - 4,
				b.right - frame.left + 4,
				b.bottom - frame.top + 4
			]);
		}
		const ranked = places
			.filter((p) => (!only || only(p)) && inView(map, [p.x, p.y, p.x, p.y], 0))
			.sort((a, b) => (order ? order(b) - order(a) : b.rank - a.rank || a.km - b.km));
		const far = map.k < 3e5 ? 2 : 1;
		pen.textBaseline = 'middle';
		pen.textAlign = 'center';
		pen.lineJoin = 'round';
		let n = 0;
		for (const p of ranked) {
			if (n >= most) break;
			if (!order && p.rank < far && p.km > 6) continue;
			const [x, y] = map.at(p.x, p.y);
			pen.font = `${p.rank > 1 ? 700 : 500} ${p.rank > 1 ? size + 1 : size}px ${font}`;
			const w = pen.measureText(p.name).width / 2 + 7;
			const box = [x - w, y - 13, x + w, y + 13];
			if (box[0] < 2 || box[2] > map.w - 2) continue;
			if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]))
				continue;
			taken.push(box);
			n++;
			if (halo) {
				pen.strokeStyle = halo;
				pen.lineWidth = 4;
				pen.strokeText(p.name, x, y);
			}
			pen.fillStyle = typeof color === 'function' ? color(p) : color;
			pen.fillText(p.name, x, y);
		}
	};
	/** A round marker for home. */
	const homeDot = (pen, map, fill, ring) => {
		const [x, y] = map.at(...home);
		pen.beginPath();
		pen.arc(x, y, 7, 0, 7);
		pen.fillStyle = fill;
		pen.fill();
		pen.lineWidth = 3;
		pen.strokeStyle = ring;
		pen.stroke();
		return [x - 10, y - 10, x + 10, y + 10];
	};
	/** `n` steps between colours, as rgb text. */
	const ramp = (...stops) => {
		const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
		const list = stops.map(parse);
		return (t) => {
			const f = clamp(t, 0, 1) * (list.length - 1);
			const i = Math.min(list.length - 2, Math.floor(f));
			return `rgb(${list[i].map((v, k) => Math.round(mix(v, list[i + 1][k], f - i))).join(' ')})`;
		};
	};
	/** Eight steps of use on a log scale: once, a few times, always. */
	const level = (n, most) =>
		n ? Math.round((Math.log(n) / Math.log(Math.max(most, 2))) * 7) / 7 : 0;

	/* ---- the second level ---- */
	let serial = 0;
	function sheet(title, html, ready) {
		for (const old of $$('dialog[open]')) old.close();
		const box = document.createElement('dialog');
		const id = `sheet-${++serial}`;
		box.className = 'sheet';
		box.setAttribute('aria-labelledby', id);
		box.innerHTML = `<div class="sheet-top"><h2 id="${id}" tabindex="-1">${title}</h2><button type="button" class="round" data-close aria-label="Close">${icon('close')}</button></div><div class="body">${html}</div>`;
		document.body.append(box);
		box.addEventListener('click', (e) => e.target === box && box.close());
		box.addEventListener('close', () => box.remove());
		$('[data-close]', box).onclick = () => box.close();
		box.showModal();
		$('h2', box).focus({ preventScroll: true });
		ready?.($('.body', box), box);
		return box;
	}
	const shape = (r, size = 52) => {
		const lines = r.on.map((id) => roads[id].line);
		const b = boxOf(lines);
		const k = (size - 8) / Math.max(b[2] - b[0], b[3] - b[1]);
		const [ox, oy] = [size / 2 - ((b[0] + b[2]) / 2) * k, size / 2 - ((b[1] + b[3]) / 2) * k];
		const d = lines
			.map((l) => {
				let text = '';
				const step = Math.max(2, 2 * Math.ceil(l.length / 14));
				for (let i = 0; i < l.length; i += step)
					text += `${i ? 'L' : 'M'}${(l[i] * k + ox).toFixed(1)} ${(l[i + 1] * k + oy).toFixed(1)}`;
				return `${text}L${(l.at(-2) * k + ox).toFixed(1)} ${(l.at(-1) * k + oy).toFixed(1)}`;
			})
			.join('');
		return `<svg class="shape" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
	};
	const row = (r) =>
		`<li><button type="button" class="row" data-ride="${r.id}">${shape(r)}<span><strong>${esc(r.name)}</strong><small>${when(r.day)}</small></span><b>${km(r.km)} km</b></button></li>`;
	const rows = (list, most = 30) =>
		list.length
			? `<ul class="rows">${list.slice(0, most).map(row).join('')}</ul>${list.length > most ? `<button type="button" class="go quiet" data-rest>Show ${list.length - most} more</button>` : ''}`
			: '<p class="none">Nothing here.</p>';
	const fill = (body, html, list) => {
		body.innerHTML = html + rows(list);
		const rest = $('[data-rest]', body);
		if (rest) rest.onclick = () => fill(body, html, { length: list.length, slice: () => list });
	};
	const styleOf = (name) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	function openRide(id) {
		const r = rides[id - (rides[0]?.id ?? 0)] ?? rides.find((x) => x.id === id);
		sheet(
			esc(r.name),
			`<p class="where">${when(r.day)}</p><canvas class="small-map"></canvas><dl class="facts"><div><dt>Distance</dt><dd>${km(r.km)} km</dd></div><div><dt>Time</dt><dd>${time(r.s)}</dd></div><div><dt>New roads</dt><dd>${r.newKm < 0.05 ? 'None' : `${km(r.newKm)} km`}</dd></div></dl><button type="button" class="go">Open activity</button>`,
			(body) => {
				const n = count(rides);
				const fresh = new Set(r.fresh);
				const on = new Set(r.on);
				const map = chart($('canvas', body), {
					label: `Route of ${r.name}`,
					paint: (pen) => {
						ground(pen, map, '#f2f4f5', '#d3e2e9');
						strokes(pen, map, (id) =>
							on.has(id)
								? [2, fresh.has(id) ? '#d6402b' : '#15191d', 3.5]
								: n[id]
									? [1, '#c9d0d5', 1.5]
									: null
						);
					}
				});
				map.fit(boxOf(r.on.map((k) => roads[k].line)), true);
				$('.go', body).onclick = () => toast('Opens the activity page');
			}
		);
	}
	/** Everything that ever passed here: a place, or a point on a road. */
	const passes = (name, list) =>
		sheet(esc(name), '', (body) =>
			fill(
				body,
				list.length
					? `<div class="duo"><div><span>Been here</span><b>${times(list.length)}</b></div><div><span>Last time</span><b>${when(list[0].day)}</b></div></div>`
					: '',
				list
			)
		);
	const openPlace = (p) => passes(p.name, visits(p));
	const plain = (text) =>
		text
			.normalize('NFD')
			.replace(/[\u0300-\u036f’']/g, '')
			.toLowerCase();
	function openSearch(choose = openPlace) {
		sheet(
			'Search',
			`<label class="search">${icon('search', 22)}<span class="sr">Place or ride</span><input type="search" placeholder="Place or ride" autocomplete="off" /></label><div class="found"></div>`,
			(body, box) => {
				const show = () => {
					const text = plain($('input', body).value.trim());
					const near = text
						? places
								.filter((p) => plain(p.name).includes(text))
								.sort(
									(a, b) =>
										plain(b.name).startsWith(text) - plain(a.name).startsWith(text) || a.km - b.km
								)
								.slice(0, 5)
						: [];
					const list = newest(rides).filter((r) => !text || plain(r.name).includes(text));
					$('.found', body).innerHTML =
						(near.length
							? `<ul class="rows">${near
									.map((p) => {
										const v = visits(p, rides);
										return `<li><button type="button" class="row flat" data-place="${p.id}"><span><strong>${esc(p.name)}</strong><small>${v.length ? `Last time ${whenIn(v[0].day)}` : `${Math.round(p.km)} km away`}</small></span><b>${v.length ? times(v.length) : 'Never'}</b></button></li>`;
									})
									.join('')}</ul>`
							: '') +
						(list.length
							? `<h3>${text ? 'Rides and runs' : 'Latest'}</h3><ul class="rows">${list.slice(0, 12).map(row).join('')}</ul>`
							: near.length
								? ''
								: '<p class="none">Nothing found.</p>');
				};
				$('input', body).oninput = show;
				body.addEventListener('click', (e) => {
					const hit = e.target.closest('[data-place]');
					if (!hit) return;
					box.close();
					choose(places[+hit.dataset.place]);
				});
				show();
				$('input', body).focus();
			}
		);
	}
	function openFilter() {
		const choice = (key, list) =>
			`<div class="seg" role="group" aria-label="${key}">${list
				.map(
					([v, t]) =>
						`<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(filter[key]) === String(v)}">${t}</button>`
				)
				.join('')}</div>`;
		sheet(
			'Show',
			choice('sport', [
				['all', 'All'],
				['ride', 'Rides'],
				['run', 'Runs']
			]) +
				choice('year', [[0, 'All years'], ...years.map((y) => [y, y])]) +
				(rides.some((r) => r.region === AWAY)
					? choice('region', [
							[HOME, HOME],
							[AWAY, AWAY]
						])
					: '') +
				'<button type="button" class="go" data-done>Show map</button>',
			(body, box) => {
				body.addEventListener('click', (e) => {
					const b = e.target.closest('[data-set]');
					if (e.target.closest('[data-done]')) return box.close();
					if (!b) return;
					const { set, v } = b.dataset;
					for (const o of $$(`[data-set="${set}"]`, body)) o.ariaPressed = String(o === b);
					setFilter({ [set]: set === 'year' ? +v : v });
				});
			}
		);
	}
	function toast(text) {
		$('.toast')?.remove();
		const box = document.createElement('p');
		box.className = 'toast';
		box.role = 'status';
		box.textContent = text;
		($$('dialog[open]').at(-1) ?? document.body).append(box);
		setTimeout(() => box.remove(), 2200);
	}
	/** Search and the filter, the same two on every page. */
	const tools = (extra = '') =>
		`<div class="tools"><button type="button" class="round" data-search aria-label="Search">${icon('search')}</button><button type="button" class="pill" data-filter>${icon('tune', 20)}<span data-filter-text>${filterText()}</span></button>${extra}</div>`;
	const zoomer = `<div class="zoom"><button type="button" class="round" data-zoom="1.6" aria-label="Zoom in">${icon('plus')}</button><button type="button" class="round" data-zoom="0.625" aria-label="Zoom out">${icon('minus')}</button></div>`;
	const useZoom = (map) => {
		for (const b of $$('[data-zoom]')) b.onclick = () => map.zoom(+b.dataset.zoom);
	};
	/** What a rider without any ride sees. */
	const empty = (title = 'Your map starts with one ride') => {
		$('main').innerHTML =
			`<div class="empty"><h1>${title}</h1><button type="button" class="go">Import rides</button><button type="button" class="go quiet">Go outside</button></div>`;
	};
	document.addEventListener('click', (e) => {
		const ride = e.target.closest('[data-ride]');
		if (ride) openRide(+ride.dataset.ride);
		else if (e.target.closest('[data-search]')) openSearch(H.choose);
		else if (e.target.closest('[data-filter]')) openFilter();
	});
	document.addEventListener('DOMContentLoaded', () =>
		document.body.insertAdjacentHTML(
			'beforeend',
			`<nav class="app-nav" aria-label="Main">${[
				['Map', 'map'],
				['Train', 'train'],
				['Library', 'library'],
				['Coach', 'coach'],
				['More', 'more']
			]
				.map(([t, i], n) => `<span ${n ? '' : 'data-here'}>${icon(i)}${t}</span>`)
				.join('')}</nav>`
		)
	);
	return {
		state,
		still,
		$,
		$$,
		clamp,
		mix,
		esc,
		DAY,
		TODAY,
		MONTHS,
		date,
		when,
		whenIn,
		since,
		km,
		time,
		times,
		merc,
		lonLat,
		perMetre,
		home,
		roads,
		rides,
		first,
		last,
		places,
		through,
		visits,
		side,
		COMPASS,
		away,
		roadsAt,
		ridesOn,
		nearestPlace,
		amount,
		newest,
		boxOf,
		gap,
		filter,
		filtered,
		count,
		onFilter,
		setFilter,
		years,
		filterText,
		focus,
		icon,
		chart,
		trace,
		inView,
		ground,
		strokes,
		scale,
		labels,
		homeDot,
		ramp,
		level,
		sheet,
		shape,
		row,
		rows,
		openRide,
		openPlace,
		openSearch,
		passes,
		tools,
		zoomer,
		useZoom,
		empty,
		toast,
		styleOf,
		HOME,
		AWAY,
		choose: undefined
	};
})();
