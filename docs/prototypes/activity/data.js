// SPDX-License-Identifier: Apache-2.0
// Three invented activities shared by the ten activity-page prototypes: an outdoor ride with
// GPS and power, an indoor workout without GPS, and a run without power. A small simulation
// makes the seconds; every number on screen is then computed from those seconds, so charts,
// tables and sentences always agree. Places and dates are made up.
(() => {
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const bell = (r) => r() + r() + r() - 1.5;

	/* ---------- terrain ---------- */
	/** Elevation by km from a few corner points, smoothed so grades change like real roads. */
	function profile(points, wave = 1.2) {
		const len = points[points.length - 1][0];
		const step = 0.02;
		const n = Math.round(len / step) + 1;
		const raw = Array.from({ length: n }, (_, i) => {
			const d = i * step;
			let j = 1;
			while (j < points.length - 1 && points[j][0] < d) j++;
			const [d0, e0] = points[j - 1];
			const [d1, e1] = points[j];
			const f = clamp((d - d0) / (d1 - d0), 0, 1);
			return (
				e0 +
				(e1 - e0) * f +
				(Math.sin(d * 1.7 + 1) + 0.55 * Math.sin(d * 4.1) + 0.3 * Math.sin(d * 7.9 + 2)) * wave
			);
		});
		const w = Math.round(0.22 / step);
		const smooth = raw.map((_, i) => {
			let sum = 0;
			let count = 0;
			for (let k = -w; k <= w; k++)
				if (raw[i + k] !== undefined) {
					sum += raw[i + k];
					count++;
				}
			return sum / count;
		});
		const at = (d) => {
			const x = clamp(d / step, 0, n - 1);
			const i = Math.floor(x);
			return smooth[i] + ((smooth[i + 1] ?? smooth[i]) - smooth[i]) * (x - i);
		};
		return { len, at, grade: (d) => (at(d + 0.03) - at(d - 0.03)) / 60 };
	}

	/** A closed road through control points, addressed by the share of its length. */
	function loop(points, wiggle, seed) {
		const r = rng(seed);
		const out = [];
		const n = points.length;
		for (let i = 0; i < n; i++) {
			const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
			for (let s = 0; s < 40; s++) {
				const t = s / 40;
				const c = (k) =>
					0.5 *
					(2 * p1[k] +
						(p2[k] - p0[k]) * t +
						(2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
						(3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
				out.push([c(0), c(1)]);
			}
		}
		const phase = [r() * 6, r() * 6, r() * 6];
		const bent = out.map(([x, y], i) => {
			const a = (i / out.length) * Math.PI * 2;
			return [
				x + wiggle * (Math.sin(a * 17 + phase[0]) + 0.6 * Math.sin(a * 41 + phase[1])),
				y + wiggle * (Math.cos(a * 19 + phase[2]) + 0.6 * Math.cos(a * 37 + phase[0]))
			];
		});
		bent.push(bent[0]);
		const cum = [0];
		for (let i = 1; i < bent.length; i++)
			cum.push(cum[i - 1] + Math.hypot(bent[i][0] - bent[i - 1][0], bent[i][1] - bent[i - 1][1]));
		const total = cum[cum.length - 1];
		return (f) => {
			const want = clamp(f, 0, 1) * total;
			let lo = 0;
			let hi = cum.length - 1;
			while (hi - lo > 1) {
				const mid = (lo + hi) >> 1;
				if (cum[mid] <= want) lo = mid;
				else hi = mid;
			}
			const g = (want - cum[lo]) / (cum[hi] - cum[lo] || 1);
			return [
				bent[lo][0] + (bent[hi][0] - bent[lo][0]) * g,
				bent[lo][1] + (bent[hi][1] - bent[lo][1]) * g
			];
		};
	}

	/* ---------- seconds ---------- */
	const blank = () => ({
		d: [],
		power: [],
		hr: [],
		cad: [],
		speed: [],
		ele: [],
		grade: [],
		target: []
	});

	function simRide({ seed, terrain, effort, legs = 1, heart = 0 }) {
		const r = rng(seed);
		const s = blank();
		const m = 86;
		let d = 0;
		let v = 6;
		let hr = 98;
		let noise = 0;
		let slow = 0;
		let easy = 120;
		while (d < terrain.len - 0.01 && s.d.length < 20000) {
			const g = terrain.grade(d);
			const want = effort(d, g) * legs;
			noise = noise * 0.86 + bell(r) * 0.085;
			slow = slow * 0.995 + bell(r) * 0.009;
			const p = want < 15 ? 0 : Math.max(0, want * (1 + noise + slow));
			const drag = m * 9.81 * (g + 0.005) + 0.5 * 1.2 * 0.33 * v * v;
			v = clamp(v + ((p * 0.97) / Math.max(v, 1.6) - drag) / m, 1.6, 16.2);
			d += v / 1000;
			easy += (p - easy) / 28;
			const goal = 86 + heart + easy * 0.305 + (d / terrain.len) * 6;
			hr += (goal - hr) / (goal > hr ? 34 : 52);
			s.d.push(d);
			s.power.push(p);
			s.hr.push(hr + bell(r) * 0.8);
			s.cad.push(p < 5 ? 0 : (g > 0.075 ? 66 : g > 0.03 ? 77 : 89) + bell(r) * 4 + slow * 20);
			s.speed.push(v * 3.6);
			s.ele.push(terrain.at(d));
			s.grade.push(g * 100);
			s.target.push(null);
		}
		return s;
	}

	function simRun({ seed, terrain, pace, heart = 0 }) {
		const r = rng(seed);
		const s = blank();
		let d = 0;
		let v = 2.6;
		let hr = 104;
		let slow = 0;
		while (d < terrain.len - 0.003 && s.d.length < 9000) {
			const g = terrain.grade(d);
			slow = slow * 0.99 + bell(r) * 0.006;
			const want = (1000 / pace(d)) * (1 - g * 2.6) * (1 + slow);
			v += (want - v) / 6 + bell(r) * 0.035;
			d += v / 1000;
			const goal = 66 + heart + v * 25.5 * (1 + g * 2.2) + (d / terrain.len) * 5;
			hr += (goal - hr) / 42;
			s.d.push(d);
			s.power.push(null);
			s.hr.push(hr + bell(r) * 0.8);
			s.cad.push(168 + (v - 3) * 9 + bell(r) * 2.5);
			s.speed.push(v * 3.6);
			s.ele.push(terrain.at(d));
			s.grade.push(g * 100);
			s.target.push(null);
		}
		return s;
	}

	function simIndoor({ seed, steps, heart = 0 }) {
		const r = rng(seed);
		const s = blank();
		let hr = 88;
		let easy = 80;
		let noise = 0;
		const total = steps.reduce((sum, step) => sum + step.sec, 0);
		for (const step of steps)
			for (let i = 0; i < step.sec; i++) {
				const target = step.to ? step.w + ((step.to - step.w) * i) / step.sec : step.w;
				noise = noise * 0.8 + bell(r) * 0.03;
				const ramp = Math.min(1, 0.6 + i / 12);
				const fade = 1 + (step.fade ?? 0) * (i / step.sec);
				const p = target * step.hold * fade * (1 + noise) * (step.w > 200 ? ramp : 1);
				easy += (p - easy) / 26;
				const goal = 80 + heart + easy * 0.325 + (s.d.length / total) * 8;
				hr += (goal - hr) / (goal > hr ? 36 : 48);
				s.d.push(null);
				s.power.push(p);
				s.hr.push(hr + bell(r) * 0.7);
				s.cad.push((step.w > 200 ? 91 : 86) + bell(r) * 3);
				s.speed.push(null);
				s.ele.push(null);
				s.grade.push(null);
				s.target.push(target);
			}
		return s;
	}

	/* ---------- calculations ---------- */
	const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
	const real = (list) => list.filter((v) => v !== null);

	function normalized(power) {
		if (power.length < 30) return mean(power);
		let sum = 0;
		let fourth = 0;
		let count = 0;
		for (let i = 0; i < power.length; i++) {
			sum += power[i];
			if (i >= 30) sum -= power[i - 30];
			if (i >= 29) {
				fourth += (sum / 30) ** 4;
				count++;
			}
		}
		return (fourth / count) ** 0.25;
	}

	const POWER_ZONES = [
		['Recovery', 0],
		['Endurance', 0.55],
		['Tempo', 0.75],
		['Threshold', 0.9],
		['VO₂max', 1.05],
		['Anaerobic', 1.2],
		['Sprint', 1.5]
	];
	const HR_ZONES = [
		['Recovery', 0],
		['Endurance', 0.82],
		['Tempo', 0.89],
		['Threshold', 0.95],
		['Above', 1.02]
	];

	function build(base, raw) {
		const n = raw.d.length;
		const has = {
			power: raw.power[0] !== null,
			gps: raw.d[0] !== null,
			target: raw.target.some((v) => v !== null)
		};
		const defs = has.power ? POWER_ZONES : HR_ZONES;
		const basis = has.power ? base.ftp : base.lthr;
		const source = has.power ? raw.power : raw.hr;
		const zoneOf = (value) => {
			let z = 0;
			while (z < defs.length - 1 && value >= defs[z + 1][1] * basis) z++;
			return z;
		};

		function stats(from = 0, to = n) {
			const cut = (key) => real(raw[key].slice(from, to));
			const power = cut('power');
			const hr = cut('hr');
			const cad = cut('cad').filter((v) => v > 0);
			const speed = cut('speed');
			const ele = cut('ele');
			let gain = null;
			if (ele.length) {
				gain = 0;
				for (let i = 1; i < ele.length; i++) if (ele[i] > ele[i - 1]) gain += ele[i] - ele[i - 1];
			}
			const sec = to - from;
			const dist = has.gps ? raw.d[to - 1] - (from ? raw.d[from - 1] : 0) : null;
			const avgPower = mean(power);
			const np = power.length ? normalized(power) : null;
			const intensity = np === null ? null : np / base.ftp;
			const avgSpeed = dist === null ? null : (dist / sec) * 3600;
			return {
				sec,
				dist,
				gain,
				avgPower,
				np,
				maxPower: power.length ? Math.max(...power) : null,
				avgHr: mean(hr),
				maxHr: hr.length ? Math.max(...hr) : null,
				avgCad: mean(cad),
				avgSpeed,
				maxSpeed: speed.length ? Math.max(...speed) : null,
				pace: avgSpeed ? 3600 / avgSpeed : null,
				grade: ele.length ? ((ele[ele.length - 1] - ele[0]) / (dist * 1000)) * 100 : null,
				target: has.target ? mean(cut('target')) : null,
				work: power.length ? power.reduce((a, b) => a + b, 0) / 1000 : null,
				intensity,
				variability: np === null ? null : np / avgPower
			};
		}

		const whole = stats();
		const load = has.power
			? (whole.sec / 36) * whole.intensity ** 2
			: (whole.sec / 36) * (base.thresholdPace / whole.pace) ** 2;
		const half = Math.floor(n / 2);
		/* Heart rate against output, second half beside first; coasting left out. */
		const ratio = (from, to) => {
			const out = has.power ? raw.power : raw.speed;
			let a = 0;
			let b = 0;
			for (let i = from; i < to; i++)
				if (out[i] > (has.power ? 100 : 0)) {
					a += out[i];
					b += raw.hr[i];
				}
			return a / b;
		};
		const drift = (1 - ratio(half, n) / ratio(0, half)) * 100;

		const zones = defs.map(([name, low], i) => ({
			z: i + 1,
			name,
			low: Math.round(low * basis),
			high: i < defs.length - 1 ? Math.round(defs[i + 1][1] * basis) - 1 : null,
			sec: 0
		}));
		for (const value of source) zones[zoneOf(value)].sec++;

		/* Best average per duration, and where it happened. */
		const curve = has.power
			? [5, 30, 60, 300, 600, 1200, 3600]
					.filter((sec) => sec < n)
					.map((sec, i) => {
						let sum = 0;
						let best = 0;
						let at = 0;
						for (let k = 0; k < n; k++) {
							sum += raw.power[k];
							if (k >= sec) sum -= raw.power[k - sec];
							if (k >= sec - 1 && sum / sec > best) {
								best = sum / sec;
								at = k - sec + 1;
							}
						}
						return { sec, watts: best, from: at, to: at + sec, before: best * base.beforeCurve[i] };
					})
			: [];

		/* Averages in at most ~720 steps for drawing. */
		const step = Math.max(1, Math.ceil(n / 720));
		const s = { t: [] };
		for (const key of Object.keys(raw)) s[key] = [];
		for (let i = 0; i < n; i += step) {
			s.t.push(i);
			for (const key of Object.keys(raw)) {
				const part = real(raw[key].slice(i, i + step));
				s[key].push(part.length ? (key === 'd' ? part[0] : mean(part)) : null);
			}
		}
		const timeAt = (km) => {
			let lo = 0;
			let hi = n - 1;
			while (lo < hi) {
				const mid = (lo + hi) >> 1;
				if (raw.d[mid] < km) lo = mid + 1;
				else hi = mid;
			}
			return lo;
		};
		return {
			...base,
			n,
			raw,
			s,
			step,
			has,
			stats,
			whole,
			load,
			drift,
			zones,
			zoneOf,
			curve,
			timeAt,
			xy: base.road ? (t) => base.road(raw.d[clamp(Math.round(t), 0, n - 1)] / base.km) : null
		};
	}

	/* ---------- ride ---------- */
	const hills = [
		[0, 112],
		[2.6, 121],
		[4.4, 158],
		[6.2, 134],
		[9, 128],
		[11.2, 171],
		[12.6, 150],
		[14, 146],
		[14.8, 184],
		[15.5, 232],
		[16.6, 292],
		[17.6, 288],
		[18.6, 236],
		[19.8, 214],
		[21.4, 158],
		[24, 176],
		[26, 149],
		[28, 152],
		[29.1, 208],
		[30.2, 246],
		[31.4, 326],
		[32.3, 368],
		[33.2, 430],
		[34.2, 421],
		[35.4, 366],
		[36.6, 352],
		[38.2, 270],
		[39.4, 262],
		[41, 188],
		[43.6, 201],
		[45.2, 236],
		[47, 208],
		[47.6, 262],
		[48.4, 342],
		[49.4, 334],
		[50.6, 268],
		[52, 244],
		[53.6, 176],
		[56.4, 191],
		[58.6, 150],
		[62, 112]
	];
	const rideTerrain = profile(hills, 2.2);
	const rideRoad = loop(
		[
			[0.12, 0.66],
			[0.21, 0.52],
			[0.3, 0.38],
			[0.24, 0.2],
			[0.42, 0.1],
			[0.6, 0.15],
			[0.68, 0.32],
			[0.86, 0.3],
			[1.06, 0.2],
			[1.18, 0.4],
			[1.1, 0.6],
			[0.94, 0.64],
			[0.9, 0.8],
			[0.7, 0.92],
			[0.52, 0.84],
			[0.44, 0.7],
			[0.26, 0.78]
		],
		0.0045,
		77
	);
	const climbsAt = [
		['Côte de la Haie', 14, 16.6],
		['Côte des Tilleuls', 28, 33.2],
		['Mur du Loup', 47, 48.4]
	];
	const rideEffort = (d, g) => {
		if (d > 14 && d < 16.6) return 256;
		if (d > 28 && d < 33.2) return 270 - (d - 28) * 2.2;
		if (d > 47 && d < 48.4) return 322;
		if (g < -0.04) return 0;
		if (g < -0.022) return 70;
		if (g < -0.008) return 138;
		return (d > 48.4 ? 184 : 176) + Math.max(0, g) * 1500;
	};
	const rideBase = {
		id: 'ride',
		sport: 'Ride',
		title: 'Three hills loop',
		when: 'Sat 12 Dec 2026',
		day: 'Saturday 12 December',
		time: '09:12',
		km: 62,
		ftp: 265,
		road: rideRoad,
		beforeCurve: [1.09, 1.12, 1.02, 0.985, 1.01, 0.955, 1.035],
		guess: 7,
		older: 'Run, Thu 10 Dec',
		newer: '3 × 12 min threshold, Tue 15 Dec'
	};
	const ride = build(
		rideBase,
		simRide({ seed: 4242, terrain: rideTerrain, effort: rideEffort, legs: 1 })
	);
	ride.prev = build(
		{ ...rideBase, when: 'Saturday 3 October 2026' },
		simRide({
			seed: 911,
			terrain: rideTerrain,
			effort: (d, g) => rideEffort(d, g) * (d < 20 ? 1.02 : d < 34 ? 0.95 : 0.93),
			heart: 3
		})
	);
	ride.prevLabel = '3 October';
	ride.prevShort = '3 Oct';
	const between = (a, d0, d1) => ({
		from: d0 ? a.timeAt(d0) : 0,
		to: d1 >= a.km ? a.n : a.timeAt(d1)
	});
	ride.climbs = climbsAt.map(([name, d0, d1]) => ({
		name,
		kind: 'climb',
		d0,
		d1,
		...between(ride, d0, d1),
		before: between(ride.prev, d0, d1)
	}));
	ride.parts = [];
	{
		let at = 0;
		for (const climb of [...ride.climbs, null]) {
			const end = climb ? climb.d0 : rideBase.km;
			ride.parts.push({
				name: `Km ${Math.round(at)} to ${Math.round(end)}`,
				kind: 'road',
				d0: at,
				d1: end,
				...between(ride, at, end),
				before: between(ride.prev, at, end)
			});
			if (climb) {
				ride.parts.push(climb);
				at = climb.d1;
			}
		}
	}
	ride.partWord = 'Climbs';
	ride.partOne = 'section';

	/* ---------- workout ---------- */
	const steps = (hold) => [
		{ name: 'Warm-up', kind: 'easy', sec: 600, w: 120, to: 185, hold: 1 },
		{ name: 'Interval 1', kind: 'work', sec: 720, w: 252, hold: hold[0] },
		{ name: 'Easy', kind: 'easy', sec: 300, w: 135, hold: 1 },
		{ name: 'Interval 2', kind: 'work', sec: 720, w: 252, hold: hold[1] },
		{ name: 'Easy', kind: 'easy', sec: 300, w: 135, hold: 1 },
		{ name: 'Interval 3', kind: 'work', sec: 720, w: 252, hold: hold[2], fade: hold[3] },
		{ name: 'Cool-down', kind: 'easy', sec: 480, w: 140, to: 100, hold: 1 }
	];
	const workBase = {
		id: 'workout',
		sport: 'Ride',
		title: '3 × 12 min threshold',
		when: 'Tue 15 Dec 2026',
		day: 'Tuesday 15 December',
		time: '18:40',
		ftp: 265,
		road: null,
		beforeCurve: [1.6, 1.42, 1.3, 1.12, 1.03, 1.06, 0.99],
		guess: 6,
		older: 'Three hills loop, Sat 12 Dec',
		newer: 'Run, Thu 17 Dec'
	};
	const now = steps([1.012, 1.004, 0.998, 0]);
	const workout = build(workBase, simIndoor({ seed: 31337, steps: now }));
	workout.prev = build(
		{ ...workBase, when: 'Tuesday 1 December 2026' },
		simIndoor({ seed: 555, steps: steps([1.01, 0.99, 0.965, -0.05]), heart: 5 })
	);
	workout.prevLabel = '1 December';
	workout.prevShort = '1 Dec';
	workout.climbs = [];
	workout.parts = [];
	{
		let at = 0;
		for (const step of now) {
			const span = { from: at, to: at + step.sec };
			workout.parts.push({ name: step.name, kind: step.kind, ...span, before: span });
			at += step.sec;
		}
	}
	workout.partWord = 'Intervals';
	workout.partOne = 'step';

	/* ---------- run ---------- */
	const runTerrain = profile(
		[
			[0, 48],
			[2, 52],
			[3.4, 84],
			[4.6, 70],
			[6, 92],
			[7.6, 60],
			[9, 50],
			[10.4, 48]
		],
		0.5
	);
	const runRoad = loop(
		[
			[0.2, 0.7],
			[0.3, 0.5],
			[0.22, 0.3],
			[0.4, 0.16],
			[0.62, 0.24],
			[0.8, 0.14],
			[1.02, 0.28],
			[0.96, 0.5],
			[1.08, 0.7],
			[0.84, 0.84],
			[0.66, 0.68],
			[0.46, 0.86]
		],
		0.004,
		12
	);
	const runBase = {
		id: 'run',
		sport: 'Run',
		title: 'Canal and castle loop',
		when: 'Thu 17 Dec 2026',
		day: 'Thursday 17 December',
		time: '12:20',
		km: 10.4,
		ftp: null,
		lthr: 170,
		thresholdPace: 282,
		road: runRoad,
		guess: 4,
		older: '3 × 12 min threshold, Tue 15 Dec',
		newer: null
	};
	const run = build(
		runBase,
		simRun({ seed: 808, terrain: runTerrain, pace: (d) => (d < 1 ? 330 : d < 5.2 ? 312 : 298) })
	);
	run.prev = build(
		{ ...runBase, when: 'Thursday 3 December 2026' },
		simRun({
			seed: 99,
			terrain: runTerrain,
			pace: (d) => (d < 1 ? 322 : d < 5.2 ? 309 : 316),
			heart: 2
		})
	);
	run.prevLabel = '3 December';
	run.prevShort = '3 Dec';
	run.climbs = [];
	run.parts = Array.from({ length: 11 }, (_, i) => {
		const d0 = i;
		const d1 = Math.min(i + 1, 10.4);
		return {
			name: i < 10 ? `Km ${i + 1}` : 'Last 400 m',
			kind: 'road',
			d0,
			d1,
			...between(run, d0, d1),
			before: between(run.prev, d0, d1)
		};
	});
	run.partWord = 'Kilometres';
	run.partOne = 'kilometre';

	/* ---------- one owner for formatting ---------- */
	const pad = (v) => String(v).padStart(2, '0');
	const f = {
		clock(sec) {
			const s = Math.round(sec);
			const h = Math.floor(s / 3600);
			const m = Math.floor((s % 3600) / 60);
			return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
		},
		span(sec) {
			if (sec < 60) return `${sec} s`;
			if (sec < 3600) return `${Math.round(sec / 60)} min`;
			const m = Math.round((sec % 3600) / 60);
			return m ? `${Math.floor(sec / 3600)} h ${pad(m)}` : `${Math.floor(sec / 3600)} h`;
		},
		int: (v) => (v === null || v === undefined ? '--' : Math.round(v).toLocaleString('en-GB')),
		one: (v) =>
			v === null || v === undefined
				? '--'
				: v
						.toFixed(1)
						.replace(/^-(0\.0)$/, '$1')
						.replace('-', '−'),
		two: (v) => (v === null || v === undefined ? '--' : v.toFixed(2)),
		pace(sec) {
			if (!sec || !isFinite(sec)) return '--';
			const s = Math.round(sec);
			return `${Math.floor(s / 60)}:${pad(s % 60)}`;
		},
		signed: (v, digits = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}`
	};

	/* ---------- what stands out: fixed rules over the numbers, no AI ---------- */
	function findings(a) {
		const list = [];
		const p = a.prev;
		if (a.id === 'ride') {
			const best = a.curve.find((row) => row.sec === 1200);
			const long = a.climbs[1];
			const now20 = long.to - long.from;
			const then20 = long.before.to - long.before.from;
			list.push({
				head: `Best 20 minutes in six weeks: ${f.int(best.watts)}\u00a0W`,
				sub: `${f.signed(best.watts - best.before)} W on the best before it, set on ${long.name}.`,
				from: best.from,
				to: best.to,
				lane: 'power'
			});
			list.push({
				head: `${long.name} ${f.clock(Math.abs(then20 - now20))} ${now20 < then20 ? 'faster' : 'slower'}`,
				sub: `${f.clock(now20)} now, ${f.clock(then20)} on ${a.prevLabel}.`,
				from: long.from,
				to: long.to,
				lane: 'power',
				ghost: true
			});
			const steep = a.climbs[2];
			const st = a.stats(steep.from, steep.to);
			list.push({
				head: `Hardest part: ${steep.name}`,
				sub: `${f.int(st.avgPower)} W for ${f.clock(st.sec)}, heart rate up to ${f.int(st.maxHr)} bpm.`,
				from: steep.from,
				to: steep.to,
				lane: 'hr'
			});
			const coast = a.raw.power.filter((v) => v < 5).length;
			list.push({
				head: `${Math.round((coast / a.n) * 100)}% of the time coasting`,
				sub: `${f.clock(coast)} without pedalling, nearly all on the three descents.`,
				from: a.climbs[1].to,
				to: a.timeAt(41),
				lane: 'speed'
			});
		} else if (a.id === 'workout') {
			const work = a.parts.filter((part) => part.kind === 'work');
			const now = work.map((part) => a.stats(part.from, part.to));
			const then = work.map((part) => p.stats(part.from, part.to));
			const share = now.map((s) => Math.round((s.avgPower / s.target) * 100));
			list.push({
				head: 'All three intervals on target',
				sub: `${share.join('%, ')}% of 252 W.`,
				from: work[0].from,
				to: work[2].to,
				lane: 'power'
			});
			const drop = now[0].avgHr - then[0].avgHr;
			list.push({
				head: `Heart rate ${Math.abs(Math.round(drop))}\u00a0bpm ${drop < 0 ? 'lower' : 'higher'} than last time`,
				sub: `Interval 1 at the same power as ${a.prevLabel}.`,
				from: work[0].from,
				to: work[0].to,
				lane: 'hr',
				ghost: true
			});
			list.push({
				head: `You held the last interval`,
				sub: `${f.int(now[2].avgPower)} W, against ${f.int(then[2].avgPower)} W on ${a.prevLabel}.`,
				from: work[2].from,
				to: work[2].to,
				lane: 'power',
				ghost: true
			});
			const rise = now[2].avgHr - now[0].avgHr;
			list.push({
				head: `Heart rate rose ${Math.round(rise)} bpm from first to last`,
				sub: `${f.int(now[0].avgHr)} bpm in interval 1, ${f.int(now[2].avgHr)} bpm in interval 3.`,
				from: work[0].from,
				to: work[2].to,
				lane: 'hr'
			});
		} else {
			const mid = a.timeAt(5.2);
			const first = a.stats(0, mid);
			const second = a.stats(mid, a.n);
			list.push({
				head: `Second half ${Math.round(first.pace - second.pace)}\u00a0s per\u00a0km faster`,
				sub: `${f.pace(first.pace)} then ${f.pace(second.pace)} per km.`,
				from: mid,
				to: a.n,
				lane: 'speed'
			});
			list.push({
				head: `${f.clock(Math.abs(p.n - a.n))} ${a.n < p.n ? 'faster' : 'slower'} than last time`,
				sub: `Same loop on ${a.prevLabel}: ${f.clock(p.n)}.`,
				from: 0,
				to: a.n,
				lane: 'speed',
				ghost: true
			});
			const km = a.parts.slice(0, 10).map((part) => ({ part, s: a.stats(part.from, part.to) }));
			const quick = km.reduce((x, y) => (y.s.pace < x.s.pace ? y : x));
			list.push({
				head: `Fastest kilometre: ${f.pace(quick.s.pace)}`,
				sub: `${quick.part.name}, ${f.int(Math.abs(quick.s.grade * 10))} m ${quick.s.grade < 0 ? 'downhill' : 'uphill'}.`,
				from: quick.part.from,
				to: quick.part.to,
				lane: 'speed'
			});
			const easy = a.zones[0].sec + a.zones[1].sec;
			list.push({
				head: `${Math.round((easy / a.n) * 100)}% easy`,
				sub: `${f.clock(easy)} below tempo heart rate.`,
				from: 0,
				to: a.n,
				lane: 'hr'
			});
		}
		return list;
	}
	for (const a of [ride, workout, run]) a.findings = findings(a);
	/* Seconds ahead of the earlier activity at the same place on the road. */
	for (const a of [ride, run]) {
		a.s.gap = a.s.t.map((t, i) => a.prev.timeAt(a.s.d[i]) - t);
		a.s.gap[a.s.gap.length - 1] = a.prev.n - a.n;
	}

	window.ACTS = { ride, workout, run };
	window.F = f;
})();
