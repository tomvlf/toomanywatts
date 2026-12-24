// SPDX-License-Identifier: Apache-2.0
// Shared by the ten climb page prototypes: 50 real climbs (data.js), one sample rider with three
// years of ascents on them, a time estimate from power and weight, and the second level: one
// climb, search and the full list. Options in the address: ?state=full|few|new.
globalThis.C = (() => {
	const ask = new URLSearchParams(location.search);
	const state = ['few', 'new'].includes(ask.get('state')) ? ask.get('state') : 'full';
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const $ = (selector, root = document) => root.querySelector(selector);
	const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const mix = (a, b, t) => a + (b - a) * t;
	const n1 = (v) => Math.round(v * 10) / 10;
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
	const date = (ms) => {
		const d = new Date(ms);
		const year = d.getUTCFullYear();
		return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year === 2026 ? '' : ` ${year}`}`;
	};
	const ago = (ms) => {
		const days = Math.round((TODAY - ms) / DAY);
		if (days < 2) return days ? 'Yesterday' : 'Today';
		return days < 14 ? `${days} days ago` : date(ms);
	};
	const two = (v) => String(v).padStart(2, '0');
	const clock = (s) => {
		if (s === null || s === undefined) return '--';
		s = Math.round(s);
		const h = Math.floor(s / 3600);
		return h
			? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
			: `${Math.floor(s / 60)}:${two(s % 60)}`;
	};
	const metres = (v) => Math.round(v).toLocaleString('en-US');
	const length = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
	const pct = (v) => `${v.toFixed(1)}%`;

	/* ---- the rider ---- */
	const KG = 82; // rider and bike
	let seed = 11;
	const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	const FTP = [
		['2024-01-01', 226],
		['2024-07-15', 244],
		['2024-12-15', 232],
		['2025-06-20', 253],
		['2025-12-10', 240],
		['2026-07-05', 266],
		['2026-10-20', 249],
		['2026-12-24', 263]
	].map(([d, w]) => [Date.parse(d), w]);
	const ftp = (ms) => {
		let k = 1;
		while (k < FTP.length - 1 && FTP[k][0] < ms) k++;
		const [[a, p], [b, q]] = [FTP[k - 1], FTP[k]];
		return mix(p, q, clamp((ms - a) / (b - a), 0, 1));
	};
	/** Best watts for `s` seconds: a two-part power model, fading beyond 20 minutes. */
	const hold = (s, w) =>
		(w + 19000 / (Math.min(s, 1200) + 19000 / (900 - w))) * (Math.max(s, 1200) / 1200) ** -0.06;
	/** Metres per second at `watts` on a slope (0.08 is 8%). */
	const speed = (watts, slope, rough) => {
		const drag = KG * 9.81 * (slope + (rough ? 0.013 : 0.005));
		let [a, b] = [0.5, 14];
		for (let k = 0; k < 22; k++) {
			const v = (a + b) / 2;
			if (v * drag + 0.19 * v ** 3 < watts * 0.97) a = v;
			else b = v;
		}
		return a;
	};
	/** Seconds from the foot to each of the 61 profile points. */
	const splits = (c, watts, pace = () => 1) => {
		const step = c.m / 60;
		const out = [0];
		for (let i = 1; i < 61; i++)
			out.push(
				out[i - 1] + step / speed(watts * pace(i / 60), (c.up[i] - c.up[i - 1]) / step, c.cobbles)
			);
		return out;
	};
	const ascent = (c, w, effort, pace) => {
		let t = c.m / 4;
		let list;
		for (let k = 0; k < 4; k++) {
			list = splits(c, hold(t, w) * effort, pace);
			t = list.at(-1);
		}
		return { s: Math.round(t), w: Math.round(hold(t, w) * effort), splits: list };
	};

	const REGIONS = {
		flanders: 'Flemish Ardennes',
		ardennes: 'Ardennes',
		limburg: 'Limburg',
		vosges: 'Vosges',
		alps: 'French Alps',
		pyrenees: 'Pyrenees',
		italy: 'Italy',
		spain: 'Spain'
	};
	/** Times ridden, first and last day, best effort (1 is all out). */
	const RIDDEN = {
		'oude-kwaremont': [14, '2024-03-10', '2026-12-20', 0.97],
		paterberg: [12, '2024-03-10', '2026-12-20', 0.98],
		koppenberg: [9, '2024-04-14', '2026-11-08', 0.93],
		berendries: [6, '2024-05-05', '2026-10-18', 0.92],
		'muur-van-geraardsbergen-brugstraat': [5, '2024-05-05', '2026-09-13', 0.98],
		'ardennes-mur-de-huy': [3, '2024-08-17', '2026-08-22', 0.96],
		'ardennes-redoute': [4, '2024-08-18', '2026-08-23', 0.9],
		'ardennes-stockeu': [2, '2025-05-10', '2026-05-16', 0.95],
		'ardennes-rosier-north': [2, '2025-05-10', '2026-05-16', 0.86],
		'ardennes-haute-levee': [1, '2025-05-11', '2025-05-11', 0.9],
		'ardennes-wanne-west': [1, '2026-05-17', '2026-05-17', 0.88],
		'valkenburg-cauberg': [7, '2024-04-20', '2026-10-03', 0.96],
		'gulpen-voerendaal-keutenberg': [4, '2024-04-20', '2026-10-03', 0.9],
		'gulpen-voerendaal-eyserbosweg': [3, '2024-04-21', '2026-10-04', 0.94],
		'slenaken-epen-vaals-camerig-west': [2, '2025-04-19', '2026-10-04', 0.85],
		'gulpen-voerendaal-klingeleberg-oost': [5, '2025-04-19', '2026-10-04', 0.88],
		'planche-des-belles-filles': [1, '2025-07-12', '2025-07-12', 0.92],
		'col-du-grand-ballon-from-goldb': [2, '2025-07-13', '2026-07-18', 0.93],
		'alpe-dhuez-from-le-bou': [3, '2024-07-06', '2026-07-08', 0.97],
		'col-du-galibier-from-valloi': [1, '2025-07-02', '2025-07-02', 0.88],
		'mont-ventoux-from-b-doin': [2, '2024-06-22', '2026-06-20', 0.94],
		'mont-ventoux-from-malauc': [1, '2026-06-21', '2026-06-21', 0.86],
		'col-du-tourmalet-from-luz-sa': [1, '2025-08-21', '2025-08-21', 0.9],
		'passo-dello-stelvio-stilfser-joch-from-prad-a': [1, '2026-07-24', '2026-07-24', 0.92]
	};
	const FEW = ['cauberg', 'keutenberg', 'klingeleberg'];
	const loose = Object.entries(RIDDEN).map(([key, v]) => [key.replace(/[^a-z]/g, ''), v]);
	const CATEGORY = [
		[80000, 'HC'],
		[64000, 'Cat 1'],
		[32000, 'Cat 2'],
		[16000, 'Cat 3'],
		[8000, 'Cat 4']
	];
	const climbs = globalThis.CLIMBS.map((c) => {
		const id = c.id.replace(/[^a-z]/g, '');
		const avg = (c.gain / c.m) * 100;
		const plan = loose
			.filter(([key]) => id.startsWith(key) || key.startsWith(id))
			.sort(
				(a, b) => Math.abs(a[0].length - id.length) - Math.abs(b[0].length - id.length)
			)[0]?.[1];
		const on = plan && state !== 'new' && (state === 'full' || FEW.some((f) => id.includes(f)));
		const rides = [];
		if (on) {
			const [n, first, last, top] = plan;
			const [a, b] = [Date.parse(first), Date.parse(last)];
			const peak = n > 2 ? Math.floor(rand() * (n - 1)) : n - 1;
			for (let k = 0; k < n; k++) {
				let day = n === 1 ? b : a + ((b - a) * k) / (n - 1);
				// Not in the dark months, and at the weekend.
				if (k && k < n - 1) {
					const d = new Date(day + (rand() - 0.5) * 40 * DAY);
					day = d.getTime();
					const month = d.getUTCMonth();
					if (month < 2) day += (62 - month * 31) * DAY;
					day -= ((new Date(day).getUTCDay() + 1) % 7) * DAY;
				}
				const effort = k === peak ? top : top * (0.8 + rand() * 0.16);
				const lean = (rand() - 0.5) * 0.24;
				const beat = rand() * 6;
				const pace = (x) => 1 + lean * (0.5 - x) + Math.sin(x * 9 + beat) * 0.05;
				rides.push({ day: Math.round(day / DAY) * DAY, ...ascent(c, ftp(day), effort, pace) });
			}
			rides.sort((x, y) => x.day - y.day);
		}
		const best = rides.length ? rides.reduce((x, y) => (y.s < x.s ? y : x)) : null;
		const now = ascent(c, ftp(TODAY), 0.9);
		return {
			...c,
			avg,
			place: REGIONS[c.region],
			foot: c.up[0],
			top: Math.round(c.up.at(-1)),
			category: CATEGORY.find(([least]) => c.m * avg >= least)?.[1] ?? null,
			rides,
			count: rides.length,
			best,
			last: rides.at(-1) ?? null,
			now,
			/** Seconds the estimate beats the best time by; negative when it doesn't. */
			spare: best ? best.s - now.s : null
		};
	});
	const byId = new Map(climbs.map((c) => [c.id, c]));
	const ridden = climbs.filter((c) => c.count);
	const open = climbs.filter((c) => !c.count);
	const wish = new Set(
		['angliru', 'lacs-de-covadonga'].flatMap((k) =>
			climbs.filter((c) => c.id.startsWith(k)).map((c) => c.id)
		)
	);
	const names = new Map();
	const nameOf = (c) => names.get(c.id) ?? c.name;
	const fullName = (c) => `${nameOf(c)}${c.side ? ` ${c.side}` : ''}`;
	const listeners = new Set();
	const change = (fn) => listeners.add(fn);
	const tell = () => listeners.forEach((fn) => fn());

	/* ---- drawings ---- */
	const GRADES = [
		[3, '#7cc58d', 'Under 3%'],
		[6, '#f0c93d', '3 to 6%'],
		[9, '#f3932b', '6 to 9%'],
		[12, '#e2502c', '9 to 12%'],
		[16, '#ac2039', '12 to 16%'],
		[Infinity, '#571332', 'Over 16%']
	];
	const gradeColor = (g) => GRADES.find(([max]) => g < max)[1];
	const slopes = new Map();
	/** Gradient of each of the 60 pieces of a climb. */
	const grades = (c) => {
		if (!slopes.has(c.id))
			slopes.set(
				c.id,
				c.up.slice(1).map((v, i) => ((v - c.up[i]) / (c.m / 60)) * 100)
			);
		return slopes.get(c.id);
	};
	const line = (d, size = 24, width = 2) =>
		`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
	const icon = {
		search: (s = 22) =>
			line('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', s, 2.4),
		close: (s = 22) => line('<path d="M6 6l12 12M18 6 6 18"/>', s, 2.4),
		next: (s = 20) => line('<path d="m9 5 7 7-7 7"/>', s, 2.5),
		back: (s = 20) => line('<path d="m15 5-7 7 7 7"/>', s, 2.5),
		down: (s = 20) => line('<path d="m5 9 7 7 7-7"/>', s, 2.5),
		up: (s = 20) => line('<path d="m5 15 7-7 7 7"/>', s, 2.5),
		plus: (s = 22) => line('<path d="M12 5v14M5 12h14"/>', s, 2.4),
		minus: (s = 22) => line('<path d="M5 12h14"/>', s, 2.4),
		check: (s = 20) => line('<path d="m5 12.5 4.5 4.5L19 7.5"/>', s, 3),
		flag: (s = 20) => line('<path d="M6 21V4h12l-3 4 3 4H6"/>', s, 2.2),
		list: (s = 22) =>
			line('<path d="M8 6h12M8 12h12M8 18h12M3.5 6v.01M3.5 12v.01M3.5 18v.01"/>', s, 2.4),
		pen: (s = 20) => line('<path d="m4 20 1-5L16 4l4 4L9 19zM13.5 6.5l4 4"/>', s),
		play: (s = 22) =>
			`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>`,
		pause: (s = 22) =>
			`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z"/></svg>`
	};
	/** Outline of a climb in a w by h box, from its own foot to its own top. */
	const outline = (c, w, h, base = 0) =>
		c.up.map((v, i) => [
			n1((i / 60) * w),
			n1(h - base - ((v - c.foot) / (c.top - c.foot)) * (h - base - 2))
		]);
	const toPath = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
	/** The hill from the side; coloured by steepness unless a `fill` is given. */
	const profile = (c, w, h, { fill, base = Math.round(h * 0.14), edge } = {}) => {
		const points = outline(c, w, h, base);
		const line = edge
			? `<path d="${toPath(points)}" fill="none" stroke="${edge}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
			: '';
		const open = `<svg class="hill" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">`;
		if (fill)
			return `${open}<path d="${toPath(points)}L${w} ${h}L0 ${h}Z" fill="${fill}"/>${line}</svg>`;
		// Pieces of the same steepness are one shape, so no seams show.
		const g = grades(c);
		const runs = [];
		for (let i = 0; i < 60; i += 3) {
			const color = gradeColor((g[i] + g[i + 1] + g[i + 2]) / 3);
			if (runs.at(-1)?.color === color) runs.at(-1).to = i + 3;
			else runs.push({ color, from: i, to: i + 3 });
		}
		return `${open}${runs
			.map(({ color, from, to }) => {
				const part = points.slice(from, to + 1);
				const x = to === 60 ? w : part.at(-1)[0] + 0.4;
				return `<path d="${toPath(part)}L${x} ${part.at(-1)[1]}L${x} ${h}L${part[0][0]} ${h}Z" fill="${color}"/>`;
			})
			.join('')}${line}</svg>`;
	};
	/** The road from above, as points that fit a square of `size` with a margin. */
	const roadPoints = (c, size, pad = 6) => {
		const k = Math.cos((c.road[0][1] * Math.PI) / 180);
		const xs = c.road.map((p) => p[0] * k);
		const ys = c.road.map((p) => -p[1]);
		const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
		const zoom = (size - 2 * pad) / Math.max(x1 - x0, y1 - y0);
		const [dx, dy] = [(size - (x1 - x0) * zoom) / 2, (size - (y1 - y0) * zoom) / 2];
		return xs.map((x, i) => [n1((x - x0) * zoom + dx), n1((ys[i] - y0) * zoom + dy)]);
	};

	/* ---- the second level ---- */
	let sheets = 0;
	function sheet(title, html, ready, kind = '') {
		const box = document.createElement('dialog');
		const id = `sheet-${++sheets}`;
		box.className = `sheet ${kind}`;
		box.setAttribute('aria-labelledby', id);
		box.innerHTML = `<div class="sheet-top"><h2 id="${id}" tabindex="-1">${title}</h2><button type="button" class="round" data-close aria-label="Close">${icon.close()}</button></div><div class="body">${html}</div>`;
		document.body.append(box);
		box.addEventListener('click', (event) => event.target === box && box.close());
		$('[data-close]', box).onclick = () => box.close();
		box.addEventListener('close', () => box.remove());
		box.showModal();
		$('h2', box).focus({ preventScroll: true });
		ready?.($('.body', box), box);
		return box;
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
	/** Makes an element draggable over `count` steps, with arrow keys, as one slider. */
	const slide = (host, { count, get, set, label, text }) => {
		host.tabIndex = 0;
		host.setAttribute('role', 'slider');
		host.setAttribute('aria-label', label);
		host.setAttribute('aria-valuemin', 0);
		host.setAttribute('aria-valuemax', count - 1);
		host.style.touchAction = 'pan-y';
		const note = () => {
			host.setAttribute('aria-valuenow', get());
			host.setAttribute('aria-valuetext', text());
		};
		const put = (k) => (set(clamp(Math.round(k), 0, count - 1)), note());
		const move = (event) => {
			const box = host.getBoundingClientRect();
			put(((event.clientX - box.left) / box.width) * (count - 1));
		};
		host.onpointerdown = (event) => {
			host.setPointerCapture(event.pointerId);
			move(event);
		};
		host.onpointermove = (event) => event.buttons && move(event);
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
		note();
		return put;
	};

	const facts = (c) =>
		`<dl class="facts"><div><dt>Length</dt><dd>${length(c.m)}</dd></div><div><dt>Up</dt><dd>${metres(c.gain)} m</dd></div><div><dt>Average</dt><dd>${pct(c.avg)}</dd></div><div><dt>Steepest</dt><dd>${c.max}%</dd></div></dl>`;
	const times = (c) => {
		if (!c.count) return '';
		const slow = Math.max(...c.rides.map((r) => r.s));
		return `<h3>Your times</h3><ol class="times">${[...c.rides]
			.reverse()
			.map(
				(r) =>
					`<li><button type="button" data-ride><span>${date(r.day)}</span><i style="--w:${n1((r.s / slow) * 100)}%"${r === c.best ? ' class="gold"' : ''}></i><b>${clock(r.s)}</b>${r === c.best ? '<em>Best</em>' : `<small>+${clock(r.s - c.best.s)}</small>`}</button></li>`
			)
			.join('')}</ol>`;
	};
	/** What one climb needs: shape, facts, your times and what you could do today. */
	const detail = (host, c) => {
		host.innerHTML = `<p class="where">${esc([c.side, c.place].filter(Boolean).join(', '))}</p>
			<div class="scrub">${profile(c, 600, 170)}<span class="pin"></span></div>
			<p class="read" aria-hidden="true"></p>${facts(c)}
			<div class="duo"><div><span>Your best</span><b>${clock(c.best?.s)}</b></div><div><span>Today, about</span><b>${clock(c.now.s)}</b></div></div>
			<div class="acts">${
				c.unnamed
					? `<form class="naming"><label>Name<input name="name" maxlength="60" autocomplete="off" value="${names.has(c.id) ? esc(nameOf(c)) : ''}" /></label><button class="go">Save name</button></form>`
					: c.count
						? ''
						: `<button type="button" class="go" data-wish aria-pressed="${wish.has(c.id)}">${wish.has(c.id) ? `${icon.check()} On your list` : 'Want to ride'}</button>`
			}</div>${times(c)}`;
		let at = grades(c).indexOf(Math.max(...grades(c)));
		const g = grades(c);
		const draw = () => {
			const x = (at + 0.5) / 60;
			const y = (outline(c, 600, 170, 24)[at][1] / 170) * 100;
			$('.pin', host).style.cssText = `left:${x * 100}%;top:${y}%`;
			$('.read', host).innerHTML =
				`<b>${Math.max(0, g[at]).toFixed(0)}%</b><span>at ${((x * c.m) / 1000).toFixed(1)} km</span><span>${metres(c.up[at])} m high</span>`;
		};
		slide($('.scrub', host), {
			count: 60,
			get: () => at,
			set: (v) => ((at = v), draw()),
			label: 'Along the climb',
			text: () =>
				`${((at / 60) * (c.m / 1000)).toFixed(1)} km, ${g[at].toFixed(0)}%, ${metres(c.up[at])} m`
		});
		draw();
		$('[data-wish]', host)?.addEventListener('click', () => {
			if (!wish.delete(c.id)) wish.add(c.id);
			tell();
			detail(host, c);
			$('[data-wish]', host).focus();
		});
		$('.naming', host)?.addEventListener('submit', (event) => {
			event.preventDefault();
			const text = $('input', host).value.trim();
			if (!text) return $('input', host).focus();
			names.set(c.id, text);
			const title = host.closest('dialog') && $('h2', host.closest('dialog'));
			if (title) title.textContent = text;
			toast('Saved');
			tell();
		});
	};
	const openClimb = (id) => {
		const c = byId.get(id);
		return sheet(esc(nameOf(c)), '', (body) => detail(body, c));
	};

	const SORTS = {
		recent: ['Recent', (a, b) => (b.last?.day ?? 0) - (a.last?.day ?? 0) || b.gain - a.gain],
		often: ['Most ridden', (a, b) => b.count - a.count || b.gain - a.gain],
		steep: ['Steepest', (a, b) => b.avg - a.avg],
		long: ['Longest', (a, b) => b.m - a.m],
		high: ['Most metres up', (a, b) => b.gain - a.gain],
		name: ['A to Z', (a, b) => nameOf(a).localeCompare(nameOf(b))]
	};
	const sorted = (list, key) => [...list].sort(SORTS[key][1]);
	const plain = (text) =>
		text
			.normalize('NFD')
			.replace(/[\u0300-\u036f’']/g, '')
			.toLowerCase();
	const find = (text, list = climbs) => {
		const words = plain(text).split(/\s+/).filter(Boolean);
		return list.filter((c) => {
			const hay = plain(`${fullName(c)} ${c.place} ${c.category ?? ''}`);
			return words.every((w) => hay.includes(w));
		});
	};
	const row = (c, right) =>
		`<li><button type="button" class="row" data-climb="${c.id}">${profile(c, 64, 40)}<span><strong>${esc(nameOf(c))}</strong><small>${length(c.m)}, ${pct(c.avg)}${c.side ? `, ${esc(c.side)}` : ''}</small></span>${right ?? (c.best ? `<b>${clock(c.best.s)}</b>` : '')}</button></li>`;
	const empty = (text) => `<li class="none">No climb called “${esc(text)}”</li>`;
	/** Search plus the whole list; every page has a way in. */
	const openAll = ({
		tab = ridden.length ? 'yours' : 'all',
		sort = ridden.length ? 'recent' : 'high',
		focus = false
	} = {}) =>
		sheet(
			'All climbs',
			`<label class="search">${icon.search()}<span class="sr">Search climbs</span><input type="search" placeholder="Name or place" autocomplete="off" /></label>
			<div class="tools-row"><div class="seg" role="group" aria-label="Show">${[
				['yours', 'Yours'],
				['open', 'To ride'],
				['all', 'All']
			]
				.map(
					([id, name]) =>
						`<button type="button" data-tab="${id}" aria-pressed="${id === tab}">${name}</button>`
				)
				.join('')}</div><select aria-label="Order">${Object.entries(SORTS)
				.map(
					([id, [name]]) =>
						`<option value="${id}"${id === sort ? ' selected' : ''}>${name}</option>`
				)
				.join('')}</select></div><ul class="rows"></ul>`,
			(body) => {
				const input = $('input', body);
				const draw = () => {
					const pool = { yours: ridden, open, all: climbs }[tab];
					// A search looks everywhere, so a tab never hides the answer.
					const list = sorted(input.value.trim() ? find(input.value) : pool, sort);
					$('.rows', body).innerHTML =
						list.map((c) => row(c)).join('') ||
						(input.value.trim() ? empty(input.value) : '<li class="none">No climbs yet</li>');
				};
				input.oninput = draw;
				$('select', body).onchange = (event) => ((sort = event.target.value), draw());
				$$('[data-tab]', body).forEach((b) => {
					b.onclick = () => {
						tab = b.dataset.tab;
						$$('[data-tab]', body).forEach((x) => x.setAttribute('aria-pressed', x === b));
						draw();
					};
				});
				draw();
				change(() => body.isConnected && draw());
				if (focus) input.focus();
			},
			'all'
		);
	const searchButton = (label = 'Search') =>
		`<button type="button" class="round" data-search aria-label="${label}">${icon.search()}</button>`;
	document.addEventListener('click', (event) => {
		const b = event.target.closest?.('[data-climb], [data-search], [data-all], [data-ride]');
		if (!b) return;
		if (b.dataset.climb) openClimb(b.dataset.climb);
		else if ('search' in b.dataset) openAll({ focus: true });
		else if ('all' in b.dataset) openAll();
		else toast('Opens that ride');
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
		`<div class="app-nav" aria-hidden="true">${NAV.map(([name, d, tab]) => `<span class="${tab ? '' : 'wide'}${name === 'More' ? ' tab-more' : ''}"${name === 'Climbs' || name === 'More' ? ' data-here' : ''}>${line(d, 22)}${name}</span>`).join('')}</div>`
	);

	return {
		state,
		still,
		$,
		$$,
		clamp,
		mix,
		n1,
		esc,
		TODAY,
		DAY,
		date,
		ago,
		clock,
		metres,
		length,
		pct,
		climbs,
		byId,
		ridden,
		open,
		wish,
		nameOf,
		fullName,
		REGIONS,
		change,
		GRADES,
		gradeColor,
		grades,
		icon,
		line,
		outline,
		toPath,
		profile,
		roadPoints,
		sheet,
		toast,
		slide,
		facts,
		detail,
		openClimb,
		sorted,
		SORTS,
		find,
		row,
		empty,
		openAll,
		searchButton
	};
})();
