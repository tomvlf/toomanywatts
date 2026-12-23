// SPDX-License-Identifier: Apache-2.0
// Shared kit for the activity-page prototypes: one cursor and one selection that every chart,
// map and number follows, a Canvas 2D chart, a map drawn from the ride's own elevation (no
// tiles, no network), and the shell that switches prototypes. Prototype code, not app code.
(() => {
	const T = (window.T = { list: [], a: null, cursor: null, range: null, picked: null });
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	T.clamp = clamp;
	T.reduced = () => reduced.matches;

	/* ---------- state ---------- */
	let subs = [];
	let cleanup = [];
	let queued = false;
	T.on = (fn) => {
		subs.push(fn);
		fn();
	};
	T.off = (fn) => cleanup.push(fn);
	T.emit = () => {
		if (queued) return;
		queued = true;
		requestAnimationFrame(() => {
			queued = false;
			for (const fn of subs) fn();
		});
	};
	T.setCursor = (t) => {
		const next = t === null ? null : clamp(Math.round(t), 0, T.a.n - 1);
		if (next === T.cursor) return;
		T.cursor = next;
		T.emit();
	};
	/** Select a span of the activity; `item` is the named thing it came from, if any. */
	T.select = (from, to, item = null) => {
		if (from === null || (from <= 0 && to >= T.a.n)) T.range = null;
		else T.range = { from: clamp(Math.round(from), 0, T.a.n), to: clamp(Math.round(to), 0, T.a.n) };
		T.picked = T.range ? item : null;
		T.emit();
	};
	T.toggle = (item) => (T.picked === item ? T.select(null) : T.select(item.from, item.to, item));

	/* ---------- small DOM helpers ---------- */
	T.h = (html) => {
		const box = document.createElement('template');
		box.innerHTML = html.trim();
		return box.content.firstElementChild;
	};
	T.$ = (sel, root = document) => root.querySelector(sel);
	T.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];
	const css = (el, name) => getComputedStyle(el).getPropertyValue(name).trim() || '#888';
	T.css = css;

	const paths = {
		back: 'M15 5l-7 7 7 7',
		next: 'M9 5l7 7-7 7',
		up: 'M5 15l7-7 7 7',
		down: 'M5 9l7 7 7-7',
		close: 'M6 6l12 12M18 6L6 18',
		more: 'M5 12h.01M12 12h.01M19 12h.01',
		play: 'M8 5v14l11-7z',
		pause: 'M8 5v14M16 5v14',
		skip: 'M6 5v14l9-7zM18 5v14',
		rew: 'M18 5v14l-9-7zM6 5v14',
		map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
		grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
		heart: 'M12 20s-7-4.6-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.400-9 9-9 9z',
		bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
		hill: 'M2 19l7-12 4 6 3-4 6 10z',
		clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
		expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
		check: 'M5 12.500l4.500 4.500L19 7.500'
	};
	T.icon = (name, size = 20) =>
		`<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"${name === 'play' ? ' fill="currentColor"' : ''}/></svg>`;

	/* ---------- channels ---------- */
	const F = window.F;
	T.channels = {
		power: { label: 'Power', unit: 'W', show: F.int, floor: 0 },
		hr: { label: 'Heart rate', unit: 'bpm', show: F.int },
		speed: { label: 'Speed', unit: 'km/h', show: F.one, floor: 0 },
		cad: { label: 'Cadence', unit: 'rpm', show: F.int },
		ele: { label: 'Elevation', unit: 'm', show: F.int },
		gap: {
			label: 'Gap',
			unit: '',
			show: (v) =>
				Math.abs(v) < 1 ? 'Level' : `${F.clock(Math.abs(v))} ${v > 0 ? 'ahead' : 'behind'}`
		}
	};
	/** A run reads speed as pace. */
	T.show = (key, value) => {
		if (value === null || value === undefined) return ['--', ''];
		if (key === 'speed' && T.a.sport === 'Run') return [F.pace(3600 / value), '/km'];
		if (key === 'cad' && T.a.sport === 'Run') return [F.int(value), 'spm'];
		return [T.channels[key].show(value), T.channels[key].unit];
	};
	T.label = (key) => (key === 'speed' && T.a.sport === 'Run' ? 'Pace' : T.channels[key].label);
	T.has = (key) => !!T.a.s[key]?.some((v) => v !== null);
	T.at = (key, t) => T.a.s[key][clamp(Math.floor(t / T.a.step), 0, T.a.s.t.length - 1)];
	/** Where a moment is, as riders say it: kilometres outside, minutes inside. */
	T.place = (t) => (T.a.has.gps ? `${F.one(T.a.raw.d[clamp(t, 0, T.a.n - 1)])} km` : F.clock(t));
	T.main = () => (T.a.has.power ? 'power' : 'speed');

	/** What the numbers on the page currently describe: a moment, a span, or everything. */
	T.scope = () => {
		const { a, cursor, range, picked } = T;
		if (cursor !== null) {
			const v = (key) => T.at(key, cursor);
			return {
				kind: 'moment',
				name: a.has.gps ? `${T.place(cursor)}, ${F.clock(cursor)}` : F.clock(cursor),
				value: {
					power: v('power'),
					hr: v('hr'),
					speed: v('speed'),
					cad: v('cad'),
					ele: v('ele'),
					gap: a.s.gap ? v('gap') : null
				},
				grade: v('grade')
			};
		}
		const s = range ? a.stats(range.from, range.to) : a.whole;
		return {
			kind: range ? 'span' : 'whole',
			name: range
				? (picked?.name ?? `${T.place(range.from)} to ${T.place(range.to - 1)}`)
				: `Whole ${a.sport.toLowerCase()}`,
			stats: s,
			value: {
				power: s.avgPower,
				hr: s.avgHr,
				speed: s.avgSpeed,
				cad: s.avgCad,
				ele: s.gain,
				/* Over a span: what was won or lost inside it. */
				gap: a.s.gap
					? T.at('gap', range ? range.to - 1 : a.n - 1) -
						(range?.from ? T.at('gap', range.from) : 0)
					: null
			},
			grade: s.grade
		};
	};

	/* ---------- canvas ---------- */
	function canvasIn(host, height, paint) {
		const canvas = document.createElement('canvas');
		canvas.style.cssText = 'display:block;width:100%;touch-action:pan-y';
		host.append(canvas);
		const ctx = canvas.getContext('2d');
		let w = 0;
		let h = 0;
		const size = () => {
			w = host.clientWidth;
			h = typeof height === 'function' ? height() : height;
			if (!w || !h) return;
			const dpr = Math.min(2, devicePixelRatio || 1);
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			canvas.style.height = `${h}px`;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			draw();
		};
		const draw = () => {
			if (!w || !h) return;
			ctx.clearRect(0, 0, w, h);
			paint(ctx, w, h);
		};
		const seen = new ResizeObserver(size);
		seen.observe(host);
		T.off(() => seen.disconnect());
		return { canvas, draw, size };
	}

	T.canvas = canvasIn;

	const extent = (list, floor) => {
		let lo = Infinity;
		let hi = -Infinity;
		for (const v of list)
			if (v !== null) {
				if (v < lo) lo = v;
				if (v > hi) hi = v;
			}
		if (lo === Infinity) return [0, 1];
		if (floor !== undefined) lo = Math.min(lo, floor);
		return hi - lo < 1e-6 ? [lo - 1, hi + 1] : [lo, hi];
	};
	T.extent = extent;
	const tick = (span, wanted, steps) => steps.find((s) => span / s <= wanted) ?? steps.at(-1);

	/**
	 * The one chart. `lanes` stack top to bottom on a shared ruler; each lane draws one channel
	 * as an area, a line or a zone-colored skyline, optionally with the earlier activity behind.
	 */
	T.chart = (host, opts) => {
		const a = T.a;
		const o = {
			height: 220,
			by: a.has.gps ? 'd' : 't',
			axis: true,
			gap: 14,
			pad: { l: 0, r: 0, t: 8, b: 24 },
			dim: 0.72,
			input: true,
			...opts
		};
		if (!o.axis) o.pad = { ...o.pad, b: opts.pad?.b ?? 0 };
		let view = o.view ?? [0, a.n];
		let shown = view;
		const lanes = () => (typeof o.lanes === 'function' ? o.lanes() : o.lanes);
		const pos = (t) => (o.by === 'd' ? a.raw.d[clamp(Math.floor(t), 0, a.n - 1)] : t);
		let W = 0;
		const X = (t) => {
			const [p0, p1] = [pos(shown[0]), pos(shown[1])];
			return o.pad.l + ((pos(t) - p0) / (p1 - p0)) * (W - o.pad.l - o.pad.r);
		};
		const inv = (x) => {
			const f = clamp((x - o.pad.l) / (W - o.pad.l - o.pad.r), 0, 1);
			const [p0, p1] = [pos(shown[0]), pos(shown[1])];
			const p = p0 + (p1 - p0) * f;
			return o.by === 'd' ? a.timeAt(p) : p;
		};

		const box = canvasIn(host, o.height, (ctx, w, h) => {
			W = w;
			const ink = css(host, '--ink');
			const muted = css(host, '--muted');
			const line = css(host, '--line');
			const bg = css(host, o.surface ?? '--surface');
			const all = lanes();
			const inner = h - o.pad.t - o.pad.b - o.gap * (all.length - 1);
			const weight = all.reduce((sum, lane) => sum + (lane.h ?? 1), 0);
			const i0 = Math.max(0, Math.floor(shown[0] / a.step) - 1);
			const i1 = Math.min(a.s.t.length - 1, Math.ceil(shown[1] / a.step) + 1);
			const font = getComputedStyle(host).fontFamily;
			let y = o.pad.t;
			ctx.save();
			ctx.beginPath();
			ctx.rect(o.pad.l, 0, w - o.pad.l - o.pad.r, h);
			ctx.clip();
			for (const lane of all) {
				const lh = (inner * (lane.h ?? 1)) / weight;
				const data = a.s[lane.k];
				const ghost = lane.ghost && a.prev ? a.prev.s[lane.k] : null;
				let [lo, hi] = extent(
					ghost ? data.concat(ghost) : data,
					lane.type === 'line' ? undefined : (lane.floor ?? T.channels[lane.k].floor)
				);
				if (lane.k === 'speed' && a.sport === 'Run') lo = Math.max(lo, 7);
				if (lane.k === 'cad') lo = Math.max(lo, 50);
				if (lane.k === 'ele') lo -= (hi - lo) * 0.25;
				hi += (hi - lo) * 0.06;
				const foot = y + lh;
				const Y = (v) => foot - ((clamp(v, lo, hi) - lo) / (hi - lo)) * lh;
				lane.box = { y, h: lh, Y, lo, hi };
				const color = css(host, lane.color ?? `--${lane.k}`);
				const trace = (list, xOf, first, last) => {
					let open = false;
					let start = 0;
					let end = 0;
					for (let i = first; i <= last; i++) {
						if (list[i] === null || list[i] === undefined) {
							open = false;
							continue;
						}
						const x = xOf(i);
						if (open) ctx.lineTo(x, Y(list[i]));
						else {
							ctx.moveTo(x, Y(list[i]));
							start = x;
						}
						open = true;
						end = x;
					}
					return [start, end];
				};
				if (lane.behind) {
					const back = extent(a.s[lane.behind]);
					const YB = (v) => y + lh - ((v - back[0]) / (back[1] - back[0])) * lh * 0.62 - lh * 0.06;
					ctx.fillStyle = css(host, '--ele-soft');
					ctx.beginPath();
					ctx.moveTo(X(a.s.t[i0]), y + lh);
					for (let i = i0; i <= i1; i++) ctx.lineTo(X(a.s.t[i]), YB(a.s[lane.behind][i]));
					ctx.lineTo(X(a.s.t[i1]), y + lh);
					ctx.fill();
				}
				if (lane.guides)
					for (const v of typeof lane.guides === 'function' ? lane.guides() : lane.guides) {
						ctx.fillStyle = line;
						ctx.fillRect(o.pad.l, Math.round(Y(v)), w, 1);
					}
				if (lane.type === 'zones') {
					const source = a.has.power ? 'power' : 'hr';
					for (let i = i0; i <= i1; i++) {
						if (data[i] === null) continue;
						const x = X(a.s.t[i]);
						const x2 = X(a.s.t[i + 1] ?? a.n - 1);
						ctx.fillStyle = css(host, `--z${a.zoneOf(a.s[source][i]) + 1}`);
						ctx.fillRect(x, Y(data[i]), Math.max(0.8, x2 - x + 0.4), y + lh - Y(data[i]));
					}
				} else if (lane.type !== 'line') {
					ctx.beginPath();
					const [x0, x1] = trace(data, (i) => X(a.s.t[i]), i0, i1);
					ctx.lineTo(x1, y + lh);
					ctx.lineTo(x0, y + lh);
					ctx.globalAlpha = lane.alpha ?? 0.16;
					ctx.fillStyle = color;
					ctx.fill();
					ctx.globalAlpha = 1;
				}
				if (ghost) {
					ctx.beginPath();
					const p = a.prev;
					trace(
						ghost,
						(i) => (o.by === 'd' ? X(a.timeAt(p.s.d[i])) : X(p.s.t[i])),
						0,
						p.s.t.length - 1
					);
					ctx.strokeStyle = css(host, '--ghost');
					ctx.lineWidth = 1.5;
					ctx.stroke();
				}
				if (lane.type !== 'zones' && !lane.flat) {
					ctx.beginPath();
					trace(data, (i) => X(a.s.t[i]), i0, i1);
					ctx.strokeStyle = color;
					ctx.lineWidth = lane.width ?? 1.75;
					ctx.lineJoin = 'round';
					ctx.stroke();
				}
				if (lane.goal && a.has.target) {
					ctx.beginPath();
					trace(a.s.target, (i) => X(a.s.t[i]), i0, i1);
					ctx.strokeStyle = ink;
					ctx.lineWidth = 1.5;
					ctx.setLineDash([5, 4]);
					ctx.stroke();
					ctx.setLineDash([]);
				}
				y += lh + o.gap;
			}
			const bottom = h - o.pad.b;
			if (T.range && o.dim) {
				const [x0, x1] = [X(T.range.from), X(T.range.to)];
				ctx.globalAlpha = o.dim;
				ctx.fillStyle = bg;
				ctx.fillRect(0, 0, x0, bottom);
				ctx.fillRect(x1, 0, w - x1, bottom);
				ctx.globalAlpha = 1;
				ctx.fillStyle = ink;
				ctx.fillRect(x0 - 0.75, o.pad.t - 4, 1.5, bottom - o.pad.t + 4);
				ctx.fillRect(x1 - 0.75, o.pad.t - 4, 1.5, bottom - o.pad.t + 4);
			}
			if (T.cursor !== null) {
				const x = X(T.cursor);
				ctx.fillStyle = ink;
				ctx.fillRect(Math.round(x), 0, 1, bottom);
				for (const lane of all) {
					const v = T.at(lane.k, T.cursor);
					if (v === null) continue;
					ctx.beginPath();
					ctx.arc(x, lane.box.Y(v), 5, 0, 7);
					ctx.fillStyle = bg;
					ctx.fill();
					ctx.beginPath();
					ctx.arc(x, lane.box.Y(v), 3.5, 0, 7);
					ctx.fillStyle = lane.type === 'zones' ? ink : css(host, lane.color ?? `--${lane.k}`);
					ctx.fill();
				}
			}
			ctx.restore();
			if (o.axis) {
				ctx.font = `500 12px ${font}`;
				ctx.fillStyle = muted;
				ctx.textBaseline = 'alphabetic';
				const [p0, p1] = [pos(shown[0]), pos(shown[1])];
				const wanted = Math.max(2, Math.floor(w / 90));
				const every =
					o.by === 'd'
						? tick(p1 - p0, wanted, [0.1, 0.25, 0.5, 1, 2, 5, 10, 20])
						: tick(p1 - p0, wanted, [30, 60, 120, 300, 600, 900, 1200, 1800, 3600]);
				for (let p = Math.ceil(p0 / every) * every; p <= p1 + 1e-6; p += every) {
					const x = o.pad.l + ((p - p0) / (p1 - p0)) * (w - o.pad.l - o.pad.r);
					const text =
						o.by === 'd'
							? `${every < 1 ? p.toFixed(every < 0.5 ? 2 : 1) : Math.round(p)}${p + every > p1 ? ' km' : ''}`
							: F.clock(p);
					const tw = ctx.measureText(text).width;
					ctx.fillText(text, clamp(x - tw / 2, 0, w - tw), h - 5);
				}
			}
			o.draw?.(ctx, { X, w, h, lanes: all, bottom });
		});

		T.on(box.draw);
		if (o.input) listen(box.canvas, inv, X, o);
		box.canvas.setAttribute('aria-label', o.label ?? 'Activity chart');
		return {
			...box,
			X,
			/** Move to another span; animated unless motion is reduced. */
			zoom(from, to) {
				const start = shown;
				view = [from, to];
				if (T.reduced()) {
					shown = view;
					return box.draw();
				}
				const t0 = performance.now();
				const go = (now) => {
					const f = clamp((now - t0) / 420, 0, 1);
					const e = 1 - (1 - f) ** 3;
					shown = [start[0] + (view[0] - start[0]) * e, start[1] + (view[1] - start[1]) * e];
					box.draw();
					if (f < 1 && view[0] === from && view[1] === to) requestAnimationFrame(go);
				};
				requestAnimationFrame(go);
			},
			redraw: box.draw
		};
	};

	/** Hover or slide to read a moment, drag with a mouse to select, arrows from the keyboard. */
	function listen(canvas, inv, X, o) {
		const a = T.a;
		canvas.tabIndex = 0;
		canvas.setAttribute('role', 'slider');
		canvas.setAttribute('aria-valuemin', '0');
		canvas.setAttribute('aria-valuemax', String(a.n - 1));
		const x = (event) => event.clientX - canvas.getBoundingClientRect().left;
		let down = null;
		canvas.addEventListener('pointerdown', (event) => {
			down = { x: x(event), t: inv(x(event)), drag: false, touch: event.pointerType !== 'mouse' };
			if (down.touch) T.setCursor(down.t);
		});
		canvas.addEventListener('pointermove', (event) => {
			const t = inv(x(event));
			if (down && !down.touch && Math.abs(x(event) - down.x) > 5) {
				if (!down.drag) canvas.setPointerCapture(event.pointerId);
				down.drag = true;
				T.setCursor(null);
				T.select(Math.min(down.t, t), Math.max(down.t, t) + 1);
			} else T.setCursor(t);
		});
		const end = (event) => {
			if (down && !down.drag && event.type === 'pointerup' && !down.touch) {
				if (o.pick) {
					const hit = o.pick().find((item) => down.t >= item.from && down.t < item.to);
					if (hit) T.toggle(hit);
				} else if (T.range) T.select(null);
			}
			if (down?.touch) T.setCursor(null);
			down = null;
		};
		canvas.addEventListener('pointerup', end);
		canvas.addEventListener('pointercancel', end);
		canvas.addEventListener('pointerleave', () => {
			if (!down) T.setCursor(null);
		});
		canvas.addEventListener('blur', () => T.setCursor(null));
		canvas.addEventListener('keydown', (event) => {
			const now = T.cursor ?? 0;
			const by = event.shiftKey ? 10 : 1;
			const moves = {
				ArrowRight: now + a.step * by,
				ArrowLeft: now - a.step * by,
				Home: 0,
				End: a.n - 1
			};
			if (event.key in moves) {
				event.preventDefault();
				T.setCursor(moves[event.key]);
			}
		});
		T.on(() => {
			const s = T.scope();
			const key = T.main();
			canvas.setAttribute('aria-valuenow', String(T.cursor ?? 0));
			canvas.setAttribute(
				'aria-valuetext',
				`${s.name}: ${T.label(key)} ${T.show(key, s.value[key]).join(' ')}, heart rate ${T.show('hr', s.value.hr).join(' ')}`
			);
		});
	}

	/* ---------- map ---------- */
	const grades = [
		[3, '--g1'],
		[6, '--g2'],
		[9, '--g3'],
		[99, '--g4']
	];
	const land = new Map();
	/** Height field from the track's own elevation, so contours need no tiles and no network. */
	function field(a) {
		if (land.has(a.id)) return land.get(a.id);
		const pts = [];
		for (let i = 0; i <= 170; i++) {
			const t = (i / 170) * (a.n - 1);
			const [x, y] = a.xy(t);
			pts.push([x, y, a.raw.ele[Math.round(t)]]);
		}
		const box = [-1.7, 3, -1.25, 2.3];
		const nx = 104;
		const ny = 80;
		const grid = [];
		for (let j = 0; j < ny; j++)
			for (let i = 0; i < nx; i++) {
				const x = box[0] + ((box[1] - box[0]) * i) / (nx - 1);
				const y = box[2] + ((box[3] - box[2]) * j) / (ny - 1);
				let sum = 0;
				let weight = 0;
				for (const [px, py, e] of pts) {
					const w = 1 / ((x - px) ** 2 + (y - py) ** 2 + 0.0035) ** 1.7;
					sum += w * e;
					weight += w;
				}
				grid.push(sum / weight);
			}
		const [lo, hi] = extent(grid);
		const made = { box, nx, ny, grid, lo, hi };
		land.set(a.id, made);
		return made;
	}

	T.map = (host, opts = {}) => {
		const a = T.a;
		if (!a.xy) return null;
		const o = { color: 'grade', width: 5, input: true, terrain: true, height: 300, ...opts };
		const pad = () => ({
			t: 28,
			r: 28,
			b: 28,
			l: 28,
			...(typeof o.pad === 'function' ? o.pad() : o.pad)
		});
		const pts = a.s.t.map((t) => a.xy(t));
		const xs = extent(pts.map((p) => p[0]));
		const ys = extent(pts.map((p) => p[1]));
		let place = null;
		const colorOf = (i) => {
			if (o.color === 'grade') {
				const g = a.s.grade[i];
				return css(host, grades.find(([top]) => g < top)[1]);
			}
			if (o.color === 'zone')
				return css(host, `--z${a.zoneOf(a.s[a.has.power ? 'power' : 'hr'][i]) + 1}`);
			if (a.s[o.color]) {
				const [lo, hi] = extent(a.s[o.color]);
				const f = clamp((a.s[o.color][i] - lo) / (hi - lo), 0, 1);
				return css(host, `--r${Math.min(4, Math.floor(f * 5))}`);
			}
			return css(host, o.color);
		};
		let colors = null;
		let base = null;
		const box = canvasIn(host, o.height, (ctx, w, h) => {
			const p = pad();
			const k = Math.min((w - p.l - p.r) / (xs[1] - xs[0]), (h - p.t - p.b) / (ys[1] - ys[0]));
			const ox = p.l + (w - p.l - p.r - k * (xs[1] - xs[0])) / 2 - xs[0] * k;
			const oy = p.t + (h - p.t - p.b - k * (ys[1] - ys[0])) / 2 - ys[0] * k;
			place = ([x, y]) => [ox + x * k, oy + y * k];
			colors ??= a.s.t.map((_, i) => colorOf(i));
			const key = `${w}x${h}x${Math.round(k)}x${Math.round(ox)}x${Math.round(oy)}`;
			if (o.terrain && base?.key !== key) base = { key, image: paintLand(w, h) };
			if (o.terrain) ctx.drawImage(base.image, 0, 0, w, h);
			const xy = pts.map(place);
			ctx.lineCap = ctx.lineJoin = 'round';
			const stroke = (from, to, width, color) => {
				ctx.lineWidth = width;
				let i = from;
				while (i < to) {
					const c = color ?? colors[i];
					ctx.beginPath();
					ctx.moveTo(...xy[i]);
					while (i < to && (color ?? colors[i]) === c) ctx.lineTo(...xy[++i]);
					ctx.strokeStyle = c;
					ctx.stroke();
				}
			};
			const last = xy.length - 1;
			const casing = css(host, '--casing');
			if (T.range) {
				const from = Math.floor(T.range.from / a.step);
				const to = Math.min(last, Math.ceil(T.range.to / a.step));
				ctx.globalAlpha = 0.38;
				stroke(0, last, o.width * 0.7, css(host, '--muted'));
				ctx.globalAlpha = 1;
				stroke(from, to, o.width + 5, casing);
				stroke(from, to, o.width + 0.5);
			} else {
				stroke(0, last, o.width + 3.5, casing);
				stroke(0, last, o.width);
			}
			const dot = ([x, y], r, fill, ring) => {
				ctx.beginPath();
				ctx.arc(x, y, r + 2.5, 0, 7);
				ctx.fillStyle = ring;
				ctx.fill();
				ctx.beginPath();
				ctx.arc(x, y, r, 0, 7);
				ctx.fillStyle = fill;
				ctx.fill();
			};
			dot(xy[0], 4.5, css(host, '--ink'), casing);
			if (o.names) {
				ctx.font = `600 13px ${getComputedStyle(host).fontFamily}`;
				for (const climb of a.climbs) {
					const [x, y] = xy[Math.floor(climb.to / a.step)];
					const tw = ctx.measureText(climb.name).width;
					const lx = clamp(x + 12, 6, w - tw - 22);
					const ly = clamp(y - 14, 12, h - 20);
					ctx.fillStyle = casing;
					ctx.beginPath();
					ctx.roundRect(lx, ly - 13, tw + 16, 26, 13);
					ctx.fill();
					ctx.fillStyle = css(host, '--ink');
					ctx.textBaseline = 'middle';
					ctx.fillText(climb.name, lx + 8, ly + 0.5);
					ctx.textBaseline = 'alphabetic';
					dot([x, y], 3, css(host, '--ink'), casing);
				}
			}
			if (T.cursor !== null) dot(place(a.xy(T.cursor)), 7, css(host, '--accent'), '#fff');
		});
		function paintLand(w, h) {
			const g = field(a);
			const image = document.createElement('canvas');
			image.width = w * 2;
			image.height = h * 2;
			const c = image.getContext('2d');
			c.scale(2, 2);
			const at = (i, j) =>
				place([
					g.box[0] + ((g.box[1] - g.box[0]) * i) / (g.nx - 1),
					g.box[2] + ((g.box[3] - g.box[2]) * j) / (g.ny - 1)
				]);
			const levels = 9;
			const tint = (n) => css(host, `--land${n}`);
			c.fillStyle = tint(0);
			c.fillRect(0, 0, w, h);
			for (let n = 1; n < levels; n++) {
				const level = g.lo + ((g.hi - g.lo) * n) / levels;
				c.beginPath();
				const edges = new Path2D();
				for (let j = 0; j < g.ny - 1; j++)
					for (let i = 0; i < g.nx - 1; i++) {
						const corner = [
							[i, j],
							[i + 1, j],
							[i + 1, j + 1],
							[i, j + 1]
						];
						const v = corner.map(([x, y]) => g.grid[y * g.nx + x] - level);
						if (v.every((q) => q < 0)) continue;
						const shape = [];
						const cut = [];
						for (let q = 0; q < 4; q++) {
							const r = (q + 1) % 4;
							if (v[q] >= 0) shape.push(at(...corner[q]));
							if (v[q] >= 0 !== v[r] >= 0) {
								const s = v[q] / (v[q] - v[r]);
								const m = at(
									corner[q][0] + (corner[r][0] - corner[q][0]) * s,
									corner[q][1] + (corner[r][1] - corner[q][1]) * s
								);
								shape.push(m);
								cut.push(m);
							}
						}
						shape.forEach((m, q) => (q ? c.lineTo(...m) : c.moveTo(...m)));
						c.closePath();
						if (cut.length >= 2) {
							edges.moveTo(...cut[0]);
							edges.lineTo(...cut[1]);
						}
					}
				c.fillStyle = tint(Math.min(4, Math.ceil(n / 2)));
				c.fill();
				c.strokeStyle = tint(Math.min(4, Math.ceil(n / 2)));
				c.lineWidth = 0.6;
				c.stroke();
				c.strokeStyle = css(host, '--contour');
				c.lineWidth = 0.9;
				c.stroke(edges);
			}
			return image;
		}
		if (o.input) {
			const near = (event) => {
				const r = box.canvas.getBoundingClientRect();
				const [x, y] = [event.clientX - r.left, event.clientY - r.top];
				let best = null;
				let gap = 34 ** 2;
				pts.forEach((p, i) => {
					const [px, py] = place(p);
					const g = (px - x) ** 2 + (py - y) ** 2;
					if (g < gap) [gap, best] = [g, i];
				});
				T.setCursor(best === null ? null : a.s.t[best]);
			};
			box.canvas.addEventListener('pointermove', near);
			box.canvas.addEventListener('pointerdown', near);
			box.canvas.addEventListener('pointerleave', () => T.setCursor(null));
		}
		box.canvas.setAttribute('role', 'img');
		box.canvas.setAttribute('aria-label', `Map of ${a.title}`);
		T.on(box.draw);
		return {
			...box,
			recolor(next) {
				o.color = next;
				colors = null;
				box.draw();
			},
			refit() {
				base = null;
				box.draw();
			}
		};
	};

	/** The route as a flat shape, for thumbnails and posters. */
	T.route = (size = 100, wide = 1.3) => {
		const a = T.a;
		if (!a.xy) return '';
		const p = a.s.t.map((t) => a.xy(t));
		const xs = extent(p.map((q) => q[0]));
		const ys = extent(p.map((q) => q[1]));
		const k = size / Math.max((xs[1] - xs[0]) / wide, ys[1] - ys[0]);
		return p
			.map(
				([x, y], i) =>
					`${i ? 'L' : 'M'}${((x - xs[0]) * k).toFixed(1)} ${((y - ys[0]) * k).toFixed(1)}`
			)
			.join('');
	};

	/* ---------- parts every page needs ---------- */
	const anchors = {
		1: 'Very easy',
		2: 'Easy',
		3: 'Moderate',
		4: 'Somewhat hard',
		5: 'Hard',
		6: 'Hard',
		7: 'Very hard',
		8: 'Very hard',
		9: 'Nearly maximal',
		10: 'Maximal'
	};
	const felt = {};
	/** One tap saves; the guess from the ride's load is marked, never saved on its own. */
	T.feel = (host) => {
		const a = T.a;
		const box =
			T.h(`<div class="feel"><div class="feel-top"><b>How did it feel?</b><output></output></div>
			<div class="feel-row" role="radiogroup" aria-label="How did it feel, 1 to 10"></div></div>`);
		const row = T.$('.feel-row', box);
		for (let v = 1; v <= 10; v++) {
			const b = T.h(
				`<button type="button" role="radio" aria-label="${v}, ${anchors[v]}">${v}</button>`
			);
			b.onclick = () => {
				felt[a.id] = felt[a.id] === v ? undefined : v;
				paint();
			};
			row.append(b);
		}
		const paint = () => {
			const v = felt[a.id];
			T.$('output', box).textContent = v ? `${v}, ${anchors[v].toLowerCase()}` : 'Not rated';
			[...row.children].forEach((b, i) => {
				b.setAttribute('aria-checked', String(i + 1 === v));
				b.classList.toggle('in', v ? i < v : false);
				b.classList.toggle('guess', !v && i + 1 === a.guess);
			});
		};
		paint();
		host.append(box);
		return box;
	};

	T.groups = () => {
		const a = T.a;
		const w = a.whole;
		const run = a.sport === 'Run';
		const list = [
			[
				'Time and distance',
				[
					['Time', F.clock(w.sec)],
					['Distance', w.dist === null ? '--' : `${F.one(w.dist)} km`],
					['Climbing', w.gain === null ? '--' : `${F.int(w.gain)} m`],
					run
						? ['Average pace', `${F.pace(w.pace)} /km`]
						: ['Average speed', w.avgSpeed === null ? '--' : `${F.one(w.avgSpeed)} km/h`],
					run
						? ['Fastest pace', `${F.pace(3600 / w.maxSpeed)} /km`]
						: ['Top speed', w.maxSpeed === null ? '--' : `${F.one(w.maxSpeed)} km/h`]
				]
			],
			[
				'Heart and cadence',
				[
					['Average heart rate', `${F.int(w.avgHr)} bpm`],
					['Highest heart rate', `${F.int(w.maxHr)} bpm`],
					['Heart rate drift', `${F.one(a.drift)}%`],
					['Average cadence', `${F.int(w.avgCad)} ${run ? 'spm' : 'rpm'}`]
				]
			]
		];
		if (a.has.power)
			list.splice(1, 0, [
				'Power',
				[
					['Average power', `${F.int(w.avgPower)} W`],
					['Normalized power', `${F.int(w.np)} W`],
					['Highest power', `${F.int(w.maxPower)} W`],
					['Variability', F.two(w.variability)],
					['Work', `${F.int(w.work)} kJ`]
				]
			]);
		list.push([
			'Training load',
			[
				['Load', F.int(a.load)],
				...(a.has.power ? [['Intensity', F.two(w.intensity)]] : []),
				a.has.power
					? ['FTP used', `${a.ftp} W`]
					: ['Threshold pace used', `${F.pace(a.thresholdPace)} /km`]
			]
		]);
		return list;
	};
	T.numbers = () =>
		`<div class="groups">${T.groups()
			.map(
				([name, rows]) =>
					`<section><h3>${name}</h3><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`
			)
			.join('')}</div>`;
	T.links = () =>
		`<div class="links"><button type="button">Send to Intervals.icu</button>${T.a.has.gps ? '<button type="button">Open GPS track</button>' : ''}<button type="button">Fitness and form</button><button type="button">How this is calculated</button></div>`;
	T.walk = () =>
		`<nav class="walk" aria-label="Other activities"><button type="button" aria-label="Older: ${T.a.older}" title="${T.a.older}">${T.icon('back')}</button><button type="button" ${T.a.newer ? `aria-label="Newer: ${T.a.newer}" title="${T.a.newer}"` : 'aria-label="No newer activity" disabled'}>${T.icon('next')}</button></nav>`;
	/** Time in zones as labelled bars: name, range and time in text, hue as the extra cue. */
	T.zones = (host) => {
		const a = T.a;
		const top = Math.max(...a.zones.map((z) => z.sec));
		host.append(
			T.h(
				`<ul class="zones">${a.zones
					.map(
						(z) =>
							`<li><span>${z.name}</span><span class="r">${z.high ? `${z.low} to ${z.high}` : `${z.low} and up`}</span><i><b style="width:${Math.max(z.sec ? 1 : 0, (z.sec / top) * 100)}%;background:var(--z${z.z})"></b></i><span class="v">${F.clock(z.sec)}</span></li>`
					)
					.join('')}</ul>`
			)
		);
	};

	/** One section, climb, interval or kilometre as the values a row or block shows. */
	T.cells = (item) => {
		const a = T.a;
		const s = a.stats(item.from, item.to);
		const b = a.prev.stats(item.before.from, item.before.to);
		const bySec = a.has.gps;
		const diff = bySec ? s.sec - b.sec : s.avgPower - b.avgPower;
		const same = Math.abs(diff) < 1;
		const good = bySec ? diff < 0 : diff > 0;
		return {
			s,
			b,
			sub: a.has.gps
				? a.sport === 'Run'
					? `${F.int(s.gain)} m up`
					: `${F.one(s.dist)} km at ${F.one(s.grade)}%`
				: item.kind === 'work'
					? `Target ${F.int(s.target)} W`
					: '',
			time: F.clock(s.sec),
			main: T.show(T.main(), a.has.power ? s.avgPower : s.avgSpeed),
			value: a.has.power ? s.avgPower : s.avgSpeed,
			hr: F.int(s.avgHr),
			zone: a.zoneOf(a.has.power ? s.avgPower : s.avgHr) + 1,
			good,
			same,
			word: bySec ? (good ? 'faster' : 'slower') : good ? 'more' : 'less',
			delta: same
				? 'Same'
				: bySec
					? `${diff < 0 ? '−' : '+'}${F.clock(Math.abs(diff))}`
					: `${F.signed(diff)} W`
		};
	};
	T.items = () => (T.a.climbs.length ? T.a.climbs : T.a.parts);
	/** Rows that select their span everywhere on the page; tap again to let go. */
	T.rows = (host, items = T.items()) => {
		const a = T.a;
		const list = T.h(
			`<div class="rows" role="group" aria-label="${a.partWord}"><div class="row head" aria-hidden="true"><span></span><span>Time</span><span>${a.has.power ? 'Power' : 'Pace'}</span><span>Heart rate</span><span>vs ${a.prevShort}</span></div></div>`
		);
		for (const item of items) {
			const c = T.cells(item);
			const row = T.h(
				`<button type="button" class="row ${item.kind}" aria-pressed="false"><span class="n"><b>${item.name}</b>${c.sub ? `<small>${c.sub}</small>` : ''}</span><span>${c.time}</span><span>${c.main[0]}<small> ${c.main[1]}</small></span><span>${c.hr}<small> bpm</small></span><span class="${c.same ? '' : c.good ? 'good' : 'bad'}">${c.delta}</span></button>`
			);
			row.onclick = () => T.toggle(item);
			T.on(() => row.setAttribute('aria-pressed', String(T.picked === item)));
			list.append(row);
		}
		host.append(list);
		return list;
	};
	/** The live line above a chart: a moment, the selection, or the whole activity. */
	T.readout = (host, keys) => {
		const show = keys.filter(T.has);
		const box = T.h(
			`<div class="readout"><span class="scope"><b></b><button type="button" hidden>Clear</button></span>${show
				.map(
					(k) =>
						`<span class="ro"><i style="background:var(--${k})"></i><b data-k="${k}"></b><small>${T.label(k)}</small></span>`
				)
				.join('')}</div>`
		);
		const clear = T.$('button', box);
		clear.onclick = () => T.select(null);
		T.on(() => {
			const s = T.scope();
			T.$('.scope b', box).textContent = s.name;
			clear.hidden = !T.range;
			for (const k of show) {
				const [v, u] = T.show(k, s.value[k]);
				const el = T.$(`[data-k=${k}]`, box);
				el.textContent = v;
				el.dataset.u = u;
				if (k === 'ele')
					el.nextElementSibling.textContent = s.kind === 'moment' ? 'Elevation' : 'Climbing';
			}
		});
		host.append(box);
		return box;
	};
	/** Best efforts; each one selects where it happened. */
	T.efforts = (host) => {
		const a = T.a;
		if (!a.curve.length) return null;
		const list = T.h(
			`<div class="efforts" role="group" aria-label="Best efforts beside the six weeks before"></div>`
		);
		for (const e of a.curve) {
			const share = Math.min(1, e.watts / e.before);
			const best = e.watts > e.before;
			const item = { name: `Best ${F.span(e.sec)}`, from: e.from, to: e.to };
			const b = T.h(
				`<button type="button" aria-pressed="false"><span>${F.span(e.sec)}</span><i><b class="${best ? 'best' : ''}" style="width:${share * 100}%"></b></i><strong>${F.int(e.watts)} W</strong><small>${best ? `${F.signed(e.watts - e.before)} W, best` : `${Math.round((e.watts / e.before) * 100)}%`}</small></button>`
			);
			b.onclick = () => T.toggle(item);
			T.on(() => b.setAttribute('aria-pressed', String(T.picked === item)));
			list.append(b);
		}
		host.append(list);
		return list;
	};

	/* ---------- shell ---------- */
	T.proto = (p) => T.list.push(p);
	const parse = () => {
		const [id, act] = location.hash.slice(1).split('--');
		return { p: T.list.find((x) => x.id === id) ?? null, act: window.ACTS[act] ? act : null };
	};
	let act = 'ride';
	function render() {
		const at = parse();
		act = at.act ?? act;
		for (const fn of cleanup) fn();
		cleanup = [];
		subs = [];
		Object.assign(T, { a: window.ACTS[act], cursor: null, range: null, picked: null });
		const app = document.getElementById('app');
		const gallery = document.getElementById('gallery');
		const bar = document.getElementById('bar');
		app.replaceChildren();
		app.className = at.p ? `p-${at.p.id}` : '';
		document.getElementById('skin').textContent = at.p?.css ?? '';
		document.body.classList.toggle('open', !!at.p);
		gallery.hidden = !!at.p;
		app.hidden = !at.p;
		bar.hidden = !at.p;
		window.scrollTo(0, 0);
		if (!at.p) return;
		const i = T.list.indexOf(at.p);
		const to = (n) => `#${T.list[(n + T.list.length) % T.list.length].id}--${act}`;
		bar.innerHTML = `<a class="home" href="#all">All ten</a><a class="arrow" href="${to(i - 1)}" aria-label="Previous prototype">${T.icon('back', 18)}</a><strong>${i + 1}. ${at.p.name}</strong><a class="arrow" href="${to(i + 1)}" aria-label="Next prototype">${T.icon('next', 18)}</a><span class="acts" role="group" aria-label="Sample activity">${Object.values(
			window.ACTS
		)
			.map(
				(x) =>
					`<a href="#${at.p.id}--${x.id}"${x.id === act ? ' aria-current="true"' : ''}>${{ ride: 'Ride', workout: 'Workout', run: 'Run' }[x.id]}</a>`
			)
			.join('')}</span>`;
		at.p.render(app, T.a);
	}
	T.key = (fn) => {
		addEventListener('keydown', fn);
		T.off(() => removeEventListener('keydown', fn));
	};
	T.start = () => {
		addEventListener('hashchange', render);
		addEventListener('keydown', (event) => {
			if (event.key === 'Escape' && (T.range || T.cursor !== null)) {
				T.setCursor(null);
				T.select(null);
			}
		});
		document.fonts?.addEventListener('loadingdone', () => T.emit());
		render();
	};
})();
