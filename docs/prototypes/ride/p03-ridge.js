// SPDX-License-Identifier: Apache-2.0
// 3. Ridge: the ride is a landscape you travel through. Efforts are hills, your power is the
// rider on them, and the sun crosses the sky as the session goes by.
(() => {
	const ZP = ['', '#7fa3ad', '#3a7ea8', '#3a9476', '#d99a2b', '#dc7440', '#c4463c', '#84478d'];
	const SP = ['', '#3f8f63', '#d99a2b', '#dc7440', '#b93a45'];
	/** Sky from morning to evening: top, bottom, far hills, near hills, sun. */
	const DAY = [
		[0, '#ffd2ae', '#fff0dc', '#eab9a4', '#cf9590', '#fff8e6'],
		[0.35, '#9fd6ee', '#e6f5f2', '#b4d3da', '#8bb5bd', '#fffbe2'],
		[0.7, '#8fc9ea', '#f3f0da', '#b3cbd3', '#89a9b8', '#fff3c4'],
		[1, '#f7a58c', '#ffe2b6', '#dd9a92', '#b27486', '#fff0b8']
	];
	const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
	const mix = (a, b, f) => {
		const [p, q] = [hex(a), hex(b)];
		return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * f)).join(' ')})`;
	};
	function sky(f) {
		const i = Math.max(0, DAY.findIndex((d) => d[0] >= f) - 1);
		const a = DAY[i];
		const b = DAY[i + 1];
		const k = R.clamp((f - a[0]) / (b[0] - a[0]), 0, 1);
		return a.slice(1).map((c, j) => mix(c, b[j + 1], k));
	}
	const pine = (c, x, y, h) => {
		c.beginPath();
		c.moveTo(x, y - h);
		c.lineTo(x + h * 0.24, y);
		c.lineTo(x - h * 0.24, y);
		c.fill();
	};
	const INK = '#13263a';
	/** A small rider seen from the side, leaning with the road. */
	function rider(c, x, y, size, angle, spin) {
		const s = size / 40;
		c.save();
		c.translate(x, y);
		c.rotate(angle);
		c.scale(s, s);
		c.lineCap = c.lineJoin = 'round';
		c.strokeStyle = INK;
		c.lineWidth = 2.6;
		for (const wx of [-13, 13]) {
			c.beginPath();
			c.arc(wx, -9, 8, 0, 7);
			c.stroke();
		}
		c.beginPath();
		c.moveTo(-13, -9);
		c.lineTo(-5, -22);
		c.lineTo(9, -22);
		c.lineTo(13, -9);
		c.moveTo(-5, -22);
		c.lineTo(0, -9);
		c.lineTo(9, -22);
		c.moveTo(-13, -9);
		c.lineTo(0, -9);
		c.stroke();
		const px = Math.cos(spin) * 4;
		const py = -9 + Math.sin(spin) * 4;
		c.lineWidth = 4.6;
		c.beginPath();
		c.moveTo(-6, -26);
		c.lineTo(3 + px * 0.4, -18 + (py + 9) * 0.4);
		c.lineTo(px, py);
		c.stroke();
		c.strokeStyle = '#e8483f';
		c.lineWidth = 8;
		c.beginPath();
		c.moveTo(-5, -28);
		c.lineTo(5, -36);
		c.stroke();
		c.lineWidth = 3.6;
		c.beginPath();
		c.moveTo(5, -35);
		c.lineTo(11, -26);
		c.stroke();
		c.fillStyle = INK;
		c.beginPath();
		c.arc(9.5, -42, 4.8, 0, 7);
		c.fill();
		c.restore();
	}
	/** Rounded steps, so an effort is a hill and not a wall. */
	const soft = (x, spread) => {
		let sum = 0;
		for (let k = -3; k <= 3; k++)
			sum += R.high(R.clamp(x + (k * spread) / 3, 0, R.ride.total - 0.01));
		return sum / 7;
	};
	let spin = 0;
	/**
	 * Draw the scene. `whole` squeezes the complete ride into the picture, for posters; otherwise
	 * the rider stays put and the land goes by.
	 */
	function scene(canvas, o = {}) {
		const { c, w, h } = K.fit(canvas);
		if (!w || !h) return;
		const { ride, e } = R;
		const workout = ride.kind === 'workout';
		const f = o.time ?? e.x / ride.total;
		const [a, b, far, near, sun] = sky(f);
		const g = c.createLinearGradient(0, 0, 0, h * 0.8);
		g.addColorStop(0, a);
		g.addColorStop(1, b);
		c.fillStyle = g;
		c.fillRect(0, 0, w, h);
		const r = Math.min(w, h) * 0.085;
		c.fillStyle = sun;
		c.beginPath();
		c.arc(
			w * (0.08 + 0.84 * f),
			h * (0.5 - (o.whole ? 0.1 : w < 700 ? 0.2 : 0.13) * Math.sin(Math.PI * (0.08 + 0.84 * f))),
			r,
			0,
			7
		);
		c.fill();
		const whole = !!o.whole;
		const seat = whole ? 0 : w * (w < 700 ? 0.27 : 0.33);
		const per = whole
			? w / ride.total
			: workout
				? w < 700
					? 0.62
					: 1.25
				: ride.kind === 'climb'
					? w < 700
						? 0.13
						: 0.26
					: w < 700
						? 0.075
						: 0.15;
		const X0 = whole ? 0 : e.x - seat / per;
		const drift = whole ? 0 : e.x * per;
		// Two rows of hills far off, moving slower than the ride.
		const range = (color, base, amp, speed, len) => {
			c.fillStyle = color;
			c.beginPath();
			c.moveTo(0, h);
			for (let x = 0; x <= w + 8; x += 8) {
				const q = (x + drift * speed) / len;
				c.lineTo(
					x,
					base -
						amp *
							(0.5 + 0.32 * Math.sin(q) + 0.2 * Math.sin(q * 2.3 + 1) + 0.09 * Math.sin(q * 5.1))
				);
			}
			c.lineTo(w + 8, h);
			c.fill();
		};
		range(far, h * 0.62, h * 0.2, 0.08, Math.max(90, w * 0.13));
		range(near, h * 0.69, h * 0.14, 0.2, Math.max(70, w * 0.1));
		// On a short phone the figures and buttons need a fixed height, not a share.
		const floor = o.floor ? h * o.floor : w > h ? h * 0.76 : Math.min(h * 0.76, h - 172);
		let Y;
		if (workout || whole) {
			const tall = h * (whole ? (o.tall ?? 0.42) : 0.36);
			const spread = whole ? 14 : 9;
			Y = (x) => floor - soft(R.clamp(x, 0, ride.total - 0.01), workout ? spread : 1) * tall;
		} else {
			const me = ride.ele(e.x);
			const k =
				per *
				(ride.kind === 'climb' ? (w < 700 ? 4.4 : 2.7) : w < 700 ? 6 : 4.5) *
				(h < 480 ? 0.45 : 1);
			Y = (x) => h * 0.53 - (ride.ele(R.clamp(x, 0, ride.total)) - me) * k;
		}
		const list = workout ? ride.parts : ride.bands;
		const to = X0 + w / per;
		c.lineJoin = 'round';
		for (const p of list) {
			if (p.to < X0 || p.from > to) continue;
			const x0 = Math.max(0, (p.from - X0) * per);
			const x1 = Math.min(w, (p.to - X0) * per);
			c.fillStyle = K.hue(p, ZP, SP);
			c.beginPath();
			c.moveTo(x0, h);
			for (let x = x0; x < x1; x += 3) c.lineTo(x, Y(X0 + x / per));
			c.lineTo(x1 + 0.7, Y(X0 + x1 / per));
			c.lineTo(x1 + 0.7, h);
			c.fill();
		}
		// Before the start and past the end the land runs on.
		c.fillStyle = near;
		if (X0 < 0) c.fillRect(0, Y(0), -X0 * per + 0.5, h);
		if (to > ride.total) c.fillRect((ride.total - X0) * per, Y(ride.total), w, h);
		// A light edge where you ride.
		c.strokeStyle = 'rgb(255 255 255 / 0.55)';
		c.lineWidth = 3;
		c.beginPath();
		for (let x = Math.max(0, -X0 * per); x <= Math.min(w, (ride.total - X0) * per); x += 3)
			c.lineTo(x, Y(X0 + x / per));
		c.stroke();
		if (!whole) {
			// What comes next is written on its hill.
			c.textAlign = 'center';
			ride.parts.forEach((p, i) => {
				if (i <= R.v.i || p.from > to) return;
				const wide = (p.to - p.from) * per;
				const x = (p.from - X0) * per + wide / 2;
				if (wide < 52 || x > w - 26) return;
				const half = Math.min(wide / 2, w < 700 ? 26 : 36) / per;
				const mid = (p.from + p.to) / 2;
				const top = Math.max(Y(mid - half), Y(mid), Y(mid + half));
				const tone = K.hue(p, ZP, SP);
				c.fillStyle = [ZP[2], ZP[6], ZP[7], SP[4]].includes(tone) ? '#fff' : INK;
				c.font = `700 ${w < 700 || h < 480 ? 18 : 24}px 'Sofia Sans', sans-serif`;
				const [one, two] = workout
					? [`${R.askText(p)}`, F.span(p.to - p.from)]
					: [`${F.one(p.grade).replace('-', '−')}%`, F.farText(p.to - p.from)];
				const line = w < 700 || h < 480 ? 21 : 28;
				const y = Math.min(Math.max(top + line + 4, h * 0.3), h * 0.69);
				c.fillText(one, x, y);
				c.font = `500 ${w < 700 || h < 480 ? 16 : 20}px 'Sofia Sans', sans-serif`;
				if (wide > 58) c.fillText(two, x, y + line);
			});
			c.textAlign = 'start';
			const mine = workout ? floor - (e.power / R.ftp / 1.3) * h * 0.36 : Y(e.x);
			if (workout) {
				c.strokeStyle = '#fff';
				c.lineWidth = 4;
				c.lineCap = 'round';
				c.beginPath();
				let any = false;
				const tr = R.s.trace;
				let avg = null;
				for (let i = Math.max(0, tr.length - Math.ceil(seat / per) - 5); i < tr.length; i++) {
					const q = tr[i];
					avg = avg === null ? q.p : avg + (q.p - avg) * 0.25;
					const x = (q.x - X0) * per;
					if (x < 0 || x > seat) continue;
					const y = floor - (avg / R.ftp / 1.3) * h * 0.36;
					if (any) c.lineTo(x, y);
					else c.moveTo(x, y);
					any = true;
				}
				c.lineTo(seat, mine);
				c.stroke();
			}
			const lean = workout ? 0 : -Math.atan2(Y(e.x - 30) - Y(e.x + 30), 60 * per);
			rider(c, seat, mine - 1, w < 700 ? 52 : h < 480 ? 44 : 76, lean, spin);
		}
		// Dark ground in front carries the controls.
		c.fillStyle = INK;
		const trees = Math.ceil(w / 34) + 2;
		const shift = whole ? 0 : (drift * 1.15) % 34;
		const seed = Math.floor((drift * 1.15) / 34);
		if (o.ground !== false) {
			for (let i = -1; i < trees; i++) {
				const n = Math.sin((i + (whole ? 0 : seed)) * 12.9898) * 43758.5453;
				const q = n - Math.floor(n);
				if (q > 0.62) pine(c, i * 34 - shift + q * 12, floor + 20, 20 + q * 34);
			}
			c.beginPath();
			c.moveTo(0, h);
			for (let x = 0; x <= w + 10; x += 10)
				c.lineTo(x, floor + 10 + 5 * Math.sin((x + drift * 1.15) / 90));
			c.lineTo(w + 10, h);
			c.fill();
		}
	}
	K.proto({
		id: 'ridge',
		name: 'Ridge',
		css: `
#app { --font: 'Sofia Sans'; --bg: #13263a; --ink: #13263a; --muted: #3b5063; --go: #13263a; --go-ink: #fff; --r: 16px; --nav: #13263a; --nav-ink: #a9bac8; --nav-on: #fff; --focus: #1c5ee0; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; }
.ride3 { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 16px 20px calc(16px + env(safe-area-inset-bottom)); pointer-events: none; }
.ride3 button { pointer-events: auto; }
.ride3 .up { display: flex; justify-content: space-between; align-items: flex-start; }
.ride3 .up p + p { text-align: right; }
.ride3 b { display: block; font-weight: 800; letter-spacing: -0.035em; line-height: 0.92; }
.ride3 .up b { font-size: min(20vw, 13dvh); }
.ride3 .up p + p b { font-size: min(15.500vw, 10dvh); line-height: 1.2; }
.ride3 .up span { font-size: 22px; line-height: 1.25; font-weight: 650; }
.ride3 .up small { font-size: 0.4em; letter-spacing: 0; font-weight: 700; margin-left: 0.1em; }
.ride3 .off { display: inline-block; padding: 2px 10px; margin-left: -10px; border-radius: 8px; background: transparent; }
.ride3 .off[data-feel='under'], .ride3 .off[data-feel='over'] { background: #13263a; color: #fff; margin-left: 0; }
.ride3 .down { color: #fff; display: grid; gap: 12px; height: 21%; min-height: 138px; align-content: end; }
.ride3 .down ul { display: flex; justify-content: space-between; }
.ride3 .down li { font-size: 17px; line-height: 1.15; color: #c4d1dc; }
.ride3 .down li b { font-size: 34px; line-height: 1; color: #fff; letter-spacing: -0.02em; }
.keys { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.keys button { min-height: 60px; border-radius: 16px; background: #2a4057; color: #fff; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 18px; font-weight: 700; }
.keys button:active { background: #38516b; }
.keys .main { grid-column: span 2; background: #fff; color: #13263a; font-size: 21px; }
@media (min-width: 900px) {
  .ride3 { padding: 32px 56px 28px; }
  .ride3 .up b { font-size: min(14vw, 25dvh); } .ride3 .up p + p b { font-size: min(11vw, 20dvh); line-height: 1.16; } .ride3 .up span { font-size: 28px; }
  .ride3 .down { grid-template-columns: auto minmax(0, min(620px, 48%)); justify-content: space-between; align-items: center; height: 17%; align-content: center; }
  .ride3 .down ul { gap: clamp(24px, 3.300vw, 48px); } .ride3 .down li { font-size: 20px; } .ride3 .down li b { font-size: 48px; }
  .keys button { min-height: 72px; }
}
@media (max-height: 480px) {
  .ride3 { padding: 8px 24px 10px; } .ride3 .up b { font-size: 25dvh; } .ride3 .up p + p b { font-size: 21dvh; line-height: 1.1; } .ride3 .up span { font-size: 18px; }
  .ride3 .down { grid-template-columns: auto minmax(0, 420px); justify-content: space-between; align-items: center; min-height: 0; height: auto; } .ride3 .down ul { gap: 22px; } .ride3 .down li { font-size: 15px; } .ride3 .down li b { font-size: 26px; } .keys button { min-height: 52px; }
}
.start3 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
.posters { display: flex; gap: 14px; padding: 16px 20px 0; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 20px; scrollbar-width: none; }
.poster { position: relative; flex: 0 0 82%; border-radius: 22px; overflow: hidden; scroll-snap-align: center; text-align: left; color: #13263a; }
.poster canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.poster p { position: relative; height: 100%; padding: 24px; display: flex; flex-direction: column; }
.poster b { font-size: clamp(40px, 11.500vw, 60px); line-height: 0.95; font-weight: 800; letter-spacing: -0.035em; text-wrap: balance; }
.poster span { margin-top: 8px; font-size: 19px; line-height: 1.3; font-weight: 600; }
.poster em { margin-top: auto; align-self: stretch; min-height: 64px; border-radius: 16px; background: #fff; color: #13263a; font-style: normal; font-size: 21px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px; }
.poster:focus-visible { outline: 4px solid #fff; outline-offset: -8px; }
.setup { min-height: 60px; padding: 0 24px; display: flex; align-items: center; gap: 10px; color: #dbe5ed; font-size: 17px; }
@media (min-width: 900px) { .posters { padding: 28px 28px 0; gap: 20px; } .poster { flex: 1 1 0; } .poster p { padding: 36px; } .poster b { font-size: clamp(44px, 4.600vw, 76px); } .poster span { font-size: 22px; } .setup { padding: 0 36px; min-height: 72px; } }
@media (max-height: 480px) { .poster { flex-basis: 42%; } .poster p { padding: 14px; } .poster b { font-size: 28px; } .poster span { font-size: 15px; margin-top: 2px; } .poster em { min-height: 48px; } .setup { min-height: 48px; } .posters { padding-top: 8px; } }
.fin { --panel: #fff; }
`,
		start(root) {
			root.innerHTML = `<div class="start3"><div class="posters">${R.menu
				.map(
					(m) =>
						`<button class="poster" data-do="begin-${m.id}" aria-label="Start ${m.name}, ${m.short}"><canvas data-ride="${m.id}"></canvas><p><b>${m.name}</b><span>${m.short}</span><em>${K.icon('play')}Start</em></p></button>`
				)
				.join('')}</div>${K.setupButton()}</div>`;
			const time = { workout: 0.04, climb: 0.45, outside: 0.96 };
			let drawn = '';
			return {
				frame() {
					const key = root.clientWidth + 'x' + root.clientHeight;
					if (key === drawn) return;
					drawn = key;
					for (const el of K.$$('canvas', root))
						K.asRide(el.dataset.ride, () =>
							scene(el, { whole: true, time: time[el.dataset.ride], floor: 0.8, tall: 0.42 })
						);
				}
			};
		},
		ride(root) {
			const { kind } = R.v;
			const top = {
				workout: `<p><b><i style="font-style:normal" data-v="power"></i><small>W</small></b><span class="off" data-v="goal"></span></p><p><b data-v="left"></b><span data-v="after"></span></p>`,
				climb: `<p><b><i style="font-style:normal" data-v="power"></i><small>W</small></b><span data-v="goal"></span></p><p><b data-v="gradeText"></b><span data-v="after"></span></p>`,
				outside: `<p><b><i style="font-style:normal" data-v="kmh"></i><small>km/h</small></b><span data-v="goal"></span></p><p><b data-v="gradeText"></b><span data-v="after"></span></p>`
			}[kind];
			const li = (v, l) => `<li><b data-v="${v}"></b>${l}</li>`;
			const low = {
				workout: li('cad', 'Cadence') + li('hr', 'Heart') + li('allLeft', 'To go'),
				climb: li('cad', 'Cadence') + li('hr', 'Heart') + li('gear', 'Gear'),
				outside: li('power', 'Power') + li('hr', 'Heart') + li('t', 'Time')
			}[kind];
			const keys = {
				workout: `<button data-do="easier" aria-label="Easier">${K.icon('minus')}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="harder" aria-label="Harder">${K.icon('plus')}</button><button data-do="skip" aria-label="Skip">${K.icon('skip')}</button>`,
				climb: `<button data-do="gear-down" aria-label="Easier gear">${K.icon('minus')}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="gear-up" aria-label="Harder gear">${K.icon('plus')}</button>`,
				outside: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button>`
			}[kind];
			root.innerHTML = `<canvas class="scene" aria-hidden="true"></canvas><div class="ride3"><div class="up">${top}</div><div class="down"><ul>${low}</ul><div class="keys">${keys}</div></div></div>`;
			const canvas = K.$('.scene', root);
			return {
				tick() {
					const x = K.values();
					const { v } = R;
					if (kind === 'workout') {
						const by = Math.abs(v.off);
						x.goal =
							v.feel === 'under'
								? `${by} W under ${x.target}`
								: v.feel === 'over'
									? `${by} W over ${x.target}`
									: `Hold ${x.target}${R.s.bias === 100 ? '' : `, ${x.bias}`}`;
						x.after = v.next ? `then ${x.next}` : 'then done';
						K.$('.off', root).dataset.feel = v.feel;
					} else {
						x.gradeText = `${x.grade}%`;
						x.after = kind === 'climb' ? `${x.left} ${x.leftUnit} to climb` : `${x.allLeft} to go`;
						x.goal = kind === 'climb' ? `${x.kmh} km/h` : `${x.km} km`;
						if (kind === 'outside') x.kmh = F.int(v.kmh);
					}
					K.fill(root, x);
				},
				frame(dt) {
					if (!R.s.paused && !K.calm()) spin += (dt * R.e.cad * Math.PI * 2) / 60;
					scene(canvas);
				}
			};
		},
		done: (root) =>
			K.finish(root, {
				zones: ZP,
				steeps: SP,
				art: (el) => scene(el, { whole: true, time: 0.97, floor: 0.84, tall: 0.5 })
			})
	});
})();
