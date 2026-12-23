// SPDX-License-Identifier: Apache-2.0
// The ride behind the ten cockpit prototypes: one indoor workout, one indoor climb with virtual
// gears and one outdoor route, simulated second by second. Every number on screen is computed
// from those seconds, so screens, charts and the summary always agree. All data is invented.
(() => {
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const R = (window.R = { ftp: 250, kg: 84, warp: 1, legs: 0, noHr: false });
	R.clamp = clamp;
	const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

	const peeked = {};
	/** A ride's own shape, without riding it. */
	R.peek = (id) => (peeked[id] ??= { workout, climb, outside }[id]());

	/* ---------- words and numbers ---------- */
	const two = (n) => String(n).padStart(2, '0');
	const F = (window.F = {
		int: (v) => (v === null || v === undefined ? '--' : String(Math.round(v))),
		one: (v) => (v === null || v === undefined ? '--' : (Math.round(v * 10) / 10).toFixed(1)),
		clock: (s) => {
			s = Math.max(0, Math.round(s));
			const h = Math.floor(s / 3600);
			const m = Math.floor((s % 3600) / 60);
			return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
		},
		km: (m) => (m >= 99950 ? String(Math.round(m / 1000)) : (m / 1000).toFixed(1)),
		/** Short distances in metres, longer ones in kilometres: ['350', 'm'] or ['4.2', 'km']. */
		far: (m) =>
			m < 995 ? [String(Math.max(0, Math.round(m / 10) * 10)), 'm'] : [(m / 1000).toFixed(1), 'km'],
		farText: (m) => F.far(m).join(' '),
		/** A step's length as riders say it. */
		span: (s) => (s % 60 ? (s < 60 ? `${s} s` : F.clock(s)) : `${s / 60} min`)
	});

	const ZONES = [
		['Recovery', 0.55],
		['Endurance', 0.75],
		['Tempo', 0.9],
		['Threshold', 1.05],
		['VO₂max', 1.2],
		['Anaerobic', 1.5],
		['Sprint', 99]
	];
	R.zoneNames = ZONES.map((z) => z[0]);
	R.zoneTop = ZONES.map((z) => z[1]);
	R.zone = (watts) => {
		const p = Math.round((watts / R.ftp) * 100) / 100;
		return ZONES.findIndex((z) => p <= z[1]) + 1;
	};
	/** Four bands for the road: easy, steady, steep, very steep. */
	R.steep = (grade) => (grade < 3 ? 1 : grade < 6 ? 2 : grade < 9 ? 3 : 4);

	/* ---------- the workout ---------- */
	const W = (sec, p0, p1 = p0, name = '', cad = null) => ({ sec, p0, p1, name, cad });
	const PYRAMID = [
		W(480, 0.45, 0.7, 'Warm up'),
		W(60, 0.9, 0.9, 'Open the legs', 100),
		W(120, 0.5, 0.5, 'Easy'),
		W(120, 1.15, 1.15, 'Rung 1 of 7'),
		W(120, 0.5, 0.5, 'Easy'),
		W(180, 1.08, 1.08, 'Rung 2 of 7'),
		W(120, 0.5, 0.5, 'Easy'),
		W(240, 1.04, 1.04, 'Rung 3 of 7'),
		W(180, 0.5, 0.5, 'Easy'),
		W(300, 1, 1, 'Rung 4 of 7'),
		W(180, 0.5, 0.5, 'Easy'),
		W(240, 1.04, 1.04, 'Rung 5 of 7'),
		W(180, 0.5, 0.5, 'Easy'),
		W(180, 1.08, 1.08, 'Rung 6 of 7'),
		W(120, 0.5, 0.5, 'Easy'),
		W(120, 1.18, 1.18, 'Rung 7 of 7'),
		W(420, 0.6, 0.4, 'Cool down')
	];
	function workout() {
		let at = 0;
		const parts = PYRAMID.map((p) => {
			const part = { ...p, from: at, to: at + p.sec };
			at = part.to;
			return part;
		});
		return { id: 'workout', kind: 'workout', name: 'Pyramid', total: at, parts };
	}

	/* ---------- the climb ---------- */
	const RAMPS = [
		[600, 4.2],
		[700, 6.5],
		[500, 8.1],
		[900, 5.4],
		[400, 9.6],
		[800, 7.2],
		[300, 2.1],
		[900, 6.8],
		[600, 8.8],
		[700, 6.1],
		[500, 10.2],
		[600, 7.4],
		[900, 5.2]
	];
	/** Elevation every 10 m, softened so a grade changes over some 80 m, like a road. */
	function soften(raw, w) {
		return raw.map((_, i) => {
			let sum = 0;
			let n = 0;
			for (let k = -w; k <= w; k++)
				if (raw[i + k] !== undefined) {
					sum += raw[i + k];
					n++;
				}
			return sum / n;
		});
	}
	const STEP = 10;
	function road(ride, ele) {
		const last = ele.length - 1;
		ride.ele = (x) => {
			const f = clamp(x / STEP, 0, last);
			const i = Math.floor(f);
			return ele[i] + ((ele[i + 1] ?? ele[i]) - ele[i]) * (f - i);
		};
		ride.grade = (x) => {
			const a = clamp(x - 15, 0, ride.total);
			const b = clamp(x + 15, 0, ride.total);
			return b > a ? ((ride.ele(b) - ride.ele(a)) / (b - a)) * 100 : 0;
		};
		ride.low = Math.min(...ele);
		ride.high = Math.max(...ele);
		const up = [0];
		for (let i = 1; i <= last; i++) up.push(up[i - 1] + Math.max(0, ele[i] - ele[i - 1]));
		ride.up = (x) => up[Math.round(clamp(x / STEP, 0, last))];
		return ride;
	}
	function climb() {
		const total = RAMPS.reduce((n, r) => n + r[0], 0);
		const raw = [];
		let at = 0;
		let e = 612;
		const parts = [];
		for (const [len, grade] of RAMPS) {
			for (let d = 0; d < len; d += STEP) raw.push(e + (d * grade) / 100);
			parts.push({ from: at, to: at + len, grade, type: 'up', name: '' });
			e += (len * grade) / 100;
			at += len;
		}
		raw.push(e);
		const ride = { id: 'climb', kind: 'climb', name: 'Col de Valmerle', total, parts };
		return bands(road(ride, soften(raw, 4)));
	}

	/* ---------- the land and the outdoor route ---------- */
	/** Height of the invented land at a point in kilometres; the map and the route share it. */
	const HILLS = [
		[2.4, 9.2, 2.1, 190],
		[6.6, 10.4, 1.5, 120],
		[11.6, 8.6, 1.9, 235],
		[12.2, 3.0, 1.6, 150],
		[7.2, 5.6, 1.3, 95],
		[1.6, 3.4, 1.7, 130],
		[5.2, 1.2, 1.4, 90],
		[15.0, 5.8, 1.5, 120],
		[-0.6, 6.4, 1.2, 70],
		[9.2, 12.6, 1.8, 140],
		[-3.2, 1.2, 1.8, 130],
		[17.6, 1.4, 1.8, 170],
		[18.2, 9.8, 2.0, 150],
		[3.4, 13.8, 1.8, 160],
		[14.6, 13.4, 1.7, 110],
		[-3.4, 11.4, 1.9, 120],
		[9.6, -2.4, 1.7, 120]
	];
	R.land = (x, y) => {
		let h = 118 + 9 * Math.sin(x * 0.9 + 1) + 8 * Math.cos(y * 1.1 + 0.4);
		for (const [a, b, r, top] of HILLS) {
			const d = ((x - a) ** 2 + (y - b) ** 2) / (r * r);
			if (d < 9) h += top * Math.exp(-d);
		}
		return h;
	};
	R.landBox = { x0: -5, y0: -4, x1: 20, y1: 16 };
	const CORNERS = [
		[7.4, 3.3],
		[9.0, 2.0],
		[11.2, 2.3],
		[12.5, 3.9],
		[13.4, 5.6],
		[12.9, 7.2],
		[11.5, 8.0],
		[10.4, 9.4],
		[8.6, 9.6],
		[7.2, 9.7],
		[5.9, 10.2],
		[4.5, 9.3],
		[3.2, 8.7],
		[2.0, 7.6],
		[1.7, 5.9],
		[2.7, 4.7],
		[2.4, 3.2],
		[3.8, 2.2],
		[5.4, 2.6]
	];
	function outside() {
		const r = rng(77);
		const pts = [];
		const n = CORNERS.length;
		for (let i = 0; i < n; i++) {
			const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => CORNERS[(i + k + n) % n]);
			for (let s = 0; s < 60; s++) {
				const t = s / 60;
				const c = (k) =>
					0.5 *
					(2 * p1[k] +
						(p2[k] - p0[k]) * t +
						(2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
						(3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
				pts.push([c(0), c(1)]);
			}
		}
		const phase = [r() * 6, r() * 6];
		for (let i = 0; i < pts.length; i++) {
			const a = (i / pts.length) * Math.PI * 2;
			pts[i][0] += 0.07 * Math.sin(a * 31 + phase[0]) + 0.04 * Math.sin(a * 67);
			pts[i][1] += 0.07 * Math.cos(a * 27 + phase[1]) + 0.04 * Math.cos(a * 59);
		}
		pts.push([...pts[0]]);
		const far = [0];
		for (let i = 1; i < pts.length; i++)
			far.push(
				far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * 1000
			);
		const total = Math.floor(far[far.length - 1] / STEP) * STEP;
		const line = [];
		let j = 1;
		for (let d = 0; d <= total; d += STEP) {
			while (j < far.length - 1 && far[j] < d) j++;
			const f = clamp((d - far[j - 1]) / (far[j] - far[j - 1] || 1), 0, 1);
			line.push([
				pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f,
				pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f
			]);
		}
		const ele = soften(
			line.map((p) => R.land(p[0], p[1])),
			12
		);
		const ride = road({ id: 'outside', kind: 'outside', name: 'Valley loop', total, line }, ele);
		ride.where = (x) => {
			const f = clamp(x / STEP, 0, line.length - 1);
			const i = Math.floor(f);
			const a = line[i];
			const b = line[i + 1] ?? a;
			return [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)];
		};
		// Parts as a rider would tell them: up, down, flat. Short ones join their neighbour.
		const kind = (g) => (g > 2.2 ? 'up' : g < -2.2 ? 'down' : 'flat');
		let parts = [];
		for (let x = 0; x < total; x += 100) {
			const a = clamp(x - 150, 0, total);
			const b = clamp(x + 250, 0, total);
			const type = kind(((ride.ele(b) - ride.ele(a)) / (b - a)) * 100);
			const last = parts[parts.length - 1];
			if (last?.type === type) last.to = Math.min(total, x + 100);
			else parts.push({ type, from: x, to: Math.min(total, x + 100) });
		}
		for (let again = true; again;) {
			again = false;
			const i = parts.findIndex((p) => p.to - p.from < 700);
			if (i >= 0 && parts.length > 1) {
				const into = parts[i - 1] ?? parts[i + 1];
				into.from = Math.min(into.from, parts[i].from);
				into.to = Math.max(into.to, parts[i].to);
				parts.splice(i, 1);
				parts = parts.reduce((out, p) => {
					const last = out[out.length - 1];
					if (last?.type === p.type) last.to = p.to;
					else out.push(p);
					return out;
				}, []);
				again = true;
			}
		}
		const names = ['Côte du Bois Rond', 'Haute Folie', 'Mont Clair', 'Les Tilleuls', 'La Garde'];
		let k = 0;
		for (const p of parts) {
			p.grade = ((ride.ele(p.to) - ride.ele(p.from)) / (p.to - p.from)) * 100;
			p.name = p.type === 'up' ? names[k++ % names.length] : p.type === 'down' ? 'Descent' : 'Flat';
		}
		ride.parts = parts;
		return bands(ride);
	}

	/** The road in pieces of one steepness, cut every 100 m, for colouring. */
	function bands(ride) {
		const out = [];
		for (let x = 0; x < ride.total; x += 100) {
			const to = Math.min(ride.total, x + 100);
			const grade = ((ride.ele(to) - ride.ele(x)) / Math.max(1, to - x)) * 100;
			const steep = R.steep(grade);
			const last = out[out.length - 1];
			if (last?.steep === steep) last.to = to;
			else out.push({ from: x, to, steep });
		}
		ride.bands = out;
		return ride;
	}

	/* ---------- road physics: same shape as the app's road model ---------- */
	const drag = (v, grade) => {
		const s = grade / 100;
		return v * (R.kg * 9.81 * (s / Math.sqrt(1 + s * s) + 0.004) + 0.5 * 1.2 * 0.3 * v * v);
	};
	function speedFor(power, grade) {
		let lo = 0.5;
		let hi = 25;
		for (let i = 0; i < 24; i++) {
			const mid = (lo + hi) / 2;
			if (drag(mid, grade) > power) hi = mid;
			else lo = mid;
		}
		return lo;
	}

	/* ---------- the ride itself ---------- */
	const LOOK = { workout: 1706, climb: 5290, outside: 11300 };
	const subs = [];
	R.on = (fn) => subs.push(fn);
	R.off = () => (subs.length = 0);
	const tell = () => {
		for (const fn of [...subs]) fn();
	};

	/** Load a ride; `at` is where to join it, in its own unit (seconds or metres). */
	R.load = (id, at = 0) => {
		const ride = { workout, climb, outside }[id]();
		R.ride = ride;
		R.s = {
			x: 0,
			t: 0,
			paused: false,
			done: false,
			bias: 100,
			gear: 9,
			level: 50,
			power: id === 'workout' ? 100 : 190,
			hr: 104,
			cad: 88,
			v: 0,
			trace: [],
			touched: -99,
			noise: rng(4242),
			wander: 0
		};
		acc = 0;
		const keep = R.legs;
		R.legs = 0;
		while (R.s.x < at && !R.s.done) step();
		R.legs = keep;
		view();
		settle();
		tell();
	};
	R.join = (id) => R.load(id, LOOK[id]);

	const watts = (p, share) => Math.round((p.p0 + (p.p1 - p.p0) * share) * R.ftp * (R.s.bias / 100));
	/** Watts a part asks for: one number, or its start and end for a ramp. */
	R.ask = (part) => [watts(part, 0), watts(part, 1)];
	R.askText = (part) => {
		const [a, b] = R.ask(part);
		return a === b ? `${a}` : `${a} to ${b}`;
	};
	R.partAt = (x) => {
		const i = R.ride.parts.findIndex((p) => x < p.to);
		return i < 0 ? R.ride.parts.length - 1 : i;
	};
	R.length = (part) =>
		R.ride.kind === 'workout' ? F.span(part.to - part.from) : F.farText(part.to - part.from);

	function step() {
		const { s, ride } = R;
		const wob = () => s.noise() + s.noise() - 1;
		s.wander = s.wander * 0.93 + wob() * 1.6;
		if (ride.kind === 'workout') {
			const part = ride.parts[R.partAt(s.x)];
			const goal = watts(part, clamp((s.x - part.from) / (part.to - part.from), 0, 1));
			const want = goal * (R.legs < 0 ? 0.87 : R.legs > 0 ? 1.1 : 1);
			s.power += (want - s.power) * 0.42;
			s.now = Math.max(0, s.power + s.wander * 1.1 + wob() * 5);
			s.cad += ((part.cad ?? (part.p0 > 0.8 ? 92 : 86)) - s.cad) * 0.2 + wob() * 1.4;
			s.x += 1;
		} else {
			const grade = ride.grade(s.x);
			const out = ride.kind === 'outside';
			const base = out
				? grade > 2
					? 236
					: grade < -3
						? 30
						: grade < -1.2
							? 110
							: 186
				: 232 + (grade - 6) * 5;
			const want = base * (R.legs < 0 ? 0.82 : R.legs > 0 ? 1.18 : 1);
			s.power += (want - s.power) * 0.16;
			s.now = Math.max(0, s.power + s.wander * 2.4 + wob() * 9);
			const push = Math.max(s.now, 4);
			const goal = Math.min(speedFor(push, grade), out ? 15.6 : 25);
			s.v += (goal - s.v) * (out ? 0.12 : 0.25);
			s.v = Math.max(1.4, s.v);
			if (out) s.cad += ((s.now < 60 ? 0 : 88) - s.cad) * 0.25 + (s.now < 60 ? 0 : wob() * 1.4);
			else {
				// The simulated rider shifts for the slope, unless you just shifted yourself.
				const spin = (g) => (s.v / (2.1 * R.ratio(g))) * 60;
				if (s.t - s.touched > 20) {
					if (spin(s.gear) < 74 && s.gear > 1) s.gear--;
					else if (spin(s.gear) > 94 && s.gear < 24) s.gear++;
				}
				s.cad += (spin(s.gear) - s.cad) * 0.5 + wob() * 0.8;
			}
			s.x += s.v;
		}
		s.cad = Math.max(0, s.cad);
		s.hr += (86 + 80 * Math.min(1.25, s.power / R.ftp) - s.hr) / 32 + wob() * 0.35;
		s.t += 1;
		s.trace.push({ x: s.x, p: s.now, h: s.hr, c: s.cad, v: s.v });
		if (s.x >= ride.total) {
			s.x = ride.total;
			s.done = true;
		}
	}
	/** The app's own table: 24 ratios from 0.75 to 4.8, evenly spread. */
	R.ratio = (gear) => 0.75 * (4.8 / 0.75) ** ((gear - 1) / 23);

	const mean = (list, key, n = list.length) => {
		const from = Math.max(0, list.length - n);
		let sum = 0;
		for (let i = from; i < list.length; i++) sum += list[i][key];
		return list.length ? sum / (list.length - from) : 0;
	};

	/** Everything a screen may show right now; null means there is no reading. */
	function view() {
		const { s, ride } = R;
		const i = R.partAt(s.x);
		const part = ride.parts[i];
		const next = ride.parts[i + 1] ?? null;
		const inPart = s.x - part.from;
		const indoorSteps = ride.kind === 'workout';
		const target = indoorSteps ? watts(part, clamp(inPart / (part.to - part.from), 0, 1)) : null;
		const since = s.trace.filter((r) => r.x > part.from);
		const power = Math.round(mean(s.trace, 'p', 3));
		const off = target === null ? null : power - target;
		const slack = target === null ? 0 : Math.max(8, target * 0.05);
		const upLeft = ride.up ? ride.up(ride.total) - ride.up(s.x) : null;
		R.v = {
			kind: ride.kind,
			i,
			part,
			next,
			inPart,
			partLeft: Math.max(0, part.to - s.x),
			partDone: clamp(inPart / (part.to - part.from), 0, 1),
			done: s.x / ride.total,
			left: ride.total - s.x,
			t: s.t,
			power,
			target,
			off,
			feel: off === null ? null : off < -slack ? 'under' : off > slack ? 'over' : 'on',
			zone: R.zone(power),
			goalZone: R.zone(target ?? power),
			hr: R.noHr ? null : Math.round(s.hr),
			cad: Math.round(s.cad),
			kmh: indoorSteps ? null : s.v * 3.6,
			avgKmh: indoorSteps || !s.t ? null : (s.x / s.t) * 3.6,
			grade: ride.grade ? ride.grade(s.x) : null,
			ele: ride.ele ? ride.ele(s.x) : null,
			up: ride.up ? ride.up(s.x) : null,
			upLeft,
			partAvg: since.length ? Math.round(mean(since, 'p')) : null,
			avg: s.trace.length ? Math.round(mean(s.trace, 'p')) : null,
			// At today's speed for the climb, not a promise: distance left over average speed.
			eta: indoorSteps || !s.t ? null : (ride.total - s.x) / (s.x / s.t),
			soon: indoorSteps && !!next && part.to - s.x <= 10
		};
	}

	/* ---------- time ---------- */
	let acc = 0;
	const E = (R.e = { x: 0, power: 0, ratio: 1, grade: 0, hr: 0, cad: 0 });
	function settle() {
		Object.assign(E, {
			x: R.s.x,
			power: R.v.power,
			ratio: R.v.target ? R.v.power / R.v.target : 1,
			grade: R.v.grade ?? 0,
			target: R.v.target ?? 0,
			hr: R.v.hr ?? 0,
			cad: R.v.cad
		});
	}
	/** Advance by real seconds. Text follows once a second, shapes glide in between. */
	R.run = (dt) => {
		const { s } = R;
		if (!s.paused && !s.done) {
			acc += Math.min(dt, 0.25) * R.warp;
			let told = false;
			while (acc >= 1 && !s.done) {
				step();
				acc -= 1;
				told = true;
			}
			if (told) {
				view();
				tell();
			}
		}
		const pace = R.ride.kind === 'workout' ? 1 : s.v;
		const x = Math.min(R.ride.total, s.x + (s.paused || s.done ? 0 : acc * pace));
		const k = 1 - Math.exp(-dt * 3.2);
		E.x =
			Math.abs(x - E.x) > pace * 40 * Math.max(1, R.warp)
				? x
				: E.x + (x - E.x) * Math.min(1, k * 3);
		const v = R.v;
		E.power += (v.power - E.power) * k;
		E.target += ((v.target ?? 0) - E.target) * k;
		E.ratio += ((v.target ? v.power / v.target : 1) - E.ratio) * k;
		E.grade += ((v.grade ?? 0) - E.grade) * k;
		E.hr += ((v.hr ?? 0) - E.hr) * k;
		E.cad += (v.cad - E.cad) * k;
	};

	/* ---------- what the rider can do ---------- */
	R.do = (what) => {
		const { s, ride } = R;
		const w = ride.kind === 'workout';
		const v = R.v;
		if (what === 'pause') s.paused = !s.paused;
		else if (what === 'resume') s.paused = false;
		else if (what === 'skip' && w) s.x = v.part.to;
		else if (what === 'back' && w)
			s.x = v.inPart > 3 ? v.part.from : (ride.parts[v.i - 1]?.from ?? 0);
		else if (what === 'extend' && w) {
			ride.parts.slice(v.i).forEach((p, k) => {
				if (k) p.from += 60;
				p.to += 60;
			});
			ride.total += 60;
		} else if (what === 'harder' && w) s.bias = Math.min(125, s.bias + 1);
		else if (what === 'easier' && w) s.bias = Math.max(75, s.bias - 1);
		else if (what === 'gear-up' || what === 'gear-down') {
			s.gear = clamp(s.gear + (what === 'gear-up' ? 1 : -1), 1, 24);
			s.touched = s.t;
		} else if (what === 'level-up') s.level = Math.min(100, s.level + 10);
		else if (what === 'level-down') s.level = Math.max(0, s.level - 10);
		else return false;
		if (s.x >= ride.total) s.done = true;
		view();
		tell();
		return true;
	};
	/** Sliders: workout intensity 75 to 125%, how much of the slope you feel 0 to 100%. */
	R.setBias = (v) => {
		R.s.bias = clamp(Math.round(v), 75, 125);
		view();
		tell();
	};
	R.setLevel = (v) => {
		R.s.level = clamp(Math.round(v / 10) * 10, 0, 100);
		tell();
	};
	/** Jump to a part of the workout. */
	R.jump = (i) => {
		if (R.ride.kind !== 'workout') return;
		R.s.x = R.ride.parts[i].from;
		view();
		tell();
	};
	R.finish = () => {
		R.s.done = true;
		tell();
	};

	/* ---------- afterwards ---------- */
	R.sum = () => {
		const { s, ride } = R;
		const tr = s.trace;
		const avg = mean(tr, 'p');
		let fourth = 0;
		let roll = 0;
		tr.forEach((r, i) => {
			roll += r.p - (tr[i - 30]?.p ?? 0);
			fourth += (roll / Math.min(30, i + 1)) ** 4;
		});
		const np = (fourth / Math.max(1, tr.length)) ** 0.25;
		const parts = ride.parts
			.filter((p) => p.from < s.x)
			.map((p) => {
				const rows = tr.filter((r) => r.x > p.from && r.x <= p.to);
				// The first ten seconds are the trainer catching up, not the rider missing.
				const steady = rows.length > 25 ? rows.slice(10) : rows;
				const got = mean(steady, 'p');
				const goal = ride.kind === 'workout' ? (R.ask(p)[0] + R.ask(p)[1]) / 2 : null;
				return {
					part: p,
					sec: rows.length,
					// A step that was skipped has no reading, which is not the same as 0 W.
					avg: rows.length ? Math.round(got) : null,
					hr: rows.length ? Math.round(mean(rows, 'h')) : null,
					goal,
					hit: goal === null ? null : Math.abs(got - goal) <= Math.max(8, goal * 0.05)
				};
			});
		return {
			time: s.t,
			avg: Math.round(avg),
			np: Math.round(np),
			load: Math.round((s.t * np * np) / (R.ftp * R.ftp * 36)),
			kj: Math.round((avg * s.t) / 1000),
			dist: ride.kind === 'workout' ? null : s.x,
			up: ride.up ? Math.round(ride.up(s.x)) : null,
			hr: Math.round(mean(tr, 'h')),
			parts
		};
	};

	/** 0 to 1: how high the picture of this ride stands at x. */
	R.high = (x) => {
		const { ride } = R;
		if (ride.kind === 'workout') {
			const p = ride.parts[R.partAt(Math.min(x, ride.total - 1))];
			const f = clamp((x - p.from) / (p.to - p.from), 0, 1);
			return (p.p0 + (p.p1 - p.p0) * f) / 1.3;
		}
		return 0.14 + 0.82 * ((ride.ele(x) - ride.low) / (ride.high - ride.low));
	};

	/** What the start screens offer. */
	R.menu = [
		{
			id: 'workout',
			name: 'Pyramid',
			when: 'Today in your plan',
			big: '56',
			unit: 'min',
			line: 'Seven efforts, 2 to 5 minutes',
			short: '56 min',
			load: 70
		},
		{
			id: 'climb',
			name: 'Col de Valmerle',
			when: 'Climb indoors',
			big: '8.4',
			unit: 'km',
			line: '561 m up at 6.7%',
			short: '8.4 km at 6.7%'
		},
		{
			id: 'outside',
			name: 'Valley loop',
			when: 'Ride outside',
			big: '40',
			unit: 'km',
			line: 'Saved route, GPS on',
			short: '40 km'
		}
	];
	const o = outside();
	const c = climb();
	const up = Math.round(o.up(o.total) / 10) * 10;
	Object.assign(R.menu[2], {
		big: String(Math.round(o.total / 1000)),
		short: `${Math.round(o.total / 1000)} km, ${up} m up`,
		line: `${up} m up, ${o.parts.filter((p) => p.type === 'up').length} climbs`
	});
	const cu = Math.round(c.up(c.total));
	Object.assign(R.menu[1], {
		line: `${cu} m up at ${F.one(cu / (c.total / 100))}%`,
		short: `${F.km(c.total)} km at ${F.one(cu / (c.total / 100))}%`
	});
	R.sensors = [
		{ id: 'trainer', name: 'Trainer', what: 'KICKR Core', on: true },
		{ id: 'heart', name: 'Heart rate', what: 'Chest strap', on: true },
		{ id: 'shift', name: 'Shifter', what: 'Not connected', on: false }
	];
})();
