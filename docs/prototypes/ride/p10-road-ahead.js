// SPDX-License-Identifier: Apache-2.0
// 10. Road ahead: the session as a road seen from the saddle. Efforts are rises with a gate at
// the foot, and a pace rider holds the target: stay on that wheel and you are on target.
(() => {
	const ZR = ['', '#8297ad', '#3d8fd6', '#43a66b', '#e0a92c', '#e67a35', '#d2473d', '#9147b0'];
	const SR = ['', '#43a66b', '#e0a92c', '#e67a35', '#cf2f47'];
	let clock = 0;
	/** Far things are drawn closer than they are, so the next step is always in sight. */
	const NEAR = { workout: [90, 26], climb: [92, 85], outside: [92, 150] };
	function scene(canvas, dt, o = {}) {
		const { c, w, h } = K.fit(canvas);
		if (!w || !h) return;
		const { ride, e, v } = R;
		const [A, B] = NEAR[ride.kind];
		const ahead = (z) => B * (Math.exp(z / A) - 1);
		const where = (d) => A * Math.log(1 + d / B);
		const speed = o.still
			? 0
			: ride.kind === 'workout'
				? 5 + R.e.power / 70
				: Math.max(3, R.s.v * 0.9);
		if (!R.s?.paused && !K.calm()) clock += dt * speed;
		const at = o.still ? (o.at ?? 0) : e.x;
		const top = h * (w > h ? 0.44 : 0.43);
		const F0 = Math.min(h * 0.82, w * 1.5);
		const rise = (d) => {
			const x = R.clamp(at + d, 0, ride.total - 0.5);
			if (ride.kind === 'workout') {
				let sum = 0;
				const s = 3 + d * 0.05;
				for (let k = -2; k <= 2; k++) sum += R.high(R.clamp(x + (k * s) / 2, 0, ride.total - 0.5));
				return (sum / 5) * 13;
			}
			return ride.ele(x) * (ride.kind === 'climb' ? 0.2 : 0.12);
		};
		const base = rise(0);
		const eye = 5.4;
		const bend = (z) => {
			const p = clock * 0.012 + at * 0.002;
			const f = (q) => Math.sin(q) * 7 + Math.sin(q * 2.3 + 1) * 2.4;
			return f(p + z * 0.012) - f(p) - (f(p + 0.012) - f(p)) * z * 0.72;
		};
		const Y = (z, up = 0) => top + ((eye - (rise(ahead(z)) - base) - up) * F0) / z;
		const X = (z, side = 0) => w / 2 + ((bend(z) + side) * F0) / z;
		// sky
		const g = c.createLinearGradient(0, 0, 0, h * 0.6);
		g.addColorStop(0, '#8ccdf0');
		g.addColorStop(1, '#eef8f6');
		c.fillStyle = g;
		c.fillRect(0, 0, w, h);
		const hills = (color, y, amp, len, move) => {
			c.fillStyle = color;
			c.beginPath();
			c.moveTo(0, h);
			for (let x = 0; x <= w + 8; x += 8) {
				const q = (x + bend(200) * move) / len;
				c.lineTo(x, y - amp * (0.5 + 0.35 * Math.sin(q) + 0.2 * Math.sin(q * 2.7 + 2)));
			}
			c.lineTo(w + 8, h);
			c.fill();
		};
		hills('#b9d9e2', top + 6, h * 0.12, Math.max(80, w * 0.09), 1.2);
		hills('#94c3b4', top + 12, h * 0.06, Math.max(60, w * 0.07), 2);
		const far = 250;
		const road = 3.4;
		const marks = [];
		const first = Math.floor(clock / 2) * 2 - clock;
		for (let z = first; z < far; z += z < 60 ? 2 : 6) if (z > 3.2) marks.push(z);
		marks.unshift(3.2);
		const list = ride.kind === 'workout' ? ride.parts : ride.bands;
		const hueAt = (d) => {
			const x = at + d;
			if (x >= ride.total) return '#8297ad';
			return K.hue(list.find((p) => x < p.to) ?? list.at(-1), ZR, SR);
		};
		// Things standing beside or over the road, sorted into the slices they stand in.
		const stand = [];
		const every = 11;
		for (let k = Math.floor(clock / every); k < (clock + 190) / every; k++) {
			const z = k * every - clock;
			if (z < 5) continue;
			const n = Math.abs(Math.sin(k * 91.7) * 43758.5453) % 1;
			stand.push({ z, tree: true, side: (k % 2 ? 1 : -1) * (6.5 + n * 9), tall: 4 + n * 4.5 });
		}
		if (!o.still)
			ride.parts.forEach((p, i) => {
				if (i <= v.i) return;
				const z = where(p.from - at);
				if (z > 4.5 && z < 235) stand.push({ z, gate: p });
			});
		const end = where(ride.total - at);
		if (!o.still && end < 235 && end > 4.5) stand.push({ z: end, gate: null });
		stand.sort((a, b) => b.z - a.z);
		let s = 0;
		const drawn = (thing) => {
			const { z } = thing;
			const k = F0 / z;
			const y = Y(z);
			if (thing.tree) {
				const x = X(z, thing.side);
				const t = thing.tall * k;
				if (x < -t || x > w + t) return;
				c.fillStyle = '#5b4a3c';
				c.fillRect(x - t * 0.03, y - t * 0.2, t * 0.06, t * 0.22);
				c.fillStyle = z % 3 < 1.5 ? '#2f7d55' : '#3a8c5f';
				c.beginPath();
				c.ellipse(x, y - t * 0.58, t * 0.19, t * 0.44, 0, 0, 7);
				c.fill();
				return;
			}
			const p = thing.gate;
			const l = X(z, -road - 0.5);
			const r = X(z, road + 0.5);
			const tall = 5.4 * k;
			const deep = 1.75 * k;
			c.fillStyle = '#fff';
			c.fillRect(l - 0.13 * k, y - tall, 0.26 * k, tall);
			c.fillRect(r - 0.13 * k, y - tall, 0.26 * k, tall);
			c.fillStyle = p ? K.hue(p, K.DEEP, K.ROAD) : '#13263a';
			c.fillRect(l - 0.4 * k, y - tall, r - l + 0.8 * k, deep);
			const size = Math.min(deep * 0.86, 90);
			if (size > 9) {
				const text = !p
					? 'Finish'
					: ride.kind === 'workout'
						? `${R.askText(p)} W`
						: `${F.one(p.grade).replace('-', '−')}%`;
				c.fillStyle = '#fff';
				c.textAlign = 'center';
				c.textBaseline = 'middle';
				c.font = `800 ${size}px Lexend, sans-serif`;
				c.fillText(text, (l + r) / 2, y - tall + deep * 0.54);
			}
		};
		for (let i = marks.length - 2; i >= 0; i--) {
			const z0 = marks[i];
			const z1 = marks[i + 1];
			while (s < stand.length && stand[s].z >= z1) drawn(stand[s++]);
			// Whole pixels, so neighbouring slices leave no seams.
			const y0 = Math.round(Y(z0));
			const y1 = Math.round(Y(z1));
			const odd = Math.floor((clock + z0 + 0.01) / 6) % 2 === 0;
			if (y0 > y1) {
				c.fillStyle = odd ? '#7fbf6d' : '#77b765';
				c.fillRect(0, y1, w, y0 - y1);
				const quad = (a, b, color) => {
					c.fillStyle = color;
					c.beginPath();
					c.moveTo(X(z0, a), y0);
					c.lineTo(X(z0, b), y0);
					c.lineTo(X(z1, b), y1);
					c.lineTo(X(z1, a), y1);
					c.fill();
				};
				quad(-road - 0.32, road + 0.32, '#fff');
				quad(-road, road, hueAt(ahead((z0 + z1) / 2)));
				if (Math.floor((clock + z0 + 0.01) / 4) % 2 === 0 && z0 < 120)
					quad(-0.09, 0.09, 'rgb(255 255 255 / 0.85)');
			}
		}
		while (s < stand.length) drawn(stand[s++]);
		if (o.still) return;
		// The pace rider: level with you on target, up the road when you drop off it.
		// Your place on the road: feet just above the tiles.
		const me = (eye * F0) / ((w > h ? h * (h < 480 ? 0.9 : 0.8) : h - 172) - top);
		if (v.target !== null) {
			const gap = R.clamp((e.target - e.power) * 0.17, -1.3, 16);
			const z = me + gap;
			const pace = () =>
				cyclist(c, X(z, 1.25), Y(z), (F0 / z) * 1.9, '#fff', '#13263a', clock * 0.8, v.target);
			const you = () =>
				cyclist(c, X(me, -1.15), Y(me), (F0 / me) * 1.9, '#e8483f', '#13263a', clock * 0.8);
			if (z > me) {
				pace();
				you();
			} else {
				you();
				pace();
			}
		} else cyclist(c, X(me, 0), Y(me), (F0 / me) * 1.9, '#e8483f', '#13263a', clock * 0.8);
	}
	/** A rider from behind, `t` pixels tall. */
	function cyclist(c, x, y, t, jersey, dark, spin, number) {
		c.save();
		c.translate(x, y);
		c.scale(t / 100, t / 100);
		c.fillStyle = 'rgb(19 38 58 / 0.25)';
		c.beginPath();
		c.ellipse(0, 0, 26, 5, 0, 0, 7);
		c.fill();
		c.fillStyle = dark;
		c.beginPath();
		c.roundRect(-3, -38, 6, 40, 3);
		c.fill();
		const p = K.calm() ? 0 : Math.sin(spin) * 6;
		c.strokeStyle = dark;
		c.lineWidth = 9;
		c.lineCap = 'round';
		for (const s of [-1, 1]) {
			c.beginPath();
			c.moveTo(s * 7, -48);
			c.lineTo(s * 11, -28 + s * p);
			c.lineTo(s * 8, -10 + s * p);
			c.stroke();
		}
		c.beginPath();
		c.roundRect(-14, -60, 28, 17, 8);
		c.fill();
		c.fillStyle = jersey;
		c.beginPath();
		c.moveTo(-13, -52);
		c.lineTo(-20, -80);
		c.quadraticCurveTo(0, -94, 20, -80);
		c.lineTo(13, -52);
		c.closePath();
		c.fill();
		c.strokeStyle = jersey;
		c.lineWidth = 8;
		c.beginPath();
		c.moveTo(-18, -78);
		c.lineTo(-26, -58);
		c.moveTo(18, -78);
		c.lineTo(26, -58);
		c.stroke();
		c.fillStyle = dark;
		c.beginPath();
		c.ellipse(0, -96, 10, 11, 0, 0, 7);
		c.fill();
		if (number) {
			c.fillStyle = dark;
			c.font = '800 15px Lexend, sans-serif';
			c.textAlign = 'center';
			c.textBaseline = 'middle';
			c.fillText(String(number), 0, -69);
		}
		c.restore();
	}
	K.proto({
		id: 'road-ahead',
		name: 'Road ahead',
		css: `
#app { --font: 'Lexend'; --bg: #8ccdf0; --ink: #13263a; --muted: #3c546b; --go: #13263a; --go-ink: #fff; --r: 20px; --nav: #fff; --nav-ink: #4b6076; --nav-on: #13263a; }
.view { position: absolute; inset: 0; width: 100%; height: 100%; }
.ride10 { position: absolute; inset: 0; padding: 14px 20px calc(16px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; }
.ride10 button { pointer-events: auto; }
.sky { display: flex; justify-content: space-between; align-items: flex-start; }
.sky b { display: block; font-size: min(20vw, 12dvh); line-height: 1; font-weight: 750; letter-spacing: -0.06em; } .sky span { display: block; font-size: 21px; line-height: 1.25; font-weight: 600; letter-spacing: -0.02em; }
.sky p + p { text-align: right; } .sky p + p b { font-size: min(16vw, 9.500dvh); line-height: 1.26; }
.sky .off { padding: 2px 10px; margin-left: -10px; border-radius: 10px; width: max-content; } .sky .off[data-feel='under'], .sky .off[data-feel='over'] { background: #13263a; color: #fff; margin-left: 0; }
.low { display: grid; gap: 12px; }
.low ul { display: flex; gap: 8px; } .low li { flex: 1; padding: 9px 14px 10px; border-radius: 16px; background: rgb(255 255 255 / 0.93); font-size: 15px; line-height: 1.2; font-weight: 500; color: var(--muted); } .low li b { display: block; font-size: 27px; line-height: 1.05; font-weight: 700; letter-spacing: -0.04em; color: var(--ink); }
.keys { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; } .keys button { min-height: 64px; border-radius: 20px; background: #fff; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 18px; font-weight: 650; letter-spacing: -0.02em; } .keys button:active { background: #dfeaf1; } .keys .main { grid-column: span 2; background: #13263a; color: #fff; font-size: 20px; }
@media (min-width: 900px) {
  .ride10 { padding: 28px 48px 32px; } .sky b { font-size: min(13vw, 24dvh); } .sky p + p b { font-size: min(11vw, 20dvh); line-height: 1.2; } .sky span { font-size: 28px; }
  .low { grid-template-columns: auto minmax(0, 520px); justify-content: space-between; align-items: end; } .low li { padding: 14px 24px 16px; font-size: 18px; border-radius: 20px; } .low li b { font-size: clamp(32px, 3vw, 44px); } .keys button { min-height: 76px; }
}
@media (max-height: 480px) { .ride10 { padding: 6px 22px 10px; } .sky b { font-size: 26dvh; } .sky p + p b { font-size: 21dvh; line-height: 1.24; } .sky span { font-size: 17px; } .low { grid-template-columns: auto minmax(0, 340px); justify-content: space-between; align-items: end; } .low li { padding: 6px 12px; font-size: 13px; } .low li b { font-size: 21px; } .keys button { min-height: 52px; } }
.start10 { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 18px 20px 14px; }
.signs { display: grid; gap: 10px; justify-items: start; }
.signs button { width: 88%; min-height: 86px; padding: 10px 40px 10px 20px; text-align: left; color: #fff; background: var(--c); clip-path: polygon(0 0, calc(100% - 34px) 0, 100% 50%, calc(100% - 34px) 100%, 0 100%); }
.signs button:active { filter: brightness(1.12); } .signs button:focus-visible { outline: 4px solid #fff; outline-offset: -8px; }
.signs b { display: block; font-size: 25px; line-height: 1.1; font-weight: 700; letter-spacing: -0.04em; } .signs span { font-size: 17px; line-height: 1.35; font-weight: 500; }
.setup { min-height: 54px; padding: 0 18px; width: max-content; max-width: 100%; border-radius: 27px; background: #fff; display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 550; }
@media (min-width: 900px) { .start10 { padding: 48px 56px 32px; } .signs { gap: 16px; } .signs button { width: min(620px, 60%); min-height: 118px; padding-left: 32px; } .signs b { font-size: 40px; } .signs span { font-size: 21px; } }
@media (max-height: 480px) { .start10 { padding: 10px 22px; } .signs { gap: 6px; } .signs button { width: 56%; min-height: 64px; padding-block: 4px; } .signs b { font-size: 20px; } .signs span { font-size: 14px; } .setup { min-height: 44px; } }
.fin { --panel: #fff; }
`,
		start(root) {
			const C = { workout: '#c04a10', climb: '#a81733', outside: '#1f7a4b' };
			root.innerHTML = `<canvas class="view" aria-hidden="true"></canvas><div class="start10"><div class="signs">${R.menu.map((m) => `<button style="--c:${C[m.id]}" data-do="begin-${m.id}" aria-label="Start ${m.name}, ${m.short}"><b>${m.name}</b><span>${m.short}</span></button>`).join('')}</div>${K.setupButton()}</div>`;
			const canvas = K.$('.view', root);
			return { frame: () => K.asRide('outside', () => scene(canvas, 0, { still: true, at: 200 })) };
		},
		ride(root) {
			const { kind } = R.v;
			const top = {
				workout:
					'<p><b data-v="power"></b><span class="off" data-v="goal"></span></p><p><b data-v="left"></b><span data-v="after"></span></p>',
				climb:
					'<p><b data-v="power"></b><span data-v="goal"></span></p><p><b data-v="gradeText"></b><span data-v="after"></span></p>',
				outside:
					'<p><b data-v="kmhInt"></b><span data-v="goal"></span></p><p><b data-v="gradeText"></b><span data-v="after"></span></p>'
			}[kind];
			const li = (key, label) => `<li><b data-v="${key}"></b>${label}</li>`;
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
			root.innerHTML = `<canvas class="view" aria-hidden="true"></canvas><div class="ride10"><div class="sky">${top}</div><div class="low"><ul>${low}</ul><div class="keys">${keys}</div></div></div>`;
			const canvas = K.$('.view', root);
			return {
				tick() {
					const x = K.values();
					const { v } = R;
					x.kmhInt = F.int(v.kmh);
					x.gradeText = `${x.grade}%`;
					if (kind === 'workout') {
						x.goal =
							v.feel === 'on' ? `Hold ${x.target} W` : `${Math.abs(v.off)} W ${v.feel} ${x.target}`;
						x.after = v.next ? `then ${x.next}` : 'then done';
						K.$('.off', root).dataset.feel = v.feel;
					} else {
						x.goal = kind === 'climb' ? `watts, ${x.kmh} km/h` : `km/h, ${x.km} km`;
						x.after = kind === 'climb' ? `${x.left} ${x.leftUnit} to go` : `${x.allLeft} to go`;
					}
					K.fill(root, x);
				},
				frame: (dt) => scene(canvas, dt)
			};
		},
		done: (root) =>
			K.finish(root, {
				zones: ZR,
				steeps: SR,
				art: (el) =>
					scene(el, 0, { still: true, at: R.ride.kind === 'workout' ? 0 : R.ride.total * 0.4 })
			})
	});
})();
