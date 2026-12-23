// SPDX-License-Identifier: Apache-2.0
// 7. Record: the ride as a record on a player. The needle stays at the top, the efforts come
// round to it, and the buttons are the ones everybody knows. In a workout the label in the middle
// is your power: it grows and shrinks inside a fixed ring, which is the target.
(() => {
	const BG = '#2a1533';
	const ZR = ['', '#9d8fb5', '#5fa8ee', '#5fcf94', '#f3c04a', '#ff9350', '#ff6257', '#d17af0'];
	const SR = ['', '#5fcf94', '#f3c04a', '#ff9350', '#ff5a6e'];
	/** The label: calm when you are right, blue when there is room left, red when it spills over. */
	const LABEL = { on: [109, 68, 137], under: [38, 98, 205], over: [201, 54, 44] };
	const label = { size: 1, rgb: [...LABEL.on] };
	/** How far the label is from its ring: next to nothing when on target, then twice the gap. */
	const reach = () => {
		const { target } = R.v;
		if (!target) return 1;
		const gap = R.e.power / R.e.target - 1;
		const free = Math.max(8, target * 0.05) / target;
		const size = Math.abs(gap) < free ? gap * 0.25 : gap - Math.sign(gap) * free * 0.75;
		return R.clamp(1 + size * 2, 0.5, 1.19);
	};
	/** What you really rode, cut into the record. Kept as a path: it only grows once a second. */
	const cut = { n: -1, key: '', path: null };
	function groove(inner, deep) {
		const { trace } = R.s;
		const key = `${R.ride.id}|${Math.round(inner)}|${R.ride.total}`;
		if (cut.n === trace.length && cut.key === key) return cut.path;
		Object.assign(cut, { n: trace.length, key, path: new Path2D() });
		const step = 5;
		for (let i = 0; i < trace.length; i += step) {
			const some = trace.slice(i, i + step);
			const p = some.reduce((n, q) => n + q.p, 0) / some.length;
			const a = (some[0].x / R.ride.total) * Math.PI * 2 - Math.PI / 2;
			const q = inner + deep * Math.min(1, p / R.ftp / 1.3);
			// After a skip the needle is lifted, so the line starts again.
			const lifted = i > 0 && Math.abs(some[0].x - trace[i - step].x) > step * 2;
			cut.path[lifted ? 'moveTo' : 'lineTo'](Math.cos(a) * q, Math.sin(a) * q);
		}
		return cut.path;
	}
	/** The ride wound round a disc, turned so that now is under the needle. */
	function disc(canvas, o = {}) {
		const { c, w, h } = K.fit(canvas);
		if (!w) return;
		const { ride } = R;
		const r = Math.min(w, h) / 2 - 16;
		const live = o.cut && !o.still;
		const inner = r * (live ? 0.67 : 0.6);
		const turn = o.still ? 0 : (R.e.x / ride.total) * Math.PI * 2;
		const TAU = Math.PI * 2;
		c.translate(w / 2, h / 2 + 6);
		c.fillStyle = '#1b0b22';
		c.beginPath();
		c.arc(0, 0, r, 0, 7);
		c.fill();
		c.strokeStyle = 'rgb(255 255 255 / 0.05)';
		c.lineWidth = 1;
		for (let q = inner + 6; q < r; q += 7) {
			c.beginPath();
			c.arc(0, 0, q, 0, 7);
			c.stroke();
		}
		const list = ride.kind === 'workout' ? ride.parts : ride.bands;
		const at = (x) => (x / ride.total) * TAU - TAU / 4 - turn;
		// A changed intensity counts from the step you are in.
		const hard = (p) => (live && p.to > R.e.x ? R.s.bias / 100 : 1);
		const piece = (p, from, to, alpha) => {
			if (to <= from) return;
			const a = at(from);
			const b = at(to) - (ride.kind === 'workout' && to === p.to ? 0.014 : -0.004);
			c.globalAlpha = alpha;
			c.fillStyle = K.hue(p, ZR, SR);
			c.beginPath();
			const n = Math.max(2, Math.ceil(Math.abs(b - a) / 0.03));
			for (let i = 0; i <= n; i++) {
				const t = a + ((b - a) * i) / n;
				const q =
					inner +
					(r - 6 - inner) *
						Math.min(1, R.high(Math.min(from + ((to - from) * i) / n, p.to - 0.5)) * hard(p));
				c.lineTo(Math.cos(t) * q, Math.sin(t) * q);
			}
			c.arc(0, 0, inner, b, a, true);
			c.fill();
			c.globalAlpha = 1;
		};
		const now = o.still ? 0 : R.e.x;
		for (const p of list) {
			piece(p, p.from, Math.min(p.to, now), 0.34);
			piece(p, Math.max(p.from, now), p.to, o.cut && o.still ? 0.5 : 1);
		}
		if (o.cut) {
			c.save();
			c.rotate(-turn);
			c.strokeStyle = '#fff';
			c.lineWidth = Math.max(2, r / 90);
			c.lineJoin = 'round';
			c.stroke(groove(inner, r - 6 - inner));
			c.restore();
		}
		if (o.map) {
			c.save();
			c.beginPath();
			c.arc(0, 0, inner - 6, 0, 7);
			c.clip();
			c.drawImage(o.map, -inner, -inner, inner * 2, inner * 2);
			c.restore();
		} else if (live) {
			const ring = (inner - 6) * 0.84;
			const goal = LABEL[R.v.feel] ?? LABEL.on;
			const ease = Math.min(1, (o.dt ?? 1) * 5);
			label.size += (reach() - label.size) * ease;
			label.rgb = label.rgb.map((n, i) => n + (goal[i] - n) * ease);
			c.fillStyle = `rgb(${label.rgb.map(Math.round).join(' ')})`;
			c.beginPath();
			c.arc(0, 0, ring * label.size, 0, 7);
			c.fill();
			c.strokeStyle = '#fff';
			c.lineWidth = Math.max(3, r / 55);
			c.beginPath();
			c.arc(0, 0, ring + c.lineWidth / 2, 0, 7);
			c.stroke();
		} else {
			c.fillStyle = o.hub ?? '#3d2248';
			c.beginPath();
			c.arc(0, 0, inner - 6, 0, 7);
			c.fill();
		}
		if (!o.still) {
			c.fillStyle = '#fff';
			c.beginPath();
			c.moveTo(0, -inner + 4);
			c.lineTo(-13, -r - 14);
			c.lineTo(13, -r - 14);
			c.fill();
		}
		return inner - 6;
	}
	K.proto({
		id: 'record',
		name: 'Record',
		css: `
#app { --font: 'Gabarito'; --bg: ${BG}; --ink: #fdf4ff; --muted: #cdb6d6; --go: #fdf4ff; --go-ink: #2a1533; --r: 30px; --nav: #21102a; --nav-ink: #cdb6d6; --nav-on: #fff; --focus: #fff; --panel: #3d2248; --panel-ink: #fdf4ff; --panel-muted: #cdb6d6; --panel-line: #56345f; --panel-soft: #56345f; --bad: #ffb0ac; --on: #3fae78; }
.ride7 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto auto auto auto; gap: 14px; padding: 8px 22px calc(18px + env(safe-area-inset-bottom)); }
.disc { position: relative; } .disc canvas { position: absolute; inset: 0 -16px; width: calc(100% + 32px); height: 100%; }
.disc .hub { position: absolute; inset: 6px 0 -6px; display: grid; place-content: center; text-align: center; container-type: size; pointer-events: none; }
.disc .hub b { font-size: min(25cqw, 25cqh); line-height: 0.88; font-weight: 700; letter-spacing: -0.04em; }
.disc .hub span { font-size: min(9.500cqw, 9.500cqh); line-height: 1.1; font-weight: 600; }
.track { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
.track b { display: block; font-size: 27px; line-height: 1.1; font-weight: 650; } .track span { font-size: 18px; line-height: 1.3; color: var(--muted); }
.disc .aim b { font-size: min(23cqw, 23cqh); } .disc .aim span { font-size: min(8.500cqw, 8.500cqh); }
.track .aim { font-size: 21px; line-height: 23px; } .track .off { color: #fff; font-weight: 700; }
.track .big { font-size: min(17vw, 9dvh); line-height: 0.86; font-weight: 700; letter-spacing: -0.03em; white-space: nowrap; } .track .big small { font-size: 0.45em; margin-left: 0.12em; letter-spacing: 0; }
.duo { display: flex; justify-content: space-between; font-size: 18px; color: var(--muted); } .duo b { color: #fff; font-size: 24px; font-weight: 650; margin-left: 6px; }
.deck { display: grid; grid-template-columns: 1fr auto auto auto 1fr; align-items: center; justify-items: center; gap: 14px; }
.deck button { width: 68px; height: 68px; border-radius: 34px; display: grid; place-items: center; background: #452852; } .deck button:active { background: #5b3869; }
.deck .main { width: 92px; height: 92px; border-radius: 46px; background: #fdf4ff; color: ${BG}; }
.deck .plus { width: 60px; height: 48px; font-size: 17px; font-weight: 650; background: none; color: #fdf4ff; } .deck .plus:active { background: #452852; }
.vol { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; font-size: 18px; font-weight: 600; min-height: 48px; }
.vol output { min-width: 56px; text-align: right; }
.vol input { appearance: none; width: 100%; height: 48px; margin: 0; background: none; cursor: pointer; }
.vol input::-webkit-slider-runnable-track { height: 10px; border-radius: 5px; background: linear-gradient(90deg, #fdf4ff var(--at), #56345f var(--at)); } .vol input::-moz-range-track { height: 10px; border-radius: 5px; background: linear-gradient(90deg, #fdf4ff var(--at), #56345f var(--at)); }
.vol input::-webkit-slider-thumb { appearance: none; width: 32px; height: 32px; margin-top: -11px; border-radius: 16px; background: #fdf4ff; } .vol input::-moz-range-thumb { width: 32px; height: 32px; border: 0; border-radius: 16px; background: #fdf4ff; }
@media (min-width: 900px) {
  .ride7 { grid-template: 1fr auto auto auto auto 1fr / minmax(0, 1.15fr) minmax(0, 1fr); gap: 30px 64px; padding: 24px 72px 24px 40px; }
  .disc { grid-row: 1 / -1; } .track { grid-column: 2; grid-row: 2; flex-direction: column-reverse; align-items: flex-start; } .track .big { font-size: min(14vw, 25dvh); } .track b { font-size: 38px; } .track span { font-size: 24px; } .track .aim { font-size: 32px; line-height: 38px; }
  .duo { grid-column: 2; grid-row: 3; font-size: clamp(17px, 1.550vw, 22px); justify-content: flex-start; gap: clamp(18px, 2.700vw, 40px); white-space: nowrap; } .duo b { font-size: clamp(28px, 2.800vw, 40px); } .deck { grid-column: 2; grid-row: 4; justify-content: start; grid-template-columns: auto auto auto auto auto; } .deck .plus { order: 5; width: 90px; } .deck i { display: none; } .vol { grid-column: 2; grid-row: 5; font-size: 21px; }
}
@media (max-width: 380px) { .deck { gap: 8px; } .deck button { width: 60px; height: 60px; } .deck .main { width: 80px; height: 80px; } }
@media (max-height: 480px) {
  .ride7 { grid-template: 1fr auto auto auto 1fr / 46% minmax(0, 1fr); gap: 8px 22px; padding: 6px 22px; } .disc { grid-row: 1 / -1; } .track, .duo, .deck { grid-column: 2; } .track { grid-row: 2; } .track .big { font-size: 24dvh; } .track b { font-size: 21px; } .track span { font-size: 15px; } .track .aim { font-size: 18px; line-height: 20px; } .duo { grid-row: 3; font-size: 16px; } .duo b { font-size: 21px; } .deck { grid-row: 4; } .deck button { width: 56px; height: 56px; } .deck .main { width: 72px; height: 72px; } .vol { display: none; }
}
.start7 { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; padding-bottom: 6px; }
.shelf { display: flex; gap: 10px; padding: 8px 8%; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
.album { flex: 0 0 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; scroll-snap-align: center; text-align: center; }
.album div { position: relative; } .album canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.album .hit { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: 104px; height: 104px; border-radius: 52px; background: #fdf4ff; color: ${BG}; display: grid; place-items: center; margin-top: 6px; } .album .hit:active { background: #e7cdee; }
.album b { display: block; font-size: 36px; line-height: 1.05; font-weight: 700; letter-spacing: -0.02em; } .album span { display: block; margin: 6px 0 4px; font-size: 19px; color: var(--muted); }
.start7 h1 { padding: 18px 22px 0; font-size: 22px; font-weight: 650; }
.setup { min-height: 60px; width: 100%; display: flex; align-items: center; justify-content: center; gap: 10px; font-size: 17px; color: var(--muted); }
@media (min-width: 900px) { .start7 { grid-template-rows: minmax(0, 1fr) auto; padding: 32px 40px 16px; } .start7 h1 { display: none; } .shelf { padding: 0; gap: 32px; } .album { flex: 1 1 0; } .album b { font-size: clamp(32px, 3.200vw, 52px); } .album span { font-size: 22px; } .album .hit { width: 132px; height: 132px; border-radius: 66px; } }
@media (max-width: 380px) { .deck { gap: 8px; } .deck button { width: 60px; height: 60px; } .deck .main { width: 80px; height: 80px; } }
@media (max-height: 480px) { .start7 h1 { display: none; } .start7 { grid-template-rows: minmax(0, 1fr) auto; } .shelf { padding: 4px 20px; } .album { flex: 1 1 0; } .album b { font-size: 22px; } .album span { font-size: 15px; margin: 0; } .album .hit { width: 60px; height: 60px; } .setup { min-height: 44px; } }
`,
		start(root) {
			root.innerHTML = `<div class="start7"><h1>Up next</h1><div class="shelf">${R.menu.map((m) => `<div class="album"><div><canvas data-ride="${m.id}" aria-hidden="true"></canvas><button class="hit" data-do="begin-${m.id}" aria-label="Start ${m.name}">${K.icon('play', 48)}</button></div><p><b>${m.name}</b><span>${m.short}</span></p></div>`).join('')}</div>${K.setupButton()}</div>`;
			return {
				frame() {
					for (const el of K.$$('canvas', root))
						K.asRide(el.dataset.ride, () => disc(el, { still: true }));
				}
			};
		},
		ride(root) {
			const { kind } = R.v;
			const w = kind === 'workout';
			const hub = {
				workout: '<b data-v="power"></b><span data-v="of"></span>',
				climb: '<b data-v="power"></b><span>watts</span>',
				outside: ''
			}[kind];
			const deck = {
				workout: `<i></i><button data-do="back" aria-label="Back">${K.icon('back', 30)}</button><button class="main" data-do="pause" aria-label="Pause">${K.icon('pause', 44)}</button><button data-do="skip" aria-label="Skip">${K.icon('skip', 30)}</button><button class="plus" data-do="extend" aria-label="One minute more">+1 min</button>`,
				climb: `<i></i><button data-do="gear-down" aria-label="Easier gear">${K.icon('minus', 30)}</button><button class="main" data-do="pause" aria-label="Pause">${K.icon('pause', 44)}</button><button data-do="gear-up" aria-label="Harder gear">${K.icon('plus', 30)}</button><i></i>`,
				outside: `<i></i><i></i><button class="main" data-do="pause" aria-label="Pause">${K.icon('pause', 44)}</button><i></i><i></i>`
			}[kind];
			const slider = {
				workout: ['Intensity', 75, 125, 1],
				climb: ['Slope felt', 0, 100, 10]
			}[kind];
			root.innerHTML = `<div class="ride7"><div class="disc"><canvas aria-hidden="true"></canvas><div class="hub${w ? ' aim' : ''}">${hub}</div></div>
				<div class="track"><p><b data-v="title"></b><span${w ? ' class="aim"' : ''} data-v="sub"></span></p><b class="big"><i style="font-style:normal" data-v="big"></i><small data-v="unit"></small></b></div>
				<div class="duo">${kind === 'outside' ? '<p>Power<b data-v="power"></b></p>' : '<p>Cadence<b data-v="cad"></b></p>'}<p>Heart<b data-v="hr"></b></p>${kind === 'climb' ? '<p>Gear<b data-v="gear"></b></p>' : w ? '<p>To go<b data-v="allLeft"></b></p>' : '<p>Time<b data-v="t"></b></p>'}</div>
				<div class="deck">${deck}</div>
				${slider ? `<label class="vol"><span>${slider[0]}</span><input type="range" min="${slider[1]}" max="${slider[2]}" step="${slider[3]}"><output></output></label>` : ''}</div>`;
			const canvas = K.$('.disc canvas', root);
			const range = K.$('.vol input', root);
			range?.addEventListener('input', () =>
				w ? R.setBias(+range.value) : R.setLevel(+range.value)
			);
			const map = document.createElement('canvas');
			map.style.cssText = 'position:absolute;visibility:hidden;width:300px;height:300px';
			if (kind === 'outside') root.append(map);
			return {
				tick() {
					const x = K.values();
					const { v, s } = R;
					const off = v.feel === 'under' || v.feel === 'over';
					x.of = `of ${x.target} W`;
					K.$('[data-v="sub"]', root).classList.toggle('off', off);
					x.title = w ? v.part.name : kind === 'climb' ? `${x.grade}%` : v.part.name;
					x.sub = w
						? v.feel === 'under'
							? `${-v.off} W under`
							: v.feel === 'over'
								? `${v.off} W over`
								: `then ${x.next}`
						: kind === 'climb'
							? `then ${x.next}`
							: `${x.grade}%, ${x.km} km`;
					x.big = kind === 'outside' ? F.int(v.kmh) : x.left;
					x.unit = kind === 'outside' ? 'km/h' : x.leftUnit;
					K.fill(root, x);
					if (range) {
						const value = w ? s.bias : s.level;
						range.value = value;
						range.style.setProperty(
							'--at',
							`${((value - range.min) / (range.max - range.min)) * 100}%`
						);
						K.set(K.$('output', root), `${value}%`);
					}
				},
				frame(dt) {
					if (kind === 'outside') K.map(map, { zoom: 105, line: 6, dot: 11 });
					disc(canvas, kind === 'outside' ? { map } : { cut: w, dt });
				}
			};
		},
		done: (root) =>
			K.finish(root, {
				zones: ZR,
				steeps: SR,
				art: (el) => disc(el, { still: true, cut: R.ride.kind === 'workout' })
			})
	});
})();
