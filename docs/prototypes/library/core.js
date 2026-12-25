// SPDX-License-Identifier: Apache-2.0
// Shared by the ten workout library prototypes: the real library (data.js), workouts drawn as
// shapes, finding, the workout sheet, "Yours", the sport switch and the app's navigation.
// Options in the address: ?state=ready|offline|new, ?sport=ride|run, ?theme=light|dark.
globalThis.L = (() => {
	const ask = new URLSearchParams(location.search);
	const pick = (key, options) => (options.includes(ask.get(key)) ? ask.get(key) : options[0]);
	const state = pick('state', ['ready', 'offline', 'new']);
	if (ask.get('theme')) document.documentElement.dataset.theme = ask.get('theme');
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const $ = (selector, root = document) => root.querySelector(selector);
	const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

	/* ---- the library ---- */
	const FOCUS = [
		{ id: 'recovery', name: 'Recovery', feel: 'Very easy', color: 'var(--z1)' },
		{ id: 'endurance', name: 'Endurance', feel: 'Easy', color: 'var(--z2)' },
		{ id: 'tempo', name: 'Tempo', feel: 'Steady', color: 'var(--z3)' },
		{ id: 'sweetspot', name: 'Sweet spot', feel: 'Firm', color: 'var(--zs)' },
		{ id: 'threshold', name: 'Threshold', feel: 'Hard', color: 'var(--z4)' },
		{ id: 'vo2', name: 'VO2 max', feel: 'Very hard', color: 'var(--z5)' },
		{ id: 'anaerobic', name: 'Anaerobic', feel: 'All out', color: 'var(--z6)' },
		{ id: 'test', name: 'Fitness test', feel: 'Test', color: 'var(--z0)' }
	];
	const SHAPES = ['steady', 'long', 'mid', 'short', 'burst', 'wave', 'ladder', 'mixed', 'test'];
	const make = ([id, run, name, focus, shape, min, load, intensity, effort, count, code]) => ({
		id,
		sport: run ? 'run' : 'ride',
		name,
		focus: focus === null ? null : FOCUS[focus],
		f: focus,
		shape: SHAPES[shape],
		min,
		load,
		intensity,
		effort,
		count,
		code
	});
	const OWN = [
		[
			-1,
			0,
			'Cadence ladder',
			null,
			6,
			30,
			null,
			null,
			300,
			4,
			'300@50 300@65 300@72 300@82 300@92 300@50'
		],
		[-2, 0, 'Steady endurance', null, 0, 60, null, null, 3600, 1, '600@50 2400@68 600@50'],
		[-3, 1, 'Tempo repeats', null, 2, 35, null, null, 420, 2, '600@65 420@90 180@65 420@90 480@62']
	].map((row) => ({ ...make(row), own: true }));
	const library = state === 'offline' ? [] : LIBRARY.map(make);
	const byId = new Map([...library, ...OWN].map((item) => [item.id, item]));
	/** "3(60@90 30@50~60)" as [count, [[seconds, from %, to %]]] groups. */
	const groups = (item) =>
		(item.groups ??= (() => {
			const read = (text) => {
				const out = [];
				let i = 0;
				while (i < text.length) {
					const rest = text.slice(i);
					const open = /^(\d+)\(/.exec(rest);
					if (open) {
						let depth = 1;
						let j = i + open[0].length;
						const from = j;
						for (; depth; j++) depth += text[j] === '(' ? 1 : text[j] === ')' ? -1 : 0;
						out.push([+open[1], read(text.slice(from, j - 1))]);
						i = j + 1;
					} else {
						const one = /^(\d+)@([\d.]+)(?:~([\d.]+))?/.exec(rest);
						out.push([+one[1], +one[2], +(one[3] ?? one[2])]);
						i += one[0].length + 1;
					}
				}
				return out;
			};
			return read(item.code);
		})());
	const isSet = (part) => Array.isArray(part[1]);
	const flat = (parts) =>
		parts.flatMap((part) =>
			isSet(part) ? Array.from({ length: part[0] }, () => flat(part[1])).flat() : [part]
		);
	const steps = (item) => (item.steps ??= flat(groups(item)));

	/* ---- words ---- */
	const hm = (m) =>
		m < 60
			? `${m} min`
			: `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
	const clock = (s) =>
		s < 60
			? `${s} s`
			: s % 60
				? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`
				: hm(s / 60);
	const count = (n) => n.toLocaleString('en-GB');
	const esc = (text) =>
		String(text).replace(
			/[&<>"]/g,
			(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
		);
	const focusName = (item) => item.focus?.name ?? 'Your workout';
	const full = (item) => `${item.name}, ${focusName(item)}, ${hm(item.min)}`;

	/* ---- a workout as a shape: minutes across, effort up, one scale for all ---- */
	const lift = (p) => (p <= 120 ? (p / 120) * 0.8 : 0.8 + 0.2 * Math.min(1, (p - 120) / 100));
	const zone = (p) =>
		p < 56
			? 'z1'
			: p < 76
				? 'z2'
				: p < 84
					? 'z3'
					: p < 95
						? 'zs'
						: p < 106
							? 'z4'
							: p < 121
								? 'z5'
								: p < 151
									? 'z6'
									: 'z7';
	const n1 = (v) => Math.round(v * 10) / 10;
	/** Outlines per zone: { z2: 'M…' }. */
	const outlines = (item, w, h, gap = 0) => {
		const list = steps(item);
		const total = list.reduce((sum, s) => sum + s[0], 0);
		const out = {};
		let x = 0;
		for (const [s, from, to] of list) {
			const a = (x / total) * w;
			x += s;
			const end = (x / total) * w;
			const b = end - a > gap * 3 ? end - gap : end;
			const key = zone(Math.max(from, to) * 0.5 + ((from + to) / 2) * 0.5);
			out[key] =
				`${out[key] ?? ''}M${n1(a)} ${h}V${n1(h - lift(from) * h)}L${n1(b)} ${n1(h - lift(to) * h)}V${h}z`;
		}
		return out;
	};
	/** Options: w, h (drawing box), mono (one colour), gap (px between steps), cls. */
	const shape = (item, { w = 200, h = 60, mono, gap = 0, cls = 'shape' } = {}) => {
		const parts = outlines(item, w, h, gap);
		const paths = mono
			? `<path d="${Object.values(parts).join('')}" fill="${mono}"/>`
			: Object.entries(parts)
					.map(([key, d]) => `<path d="${d}" fill="var(--${key})"/>`)
					.join('');
		return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
	};
	/** `n` evenly spaced efforts (share of threshold) along the workout. */
	const sample = (item, n) => {
		const list = steps(item);
		const total = list.reduce((sum, s) => sum + s[0], 0);
		const out = new Float32Array(n);
		let i = 0;
		let start = 0;
		for (let k = 0; k < n; k++) {
			const t = ((k + 0.5) / n) * total;
			while (i < list.length - 1 && t > start + list[i][0]) start += list[i++][0];
			const [s, from, to] = list[i];
			out[k] = from + (to - from) * Math.min(1, (t - start) / s);
		}
		return out;
	};

	/* ---- finding ---- */
	let sport = pick('sport', ['ride', 'run']);
	const listeners = [];
	const all = () => library.filter((item) => item.sport === sport);
	/** Sets that leave most of the ride empty, or run to twenty repeats, are rarely what you want. */
	const thin = (item) => {
		const share = (item.effort * item.count) / (item.min * 60);
		if (item.shape === 'burst') return Math.max(0, 0.16 - share) * 300;
		if (!['long', 'mid', 'short'].includes(item.shape)) return 0;
		return Math.max(0, 0.42 - share) * 160 + Math.max(0, item.count - 6) * 6;
	};
	/** Plain workouts first: fewer different steps, then the closest length. */
	const plain = (item) =>
		item.code.length +
		(item.shape === 'mixed' ? 40 : 0) +
		(item.count === 1 && item.shape !== 'steady' ? 26 : 0) +
		(item.effort % 60 && item.effort > 60 ? 24 : 0) +
		(item.min % 5 ? 4 : 0) +
		thin(item);
	const find = ({ focus, min = 0, max = 999, shapes, near } = {}) => {
		const list = all().filter(
			(item) =>
				(!focus || focus.includes(item.focus.id)) &&
				item.min >= min &&
				item.min <= max &&
				(!shapes || shapes.includes(item.shape))
		);
		const score = (item) => plain(item) + (near ? Math.abs(item.min - near) * 6 : 0);
		return list.sort((a, b) => score(a) - score(b) || a.id - b.id);
	};
	/** At most one of each name, so a short list shows different workouts. */
	const varied = (list, n) => {
		const seen = new Set();
		const out = [];
		for (const item of list) {
			const key = `${item.name}${item.f}`;
			if (seen.has(key)) continue;
			seen.add(key);
			if (out.push(item) === n) break;
		}
		return out;
	};
	/** Drops twins: the same name, effort and minutes. */
	const distinct = (list) => {
		const seen = new Set();
		return list.filter((item) => {
			const key = `${item.name}/${item.f}/${item.min}`;
			return !seen.has(key) && seen.add(key);
		});
	};
	/** One of each kind of effort in turn, so a mixed list looks mixed. */
	const mix = (list) => {
		const lanes = FOCUS.map((_, f) => list.filter((item) => item.f === f)).filter(
			(lane) => lane.length
		);
		const order = [3, 1, 4, 2, 5, 0, 6, 7];
		lanes.sort((a, b) => order.indexOf(a[0].f) - order.indexOf(b[0].f));
		const longest = Math.max(0, ...lanes.map((lane) => lane.length));
		return Array.from({ length: longest }, (_, i) =>
			lanes.map((lane) => lane[i]).filter(Boolean)
		).flat();
	};
	const bucket = (item) =>
		item.shape === 'burst'
			? item.effort < 25
				? 15
				: item.effort < 50
					? 30
					: 60
			: item.shape === 'steady'
				? 0
				: item.shape === 'long'
					? Math.min(30, Math.round(item.effort / 300) * 5)
					: Math.round(item.effort / 60);
	const familyKey = (item) =>
		`${item.sport}/${item.f}/${item.shape}/${['wave', 'ladder', 'mixed', 'test'].includes(item.shape) ? '' : bucket(item)}`;
	let families;
	const family = (item) => {
		if (!families) {
			families = new Map();
			for (const one of library) {
				const key = familyKey(one);
				families.set(key, [...(families.get(key) ?? []), one]);
			}
		}
		return families.get(familyKey(item)) ?? [item];
	};
	const LENGTHS = [20, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240];
	/** The same kind of workout in other lengths: one per standard length, shortest first. */
	const sizes = (item) => {
		const picks = new Map();
		for (const one of family(item)) {
			const length = LENGTHS.reduce((a, b) =>
				Math.abs(b - one.min) < Math.abs(a - one.min) ? b : a
			);
			if (Math.abs(length - one.min) > 7) continue;
			const score = plain(one) + Math.abs(length - one.min) * 5;
			const now = picks.get(length);
			if (!now || score < now.score) picks.set(length, { score, one });
		}
		return [...picks]
			.sort((a, b) => a[0] - b[0])
			.map(([length, { one }]) => ({ length, item: one }));
	};

	/* ---- yours: recent, saved and made by you (a sample) ---- */
	const near = (focus, min, name) => {
		const list = library.filter((i) => i.sport === 'ride' && i.focus.id === focus);
		const score = (i) =>
			Math.abs(i.min - min) * 4 + (name && i.name !== name ? 300 : 0) + i.code.length / 4;
		return list.reduce((a, b) => (score(b) < score(a) ? b : a), list[0]);
	};
	const sampled = state === 'ready';
	const today = library.length ? near('sweetspot', 60, '3 × 12 min') : null;
	const recent = sampled
		? [
				['Tuesday', near('endurance', 60, 'Steady')],
				['Saturday', near('endurance', 150, 'Steady')],
				['Thursday', near('vo2', 60, '5 × 4 min')],
				['28 January', near('threshold', 65, '2 × 20 min')],
				['26 January', near('recovery', 30, 'Steady')]
			].map(([when, item]) => ({ when, item }))
		: [];
	const saved = new Set(
		sampled
			? [
					near('sweetspot', 60, '3 × 15 min').id,
					near('vo2', 45, '10 × 1 min').id,
					near('threshold', 60, '4 × 8 min').id
				]
			: []
	);
	const own = () => OWN.filter((item) => item.sport === sport);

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
		mark: (s = 22, full = false) =>
			`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="${full ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16.5l-6-4.5-6 4.5z"/></svg>`,
		plus: (s = 22) => line('<path d="M12 5v14M5 12h14"/>', s, 2.4),
		close: (s = 22) => line('<path d="M6 6l12 12M18 6 6 18"/>', s, 2.4),
		search: (s = 22) => line('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>', s, 2.4),
		next: (s = 20) => line('<path d="m9 5 7 7-7 7"/>', s, 2.5),
		back: (s = 20) => line('<path d="m15 5-7 7 7 7"/>', s, 2.5),
		up: (s = 20) => line('<path d="m5 15 7-7 7 7"/>', s, 2.5),
		down: (s = 20) => line('<path d="m5 9 7 7 7-7"/>', s, 2.5),
		mix: (s = 20) =>
			line(
				'<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.6 0 2.7-1 3.6-2.4M13.5 9.3C14.4 8 15.4 7 17 7h3M17.5 4 20.5 7l-3 3M17.5 14l3 3-3 3"/>',
				s
			),
		filter: (s = 20) =>
			line(
				'<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/>',
				s
			),
		check: (s = 18) => line('<path d="m5 12.5 4.5 4.5L19 7.5"/>', s, 3),
		play: (s = 18) =>
			`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>`
	};

	/* ---- the second level ---- */
	function sheet(title, html, ready) {
		const box = document.createElement('dialog');
		box.className = 'sheet';
		box.setAttribute('aria-labelledby', 'sheet-title');
		box.innerHTML = `<div class="sheet-top"><h2 id="sheet-title" tabindex="-1">${esc(title)}</h2><button type="button" class="round" data-close aria-label="Close">${icon.close()}</button></div>${html}`;
		document.body.append(box);
		box.addEventListener('click', (event) => event.target === box && box.close());
		$('[data-close]', box).onclick = () => box.close();
		box.addEventListener('close', () => box.remove());
		box.showModal();
		$('h2', box).focus({ preventScroll: true });
		ready?.(box);
		return box;
	}
	function toast(text) {
		$('.toast')?.remove();
		const box = document.createElement('p');
		box.className = 'toast';
		box.role = 'status';
		box.textContent = text;
		($$('dialog[open]').at(-1) ?? document.body).append(box);
		setTimeout(() => box.remove(), 2400);
	}
	const start = () => toast('Opens the ride screen');
	const create = () => toast('Opens the editor');
	// A sample rider: threshold 250 W, 4:30 per km.
	const target = (item, from, to) => {
		const pace = (p) => {
			const s = Math.round(270 / (p / 100));
			return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
		};
		const say = item.sport === 'run' ? pace : (p) => Math.round(p * 2.5);
		const unit = item.sport === 'run' ? '/km' : 'W';
		return from === to ? `${say(from)} ${unit}` : `${say(from)} to ${say(to)} ${unit}`;
	};
	const stepRow = (item, [s, from, to]) =>
		`<li style="--c:var(--${zone((from + to) / 2)})"><i></i><span>${clock(s)}</span><span>${target(item, from, to)}</span></li>`;
	const stepRows = (item, parts = groups(item)) =>
		parts
			.map((part) =>
				isSet(part)
					? `<li class="set"><b>${part[0]} ×</b><ul>${stepRows(item, part[1])}</ul></li>`
					: stepRow(item, part)
			)
			.join('');
	const DAYS = ['Today', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'];
	const LONG = ['today', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'];
	/** The workout itself: shape, facts, steps, other lengths, start, plan and save. */
	function open(item) {
		const body = (it) => {
			const others = it.own ? [] : sizes(it);
			return `<p class="kind"><i style="background:${it.focus?.color ?? 'var(--muted)'}"></i>${focusName(it)}</p>
				<div class="profile">${shape(it, { w: 600, h: 150, gap: 1.5 })}<span style="bottom:${lift(100) * 100}%"></span></div>
				<dl class="facts"><div><dt>Time</dt><dd>${hm(it.min)}</dd></div><div><dt>Load</dt><dd>${it.load ?? '--'}</dd></div><div><dt>Intensity</dt><dd>${it.intensity === null ? '--' : `${it.intensity}%`}</dd></div></dl>
				${others.length > 1 ? `<div class="sizes" role="group" aria-label="Other lengths">${others.map((o) => `<button type="button" data-id="${o.item.id}" aria-pressed="${o.item.id === it.id || (Math.abs(o.length - it.min) < 8 && !others.some((x) => x.item.id === it.id))}">${hm(o.length)}</button>`).join('')}</div>` : ''}
				<ul class="steps">${stepRows(it)}</ul>
				<div class="do"><button type="button" class="go" data-start>${icon.play()}Start</button><button type="button" class="go quiet" data-plan aria-expanded="false">Plan</button><button type="button" class="go quiet mark" data-save aria-pressed="${saved.has(it.id)}" aria-label="Save">${icon.mark(22, saved.has(it.id))}</button></div>
				<div class="days" hidden role="group" aria-label="Plan on">${DAYS.map((d, i) => `<button type="button" data-day="${i}">${d}</button>`).join('')}</div>`;
		};
		return sheet(item.name, `<div class="body">${body(item)}</div>`, (box) => {
			const show = (it) => {
				$('h2', box).textContent = it.name;
				$('.body', box).innerHTML = body(it);
				$('[data-start]', box).onclick = start;
				const plan = $('[data-plan]', box);
				plan.onclick = () => {
					const days = $('.days', box);
					days.hidden = !days.hidden;
					plan.setAttribute('aria-expanded', !days.hidden);
					days.scrollIntoView({ block: 'nearest' });
				};
				$$('[data-day]', box).forEach((b) => {
					b.onclick = () => {
						$('.days', box).hidden = true;
						plan.setAttribute('aria-expanded', false);
						toast(`Planned for ${LONG[b.dataset.day]}`);
					};
				});
				const mark = $('[data-save]', box);
				mark.onclick = () => {
					if (!saved.delete(it.id)) saved.add(it.id);
					mark.setAttribute('aria-pressed', saved.has(it.id));
					mark.innerHTML = icon.mark(22, saved.has(it.id));
					toast(saved.has(it.id) ? 'Saved' : 'Removed');
					listeners.forEach((fn) => fn('saved'));
				};
				$$('.sizes button', box).forEach((b) => {
					b.onclick = () => {
						show(byId.get(+b.dataset.id));
						$(`.sizes [data-id="${b.dataset.id}"]`, box)?.focus({ preventScroll: true });
					};
				});
			};
			show(item);
		});
	}
	const row = (item, note) =>
		`<li><button type="button" class="row" data-open="${item.id}">${shape(item, { w: 96, h: 44 })}<span><b>${esc(item.name)}</b><small>${note ?? focusName(item)}</small></span><em>${hm(item.min)}</em></button></li>`;
	/** Rows for the workouts you know: ridden lately, saved, made by you. */
	const yoursHtml = () => {
		const part = (title, rows) =>
			rows.length ? `<h3>${title}</h3><ul class="rows">${rows.join('')}</ul>` : '';
		const mine = (item) => item?.sport === sport;
		return (
			part(
				'Recent',
				recent
					.filter((r) => mine(r.item))
					.map((r) => row(r.item, `${focusName(r.item)}, ${r.when}`))
			) +
			part(
				'Saved',
				[...saved]
					.map((id) => byId.get(id))
					.filter(mine)
					.map((item) => row(item))
			) +
			part(
				'Made by you',
				own().map((item) => row(item))
			)
		);
	};
	const yours = () =>
		sheet(
			'Yours',
			`${yoursHtml()}<button type="button" class="go quiet" data-create>${icon.plus()}Create workout</button>`,
			(box) => {
				wire(box);
			}
		);
	/** Buttons with data-open, data-start, data-yours and data-create work anywhere. */
	const wire = (root = document) => {
		root.addEventListener('click', (event) => {
			const button = event.target.closest?.('[data-open], [data-go], [data-yours], [data-create]');
			if (!button || !root.contains(button)) return;
			if (root === document && button.closest('dialog.sheet')) return;
			if (button.dataset.open) open(byId.get(+button.dataset.open));
			else if ('go' in button.dataset) start();
			else if ('yours' in button.dataset) yours();
			else create();
		});
	};
	wire();

	/* ---- what every page carries: sport, yours, create ---- */
	const tools = (inside) =>
		inside
			? `<div class="tools"><button type="button" class="round" data-yours aria-label="Yours">${icon.mark()}</button></div>`
			: `<div class="tools"><div class="sport" role="group" aria-label="Sport">${['ride', 'run'].map((id) => `<button type="button" data-sport="${id}" aria-pressed="${sport === id}" aria-label="${id === 'ride' ? 'Rides' : 'Runs'}">${icon[id](22)}</button>`).join('')}</div><button type="button" class="round" data-yours aria-label="Yours">${icon.mark()}</button><button type="button" class="round" data-create aria-label="Create workout">${icon.plus()}</button></div>`;
	document.addEventListener('click', (event) => {
		const button = event.target.closest?.('[data-sport]');
		if (!button || button.dataset.sport === sport) return;
		sport = button.dataset.sport;
		$$('[data-sport]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sport === sport));
		listeners.forEach((fn) => fn('sport'));
	});
	const change = (fn) => listeners.push(fn);

	/** Draws a long list a page at a time while it scrolls into view. */
	const lazy = (host, items, draw, page = 24) => {
		let at = 0;
		host.replaceChildren();
		host.watch?.disconnect();
		const end = document.createElement('li');
		end.className = 'end';
		const more = () => {
			end.insertAdjacentHTML(
				'beforebegin',
				items
					.slice(at, (at += page))
					.map(draw)
					.join('')
			);
			if (at >= items.length) {
				host.watch.disconnect();
				end.remove();
			}
		};
		host.append(end);
		host.watch = new IntersectionObserver((e) => e[0].isIntersecting && more(), {
			rootMargin: '600px'
		});
		more();
		if (at < items.length) host.watch.observe(end);
	};

	/* ---- the app's navigation ---- */
	const NAV = [
		['Home', '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>', 1],
		['Train', '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', 1],
		['Library', '<path d="M5 4v16M9 4v16M13 5l5 15"/>', 1],
		['Coach', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>', 1],
		['Calendar', '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', 0],
		['Activities', '<path d="M3 12h4l3-8 4 16 3-8h4"/>', 1],
		['More', '<path d="M5 12v.01M12 12v.01M19 12v.01" stroke-width="3.5"/>', 1]
	];
	document.body.insertAdjacentHTML(
		'beforeend',
		`<div class="app-nav" aria-hidden="true">${NAV.map(([name, d, tab]) => `<span${tab ? '' : ' class="wide"'}${name === 'Library' ? ' aria-current="page"' : ''}>${line(d, 22)}${name}</span>`).join('')}</div>`
	);

	/** Without the library every page shows the same thing: what still works. */
	const offline = () => {
		if (state !== 'offline') return false;
		const main = $('main');
		const draw = () => {
			main.className = 'offline';
			main.innerHTML = `<header class="top"><h1>Library</h1>${tools()}</header><p class="note" role="status">Offline. The library is not on this device yet.</p><h3>Made by you</h3><ul class="rows">${own()
				.map((item) => row(item))
				.join('')}</ul>`;
		};
		draw();
		change(draw);
		return true;
	};

	return {
		state,
		still,
		$,
		$$,
		FOCUS,
		all,
		find,
		varied,
		distinct,
		mix,
		plain,
		family,
		sizes,
		byId,
		steps,
		groups,
		hm,
		clock,
		count,
		esc,
		focusName,
		full,
		lift,
		zone,
		outlines,
		shape,
		sample,
		today,
		recent,
		saved,
		own,
		icon,
		sheet,
		toast,
		start,
		open,
		row,
		yours,
		yoursHtml,
		tools,
		wire,
		change,
		lazy,
		offline,
		sport: () => sport
	};
})();
