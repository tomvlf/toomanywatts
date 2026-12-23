// SPDX-License-Identifier: Apache-2.0
// Shared kit for the ten cockpit prototypes: icons, Canvas drawings of the ride and the map,
// the sheets every ride needs (pause, sensors and options, finish) and the shell that switches
// prototypes. Each prototype sets the look through a few custom properties. Prototype code.
(() => {
	const K = (window.K = { list: [] });
	const { clamp } = R;
	const calm = matchMedia('(prefers-reduced-motion: reduce)');
	K.calm = () => calm.matches;
	K.$ = (sel, root = document) => root.querySelector(sel);
	K.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];
	K.proto = (p) => K.list.push(p);

	/* ---------- icons ---------- */
	const P = {
		play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
		pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
		skip: '<path d="M6 5v14l9-7zM18 5v14"/>',
		back: '<path d="M18 5v14l-9-7zM6 5v14"/>',
		plus: '<path d="M12 5v14M5 12h14"/>',
		minus: '<path d="M5 12h14"/>',
		left: '<path d="M15 5l-7 7 7 7"/>',
		right: '<path d="M9 5l7 7-7 7"/>',
		up: '<path d="M5 15l7-7 7 7"/>',
		down: '<path d="M5 9l7 7 7-7"/>',
		close: '<path d="M6 6l12 12M18 6L6 18"/>',
		check: '<path d="M5 12.5l4.500 4.500L19 7.500"/>',
		tune: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
		bike: '<circle cx="5.500" cy="16.500" r="3.500"/><circle cx="18.500" cy="16.500" r="3.500"/><path d="M5.500 16.500L9 9h6l3.500 7.500M9 9l3.500 7.500H5.500M12.500 16.500L15 9M14 6h2.500L15 9M7.500 9h3"/>',
		hill: '<path d="M2 19l7-12 4 6 3-4 6 10z"/>',
		pin: '<path d="M12 21s-6.500-5.700-6.500-10.500a6.500 6.500 0 1 1 13 0C18.500 15.300 12 21 12 21z"/><circle cx="12" cy="10.500" r="2.300"/>',
		bars: '<path d="M4 20v-6M9 20V9M14 20V4M19 20v-9"/>',
		heart: '<path d="M12 20s-7-4.600-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.400-9 9-9 9z"/>',
		home: '<path d="M4 11.500L12 5l8 6.500M6.500 10v10h11V10"/>',
		bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
		books: '<path d="M4 4h4v16H4zM8 4h4v16H8zM13.500 5l4-1 3 15-4 1z"/>',
		ring: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>',
		pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
		more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
		sound: '<path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>',
		flag: '<path d="M6 21V4h12l-3 4 3 4H6"/>'
	};
	K.icon = (name, size = 24) =>
		`<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;
	K.menuIcon = { workout: 'bars', climb: 'hill', outside: 'pin' };

	/* ---------- text that only touches the page when it changes ---------- */
	K.set = (el, text) => {
		if (el && el.textContent !== text) el.textContent = text;
	};
	/** Fill every [data-v="key"] under root from an object of texts. */
	K.fill = (root, values) => {
		for (const el of K.$$('[data-v]', root)) {
			const v = values[el.dataset.v];
			if (v !== undefined) K.set(el, String(v));
		}
	};
	/** The figures most screens show, as texts; '--' where there is no reading. */
	K.values = () => {
		const { v, s, ride } = R;
		const w = v.kind === 'workout';
		const [topFar, topUnit] = F.far(v.left);
		const [partFar, partUnit] = F.far(v.partLeft);
		return {
			power: F.int(v.power),
			target: v.target === null ? '--' : F.int(v.target),
			left: w ? F.clock(v.partLeft) : topFar,
			leftUnit: w ? '' : topUnit,
			part: w ? F.clock(v.partLeft) : partFar,
			partUnit: w ? '' : partUnit,
			hr: F.int(v.hr),
			cad: F.int(v.cad),
			t: F.clock(v.t),
			allLeft: w ? F.clock(v.left) : `${F.km(v.left)} km`,
			grade: v.grade === null ? '--' : F.one(v.grade).replace('-', '−'),
			kmh: F.one(v.kmh),
			kmhInt: F.int(v.kmh),
			avgKmh: F.one(v.avgKmh),
			km: v.kind === 'workout' ? '--' : F.km(s.x),
			up: F.int(v.up),
			upLeft: F.int(v.upLeft),
			gear: s.gear,
			bias: `${s.bias}%`,
			level: `${s.level}%`,
			eta: v.eta === null ? '--' : F.clock(v.eta),
			partAvg: F.int(v.partAvg),
			avg: F.int(v.avg),
			name: w ? v.part.name : ride.name,
			next: v.next
				? w
					? `${R.askText(v.next)} W`
					: `${F.one(v.next.grade).replace('-', '−')}%`
				: w
					? 'Finish'
					: v.kind === 'climb'
						? 'Summit'
						: 'Home',
			nextLen: v.next ? R.length(v.next) : ''
		};
	};

	/* ---------- canvas ---------- */
	/** Size a canvas to its box at the screen's density; returns a context in CSS pixels. */
	K.fit = (canvas) => {
		const dpr = Math.min(2, devicePixelRatio || 1);
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
		}
		const c = canvas.getContext('2d');
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.clearRect(0, 0, w, h);
		return { c, w, h };
	};
	K.ZONE = ['', '#8a9bb3', '#2f86d4', '#45a86b', '#d4a72c', '#e07a2f', '#cf4436', '#8f3bb0'];
	K.STEEP = ['', '#2f9a4a', '#dba316', '#e4660f', '#c2183a'];
	/** The same hues, deep enough to carry white text, with a pale partner for the ground. */
	K.DEEP = ['', '#566a88', '#1766bd', '#1f7a4b', '#a55f00', '#c04a10', '#b02d28', '#77299e'];
	K.PALE = ['', '#e4e9f1', '#d9e9fb', '#d9f0e1', '#ffedbd', '#ffdfca', '#fbd8d3', '#ecd9f5'];
	K.ROAD = ['', '#1f7a4b', '#a55f00', '#c04a10', '#a81733'];
	K.ROADPALE = ['', '#d9f0e1', '#ffedbd', '#ffdfca', '#fbd5db'];
	/** Deep and pale for where the ride is now: the step's zone, or the road's steepness. */
	K.mood = () => {
		const { v } = R;
		if (v.kind === 'workout') return [K.DEEP[v.goalZone], K.PALE[v.goalZone]];
		if (v.grade < -1.5) return [K.DEEP[2], K.PALE[2]];
		return [K.ROAD[R.steep(v.grade)], K.ROADPALE[R.steep(v.grade)]];
	};
	/** The colour of a piece of the ride: zone for a workout step, steepness for a road. */
	K.hue = (piece, zones = K.ZONE, steeps = K.STEEP) =>
		piece.p0 === undefined
			? steeps[piece.steep ?? R.steep(piece.grade)]
			: zones[R.zone(((piece.p0 + piece.p1) / 2) * R.ftp)];
	/**
	 * The ride as a skyline: workout steps as blocks, a road as its elevation. `from` and `to`
	 * give the window, so the same drawing serves a strip and a close view.
	 */
	K.skyline = (c, o) => {
		const { ride } = R;
		const from = o.from ?? 0;
		const to = o.to ?? ride.total;
		const X = (x) => o.x + ((x - from) / (to - from)) * o.w;
		const Y = (f) => o.y + o.h - f * o.h;
		const list = ride.kind === 'workout' ? ride.parts : o.byPart ? ride.parts : ride.bands;
		const gap = ride.kind === 'workout' ? (o.gap ?? 1.5) : 0;
		for (const p of list) {
			if (p.to <= from || p.from >= to) continue;
			const a = X(Math.max(from, p.from));
			const b = X(Math.min(to, p.to));
			c.fillStyle = o.fill ? o.fill(p) : K.hue(p);
			c.beginPath();
			if (ride.kind === 'workout') {
				const r = Math.min(o.round ?? 3, (b - a - gap) / 2);
				const y0 = Y(p.p0 / 1.3);
				const y1 = Y(p.p1 / 1.3);
				if (p.p0 === p.p1)
					c.roundRect(a, y0, Math.max(1, b - a - gap), o.y + o.h - y0, [
						Math.max(0, r),
						Math.max(0, r),
						0,
						0
					]);
				else {
					c.moveTo(a, o.y + o.h);
					c.lineTo(a, y0);
					c.lineTo(b - gap, y1);
					c.lineTo(b - gap, o.y + o.h);
				}
			} else {
				c.moveTo(a, o.y + o.h);
				for (let px = a; px < b; px += 2)
					c.lineTo(px, Y(R.high(from + ((px - o.x) / o.w) * (to - from))));
				c.lineTo(b + 0.6, Y(R.high(Math.min(to, p.to))));
				c.lineTo(b + 0.6, o.y + o.h);
			}
			c.fill();
		}
		return { X, Y };
	};
	/** The power you rode, drawn over the skyline's own scale. Workouts only. */
	K.trace = (c, o, X, Y) => {
		if (R.ride.kind !== 'workout') return;
		c.beginPath();
		let sum = 0;
		let n = 0;
		let px = null;
		let up = true;
		for (const r of R.s.trace) {
			if (r.x < (o.from ?? 0) || r.x > (o.to ?? R.ride.total)) continue;
			const at = Math.round(X(r.x));
			if (at !== px && px !== null) {
				const y = Y(sum / n / R.ftp / 1.3);
				if (up) c.moveTo(px, y);
				else c.lineTo(px, y);
				up = false;
				sum = n = 0;
			}
			px = at;
			sum += r.p;
			n++;
		}
		c.lineWidth = o.line ?? 2;
		c.strokeStyle = o.ink ?? '#fff';
		c.lineJoin = 'round';
		c.stroke();
	};
	/** The whole ride in one small strip: done is solid, what is left is faint. */
	K.strip = (canvas, o = {}) => {
		const { c, w, h } = K.fit(canvas);
		if (!w || !h) return;
		const box = {
			x: 0,
			y: o.top ?? 2,
			w,
			h: h - (o.top ?? 2),
			gap: o.gap,
			round: o.round,
			fill: o.fill
		};
		c.globalAlpha = o.ahead ?? 0.35;
		K.skyline(c, box);
		c.globalAlpha = 1;
		const at = (R.e.x / R.ride.total) * w;
		c.save();
		c.beginPath();
		c.rect(0, 0, at, h);
		c.clip();
		if (o.clear) {
			c.fillStyle = o.clear;
			c.fillRect(0, 0, at, h);
		}
		K.skyline(c, box);
		c.restore();
		c.fillStyle = o.mark ?? '#000';
		c.beginPath();
		c.roundRect(clamp(at - 1.5, 0, w - 3), 0, 3, h, 1.5);
		c.fill();
	};

	/** Draw another ride than the one being ridden, such as on a start screen. */
	K.asRide = (id, fn) => {
		const keep = [R.ride, R.e.x];
		R.ride = R.peek(id);
		R.e.x = 0;
		fn(R.ride);
		[R.ride, R.e.x] = keep;
	};

	/* ---------- the map ---------- */
	const LEVELS = [130, 155, 185, 215, 245, 280, 315];
	let bandsOf = null;
	function contours() {
		if (bandsOf) return bandsOf;
		const { x0, y0, x1, y1 } = R.landBox;
		const st = 0.13;
		const nx = Math.ceil((x1 - x0) / st);
		const ny = Math.ceil((y1 - y0) / st);
		const g = [];
		for (let j = 0; j <= ny; j++)
			for (let i = 0; i <= nx; i++) g.push(R.land(x0 + i * st, y0 + j * st));
		bandsOf = LEVELS.map((L) => {
			const area = new Path2D();
			const line = new Path2D();
			for (let j = 0; j < ny; j++)
				for (let i = 0; i < nx; i++) {
					const k = j * (nx + 1) + i;
					const v = [g[k], g[k + 1], g[k + nx + 2], g[k + nx + 1]];
					if (v.every((e) => e < L)) continue;
					const x = x0 + i * st;
					const y = y0 + j * st;
					const p = [
						[x, y],
						[x + st, y],
						[x + st, y + st],
						[x, y + st]
					];
					const poly = [];
					const cut = [];
					for (let q = 0; q < 4; q++) {
						const n = (q + 1) % 4;
						if (v[q] >= L) poly.push(p[q]);
						if (v[q] >= L !== v[n] >= L) {
							const f = (L - v[q]) / (v[n] - v[q]);
							const at = [p[q][0] + (p[n][0] - p[q][0]) * f, p[q][1] + (p[n][1] - p[q][1]) * f];
							poly.push(at);
							cut.push(at);
						}
					}
					poly.forEach((a, q) => (q ? area.lineTo(a[0], a[1]) : area.moveTo(a[0], a[1])));
					area.closePath();
					if (cut.length >= 2) {
						line.moveTo(cut[0][0], cut[0][1]);
						line.lineTo(cut[1][0], cut[1][1]);
					}
				}
			return { area, line };
		});
		return bandsOf;
	}
	const lands = new Map();
	function land(look) {
		const key = look.join();
		if (lands.has(key)) return lands.get(key);
		const { x0, y0, x1, y1 } = R.landBox;
		const scale = 96;
		const el = document.createElement('canvas');
		el.width = (x1 - x0) * scale;
		el.height = (y1 - y0) * scale;
		const c = el.getContext('2d');
		c.fillStyle = look[0];
		c.fillRect(0, 0, el.width, el.height);
		c.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
		contours().forEach((b, i) => {
			c.fillStyle = look[Math.min(look.length - 2, i + 1)];
			c.fill(b.area);
			c.lineWidth = 0.012;
			c.strokeStyle = look[look.length - 1];
			c.stroke(b.line);
		});
		lands.set(key, el);
		return el;
	}
	/** Ground tints from low to high, then the contour line. */
	K.GREEN = [
		'#eff3ea',
		'#e6edde',
		'#dce6d1',
		'#d1ddc4',
		'#c5d4b6',
		'#b9cba8',
		'#b0c39e',
		'#a7bb94',
		'rgb(72 98 58 / 0.3)'
	];
	/** Draw the map: the whole route, or close to the rider when `zoom` (px per km) is given. */
	K.map = (canvas, o = {}) => {
		const { c, w, h } = K.fit(canvas);
		if (!w || !h) return;
		const { ride } = R;
		const box = R.landBox;
		const me = ride.where(R.e.x);
		let z = o.zoom;
		let cx = me[0];
		let cy = me[1];
		let ax = w * (o.ax ?? 0.5);
		let ay = h * (o.ay ?? 0.5);
		if (!z) {
			const pad = o.pad ?? [30, 30, 30, 30];
			let a = [99, 99, -99, -99];
			for (const p of ride.line)
				a = [
					Math.min(a[0], p[0]),
					Math.min(a[1], p[1]),
					Math.max(a[2], p[0]),
					Math.max(a[3], p[1])
				];
			const iw = w - pad[1] - pad[3];
			const ih = h - pad[0] - pad[2];
			z = Math.min(iw / (a[2] - a[0]), ih / (a[3] - a[1]));
			cx = (a[0] + a[2]) / 2;
			cy = (a[1] + a[3]) / 2;
			ax = pad[3] + iw / 2;
			ay = pad[0] + ih / 2;
		}
		const X = (p) => ax + (p[0] - cx) * z;
		const Y = (p) => ay + (p[1] - cy) * z;
		const look = o.land ?? K.GREEN;
		c.fillStyle = look[0];
		c.fillRect(0, 0, w, h);
		const img = land(look);
		c.drawImage(img, X([box.x0, 0]), Y([0, box.y0]), (box.x1 - box.x0) * z, (box.y1 - box.y0) * z);
		const wide = o.line ?? 6;
		const path = (from, to) => {
			c.beginPath();
			const a = Math.floor(from / 10);
			const b = Math.min(ride.line.length - 1, Math.ceil(to / 10));
			const jump = z < 60 ? 5 : 2;
			for (let i = a; ; i = Math.min(b, i + jump)) {
				const p = ride.line[i];
				if (i === a) c.moveTo(X(p), Y(p));
				else c.lineTo(X(p), Y(p));
				if (i >= b) break;
			}
		};
		c.lineCap = c.lineJoin = 'round';
		path(0, ride.total);
		c.lineWidth = wide + 5;
		c.strokeStyle = o.casing ?? '#fff';
		c.stroke();
		c.lineCap = 'butt';
		for (const b of ride.bands) {
			if (b.to <= R.e.x) continue;
			path(Math.max(b.from, R.e.x), b.to + 10);
			c.lineWidth = wide;
			c.strokeStyle = (o.steeps ?? K.STEEP)[b.steep];
			c.stroke();
		}
		c.lineCap = 'round';
		if (R.e.x > 20) {
			path(0, R.e.x);
			c.lineWidth = wide;
			c.strokeStyle = o.done ?? '#14202b';
			c.stroke();
		}
		if (o.names)
			for (const p of ride.parts) {
				if (p.type !== 'up' || p.to < R.e.x) continue;
				const top = ride.where(p.to);
				const x = X(top);
				const y = Y(top);
				if (x < 20 || y < 30 || x > w - 20 || y > h - 10) continue;
				c.font = o.font ?? '600 14px sans-serif';
				const tw = c.measureText(p.name).width;
				const bx = clamp(x - tw / 2 - 10, 8, w - tw - 28);
				c.fillStyle = '#fff';
				c.beginPath();
				c.roundRect(bx, y - 42, tw + 20, 28, 14);
				c.fill();
				c.fillStyle = '#14202b';
				c.fillText(p.name, bx + 10, y - 23);
				c.beginPath();
				c.arc(x, y, 5, 0, 7);
				c.fill();
			}
		const ahead = ride.where(Math.min(ride.total, R.e.x + 60));
		const dir = Math.atan2(ahead[1] - me[1], ahead[0] - me[0]);
		c.save();
		c.translate(X(me), Y(me));
		c.fillStyle = o.me ?? '#1c5ee0';
		c.strokeStyle = '#fff';
		c.lineWidth = 3;
		c.shadowColor = 'rgb(0 0 0 / 0.35)';
		c.shadowBlur = 8;
		c.rotate(dir);
		c.beginPath();
		const r = o.dot ?? 12;
		c.moveTo(r * 1.25, 0);
		c.lineTo(-r * 0.9, r * 0.95);
		c.lineTo(-r * 0.4, 0);
		c.lineTo(-r * 0.9, -r * 0.95);
		c.closePath();
		c.stroke();
		c.shadowBlur = 0;
		c.fill();
		c.restore();
	};

	/* ---------- the app around the cockpit ---------- */
	const NAV = [
		['home', 'Home'],
		['bolt', 'Train'],
		['books', 'Library'],
		['ring', 'Coach'],
		['pulse', 'Activities'],
		['more', 'More']
	];
	K.nav = () =>
		`<nav class="nav" aria-label="App">${NAV.map(
			([icon, name]) =>
				`<span${name === 'Train' ? ' class="on" aria-current="page"' : ''}>${K.icon(icon, 24)}<b>${name}</b></span>`
		).join('')}</nav>`;

	/* ---------- sheets every ride needs ---------- */
	const options = { erg: true, sound: false, awake: true, gears: true };
	K.options = options;
	const dialog = document.createElement('dialog');
	dialog.className = 'sheet';
	dialog.setAttribute('aria-labelledby', 'sheet-title');
	const toggle = (id, name) =>
		`<label class="row"><span>${name}</span><input type="checkbox" role="switch" data-option="${id}" ${options[id] ? 'checked' : ''}></label>`;
	function drawSheet() {
		dialog.innerHTML = `<header><h2 id="sheet-title">Sensors and options</h2><button class="round" data-sheet="close" aria-label="Close">${K.icon('close')}</button></header>
			${R.sensors
				.map(
					(s) =>
						`<div class="row"><span><b>${s.name}</b><small>${s.on ? s.what : 'Not connected'}</small></span><button class="pill${s.on ? '' : ' need'}" data-sensor="${s.id}">${s.on ? 'Disconnect' : 'Connect'}</button></div>`
				)
				.join('')}
			<div class="gap"></div>
			${toggle('erg', 'Trainer holds the target')}${toggle('sound', 'Sound cues')}${toggle('awake', 'Keep screen on')}${toggle('gears', 'Virtual gears')}
			<div class="row"><span>FTP</span><b class="ftp">${R.ftp} W</b></div>`;
	}
	dialog.addEventListener('click', (event) => {
		if (event.target === dialog || event.target.closest('[data-sheet="close"]'))
			return dialog.close();
		const id = event.target.closest('[data-sensor]')?.dataset.sensor;
		if (!id) return;
		const s = R.sensors.find((x) => x.id === id);
		s.on = !s.on;
		if (id === 'shift' && s.on) s.what = 'Zwift Play';
		if (id === 'heart') R.noHr = !s.on;
		drawSheet();
		K.$(`[data-sensor="${id}"]`, dialog).focus();
		K.sensorsChanged?.();
	});
	dialog.addEventListener('change', (event) => {
		const id = event.target.dataset.option;
		if (id) options[id] = event.target.checked;
	});
	K.setup = () => {
		drawSheet();
		if (!dialog.isConnected) K.$('#app').append(dialog);
		dialog.showModal();
	};
	/** One line about the sensors, for a start screen: what is on, what is missing. */
	K.sensorText = () => {
		const on = R.sensors.filter((s) => s.on).map((s) => (s.id === 'trainer' ? s.what : s.name));
		return on.length ? on.join(', ') : 'No sensors';
	};
	K.setupButton = (cls = 'setup') =>
		`<button class="${cls}" data-do="setup">${K.icon('tune')}<span class="s-text">${K.sensorText()}</span></button>`;

	/** Pause covers the controls: go on, stop here, or throw the ride away. */
	const pauseHtml = () =>
		`<div class="p-head"><b>Paused</b><span>${F.clock(R.s.t)}</span><button data-do="setup" aria-label="Sensors and options">${K.icon('tune')}</button></div>
		<button class="go" data-do="resume">${K.icon('play')}Resume</button>
		<div class="p-two"><button class="quiet" data-do="finish">Finish</button><button class="quiet" data-do="ask">Discard</button></div>`;
	const askHtml = () =>
		`<div class="p-head"><b>Discard this ride?</b><span>${F.clock(R.s.t)}</span></div>
		<button class="go" data-do="keep">Keep riding</button>
		<div class="p-two"><button class="quiet bad" data-do="discard">Discard</button></div>`;
	let panel = null;
	function drawPause(mode = 'pause') {
		const on = R.s.paused && !R.s.done;
		if (!on) {
			panel?.remove();
			panel = null;
		} else if (!panel || panel.dataset.mode !== mode) {
			panel?.remove();
			panel = document.createElement('section');
			panel.className = 'paused';
			panel.dataset.mode = mode;
			panel.setAttribute('aria-label', 'Paused');
			panel.innerHTML = mode === 'ask' ? askHtml() : pauseHtml();
			K.$('#screen').append(panel);
			K.$('.go', panel).focus({ preventScroll: true });
		}
		K.$('#app').classList.toggle('is-paused', on);
	}

	/** The end of a ride: a picture, three numbers, each part with what it was, then save. */
	K.finish = (root, look = {}) => {
		const sum = R.sum();
		const w = R.ride.kind === 'workout';
		const big = w
			? [
					[F.clock(sum.time), '', 'Time'],
					[sum.np, 'W', 'Weighted power'],
					[sum.load, '', 'Load']
				]
			: [
					[F.km(sum.dist), 'km', 'Distance'],
					[F.clock(sum.time), '', 'Time'],
					[sum.up, 'm', 'Climbed']
				];
		const rows = sum.parts.filter((p) =>
			w ? p.part.name.startsWith('Rung') : R.ride.kind === 'climb' ? true : p.part.type === 'up'
		);
		const hits = rows.filter((r) => r.hit).length;
		const list = rows
			.map((r) => {
				const name = w
					? `${R.askText(r.part)} W for ${F.span(r.part.to - r.part.from)}`
					: `${r.part.name || F.farText(r.part.to - r.part.from)} at ${F.one(r.part.grade)}%`;
				if (!r.sec)
					return `<li><i style="background:${K.hue(r.part, look.zones, look.steeps)}"></i><span>${name}</span><b>--</b><em>Skipped</em></li>`;
				return `<li><i style="background:${K.hue(r.part, look.zones, look.steeps)}"></i><span>${name}</span><b>${w ? `${r.avg} W` : F.clock(r.sec)}</b>${w ? `<em class="${r.hit ? 'hit' : 'miss'}">${r.hit ? K.icon('check', 20) : ''}<span>${r.hit ? 'On target' : `${r.avg > r.goal ? '+' : '−'}${Math.abs(Math.round(r.avg - r.goal))} W`}</span></em>` : `<em>${r.avg} W</em>`}</li>`;
			})
			.join('');
		root.innerHTML = `<div class="fin">
			<canvas class="f-art" aria-hidden="true"></canvas>
			<div class="f-body">
				<h1>${look.say ? look.say(sum, hits, rows.length) : R.ride.name}</h1>
				<p class="f-line">${look.say ? '' : w ? `${hits} of ${rows.length} efforts on target` : `${sum.avg} W average, ${F.one((sum.dist / sum.time) * 3.6)} km/h`}</p>
				<dl class="f-big">${big.map(([v, u, l]) => `<div><dt>${l}</dt><dd>${v}${u ? `<small>${u}</small>` : ''}</dd></div>`).join('')}</dl>
				<ul class="f-list">${list}</ul>
			</div>
			<div class="f-act"><button class="go" data-do="save">Save ride</button><button class="quiet" data-do="throw">Discard</button></div>
		</div>`;
		const art = K.$('.f-art', root);
		return {
			frame: () =>
				look.art
					? look.art(art)
					: K.strip(art, { ahead: 1, mark: 'transparent', top: 10, ...(look.strip ?? {}) })
		};
	};

	/* ---------- the shell ---------- */
	const STATES = [
		['start', 'Start'],
		['workout', 'Workout'],
		['climb', 'Climb'],
		['outside', 'Outside'],
		['done', 'Finish']
	];
	let live = null;
	let lastRide = 'workout';
	let now = { p: null, state: '' };
	K.go = (state, id = now.p.id) => (location.hash = `${id}--${state}`);
	/** Begin a ride from the start screen, from its first second. */
	K.begin = (id) => {
		fresh = true;
		K.go(id);
	};
	let fresh = false;
	function render() {
		const [id, state = 'workout'] = location.hash.slice(1).split('--');
		const p = K.list.find((x) => x.id === id);
		const gallery = K.$('#gallery');
		const bar = K.$('#bar');
		const app = K.$('#app');
		gallery.hidden = !!p;
		bar.hidden = app.hidden = !p;
		document.body.classList.toggle('in-app', !!p);
		live = null;
		if (dialog.open) dialog.close();
		panel = null;
		R.off();
		K.sensorsChanged = null;
		if (!p) {
			K.$('#skin').textContent = '';
			document.title = 'Ride cockpit prototypes';
			return;
		}
		const same = now.p === p;
		now = { p, state };
		if (!same || !K.$('#skin').textContent) K.$('#skin').textContent = p.css;
		document.title = `${p.name}, ride cockpit prototype`;
		app.className = `${p.id} at-${state}`;
		app.innerHTML = `${state === 'start' ? K.nav() : ''}<div id="screen"></div>`;
		const screen = K.$('#screen');
		if (state === 'start') {
			R.load('workout');
			live = p.start(screen) ?? {};
			K.sensorsChanged = () => K.$$('.s-text', screen).forEach((el) => K.set(el, K.sensorText()));
		} else if (state === 'done') {
			if (!R.ride || R.s.t < 60 || !R.s.done || R.ride.id !== lastRide) R.load(lastRide, 1e9);
			live = p.done(screen) ?? {};
		} else {
			lastRide = state;
			if (fresh) R.load(state);
			else R.join(state);
			fresh = false;
			live = p.ride(screen) ?? {};
			R.on(() => {
				if (R.s.done && now.state !== 'done') return K.go('done');
				live?.tick?.();
				drawPause();
			});
			live.tick?.();
		}
		live.frame?.(0);
		drawBar();
		window.claude?.hot?.snapshot?.(() => ({ hash: location.hash }));
	}
	function drawBar() {
		const i = K.list.indexOf(now.p);
		const link = (p, icon, name) =>
			`<a href="#${p.id}--${now.state}" aria-label="${name}: ${p.name}">${K.icon(icon, 20)}</a>`;
		K.$('#bar').innerHTML = `<a class="all" href="#">All ten</a>
			<span class="who">${link(K.list.at(i - 1), 'left', 'Previous')}<b>${i + 1}. ${now.p.name}</b>${link(K.list[(i + 1) % K.list.length], 'right', 'Next')}</span>
			<span class="tabs">${STATES.map(([s, n]) => `<a href="#${now.p.id}--${s}"${s === now.state ? ' aria-current="true"' : ''}>${n}</a>`).join('')}</span>
			<select aria-label="Screen">${STATES.map(([s, n]) => `<option value="${s}"${s === now.state ? ' selected' : ''}>${n}</option>`).join('')}</select>
			<details><summary>Simulate</summary><div class="sim">
				<fieldset><legend>Legs</legend>${[
					[-1, 'Tired'],
					[0, 'Steady'],
					[1, 'Too strong']
				]
					.map(([v, n]) => `<button data-legs="${v}" aria-pressed="${R.legs === v}">${n}</button>`)
					.join('')}</fieldset>
				<fieldset><legend>Time</legend>${[
					[1, 'Real'],
					[8, '8×'],
					[40, '40×']
				]
					.map(([v, n]) => `<button data-warp="${v}" aria-pressed="${R.warp === v}">${n}</button>`)
					.join('')}</fieldset>
				<fieldset><legend>Heart rate strap</legend>${[
					[0, 'On'],
					[1, 'Lost']
				]
					.map(([v, n]) => `<button data-hr="${v}" aria-pressed="${R.noHr === !!v}">${n}</button>`)
					.join('')}</fieldset>
			</div></details>`;
	}

	const act = (what) => {
		if (what === 'setup') return K.setup();
		if (what === 'start') return K.begin(live?.pick?.() ?? 'workout');
		if (what.startsWith('begin-')) return K.begin(what.slice(6));
		if (what === 'finish') {
			R.finish();
			return;
		}
		if (what === 'ask') return drawPause('ask');
		if (what === 'keep') return R.do('resume');
		if (what === 'discard' || what === 'throw') return K.go('start');
		if (what === 'save') {
			const box = K.$('.f-act');
			box.innerHTML = `<p class="saved" role="status">${K.icon('check')}Saved on this device</p><button class="quiet" data-do="throw">Done</button>`;
			return;
		}
		if (live?.do?.(what)) return;
		R.do(what);
	};
	K.act = act;
	const KEYS = {
		workout: {
			ArrowLeft: 'back',
			ArrowRight: 'skip',
			ArrowUp: 'harder',
			ArrowDown: 'easier',
			'+': 'extend'
		},
		climb: { ArrowUp: 'gear-up', ArrowDown: 'gear-down', '+': 'level-up', '-': 'level-down' },
		outside: {}
	};
	K.start = () => {
		addEventListener('hashchange', render);
		document.addEventListener('click', (event) => {
			const el = event.target.closest('[data-do]');
			if (el) return act(el.dataset.do);
			const sim = event.target.closest('#bar button');
			if (!sim) {
				const open = K.$('#bar details[open]');
				if (open && !event.target.closest('#bar details')) open.open = false;
				return;
			}
			if (sim.dataset.legs) R.legs = Number(sim.dataset.legs);
			if (sim.dataset.warp) R.warp = Number(sim.dataset.warp);
			if (sim.dataset.hr) {
				R.noHr = sim.dataset.hr === '1';
				R.sensors[1].on = !R.noHr;
			}
			K.$$('button', sim.parentElement).forEach((b) => b.setAttribute('aria-pressed', b === sim));
		});
		K.$('#bar').addEventListener('change', (event) => K.go(event.target.value));
		addEventListener('keydown', (event) => {
			if (!now.p || !live || dialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
			if (event.target.closest?.('input, select, summary, #bar')) return;
			if (live.key?.(event.key)) return event.preventDefault();
			if (!KEYS[now.state]) return;
			if (event.key === ' ') {
				if (event.target.closest?.('button')) return;
				event.preventDefault();
				return R.do('pause');
			}
			const what = KEYS[now.state][event.key];
			if (!what) return;
			event.preventDefault();
			act(what);
		});
		let last = performance.now();
		const loop = (t) => {
			const dt = Math.min(0.25, (t - last) / 1000);
			last = t;
			if (live && now.p && KEYS[now.state]) R.run(dt);
			live?.frame?.(dt);
			requestAnimationFrame(loop);
		};
		render();
		requestAnimationFrame(loop);
	};
})();
