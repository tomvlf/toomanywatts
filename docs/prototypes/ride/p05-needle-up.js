// SPDX-License-Identifier: Apache-2.0
// 5. Needle up: the dial turns so that right is always straight up. Glance, see the needle
// lean, correct. The outer ring empties as the step runs out.
(() => {
	const MINT = '#6fe8cb';
	const NAVY = '#0f2350';
	/** What stands at the top: the target indoors, your threshold on a climb, your average outside. */
	function scale() {
		const { v, e } = R;
		if (v.kind === 'workout')
			return {
				mid: e.target,
				now: e.power,
				per: 1,
				tick: 10,
				label: 50,
				band: Math.max(8, e.target * 0.05),
				power: true
			};
		if (v.kind === 'climb')
			return { mid: R.ftp, now: e.power, per: 1, tick: 10, label: 50, band: 12, power: true };
		return {
			mid: v.avgKmh ?? 25,
			now: v.kmh ?? 0,
			per: 4.6,
			tick: 1,
			label: 5,
			band: 1,
			power: false
		};
	}
	let shown = null;
	function dial(canvas, dt) {
		const { c, w, h } = K.fit(canvas);
		if (!w) return;
		const { v } = R;
		const s = scale();
		shown =
			shown === null || Math.abs(shown - s.now) > 200
				? s.now
				: shown + (s.now - shown) * Math.min(1, dt * 4);
		const cx = w / 2;
		const cy = h / 2;
		const r = Math.min(w, h) / 2 - 4;
		const top = -Math.PI / 2;
		const rad = (value) => top + (R.clamp((value - s.mid) * s.per, -128, 128) * Math.PI) / 180;
		const arc = (q, a, b, width, color, cap = 'butt') => {
			c.beginPath();
			c.arc(cx, cy, q, a, b);
			c.lineWidth = width;
			c.strokeStyle = color;
			c.lineCap = cap;
			c.stroke();
		};
		c.fillStyle = '#17306a';
		c.beginPath();
		c.arc(cx, cy, r, 0, 7);
		c.fill();
		c.fillStyle = NAVY;
		c.beginPath();
		c.arc(cx, cy, r * 0.9, 0, 7);
		c.fill();
		// Time or distance left in this part.
		const left = v.kind === 'workout' ? 1 - v.partDone : 1 - v.done;
		if (left > 0.002) arc(r * 0.95, top, top + left * Math.PI * 2, r * 0.052, '#fff', 'round');
		// The scale, coloured by zone where it measures power.
		const q = r * 0.79;
		const lo = s.mid - 128 / s.per;
		const hi = s.mid + 128 / s.per;
		if (s.power) {
			let from = 0;
			R.zoneTop.forEach((share, i) => {
				const to = Math.min(share * R.ftp, 900);
				const a = Math.max(lo, from);
				const b = Math.min(hi, to);
				if (b > a) arc(q, rad(a) + 0.008, rad(b) - 0.008, r * 0.075, K.ZONE[i + 1]);
				from = to;
			});
		} else arc(q, rad(lo), rad(hi), r * 0.075, '#3d5fa8');
		c.fillStyle = '#c9d6f2';
		c.strokeStyle = '#8fa6d8';
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		c.font = `600 ${Math.max(15, r * 0.085)}px Barlow, sans-serif`;
		for (let t = Math.ceil(lo / s.tick) * s.tick; t <= hi; t += s.tick) {
			if (t < 0) continue;
			const a = rad(t);
			const big = t % s.label === 0;
			const p = (k) => [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
			c.lineWidth = big ? 3 : 1.5;
			c.beginPath();
			c.moveTo(...p(0.735));
			c.lineTo(...p(big ? 0.69 : 0.71));
			c.stroke();
			if (big && Math.abs(a - top) > 0.22 && Math.abs(a - top) < 1.75)
				c.fillText(String(t), ...p(0.615));
		}
		// The window at the top: be in here.
		const on = v.feel === null ? Math.abs(s.now - s.mid) <= s.band : v.feel === 'on';
		arc(q, rad(s.mid - s.band), rad(s.mid + s.band), r * 0.075 + 14, '#fff');
		arc(
			q,
			rad(s.mid - s.band) + 0.018,
			rad(s.mid + s.band) - 0.018,
			r * 0.075 + 8,
			on ? MINT : NAVY
		);
		// The needle.
		const a = rad(shown);
		c.save();
		c.translate(cx, cy);
		c.rotate(a + Math.PI / 2);
		c.fillStyle = on ? MINT : '#ffb35c';
		c.strokeStyle = NAVY;
		c.lineWidth = 5;
		c.beginPath();
		c.moveTo(0, -r * 0.86);
		c.lineTo(r * 0.05, -r * 0.56);
		c.lineTo(-r * 0.05, -r * 0.56);
		c.closePath();
		c.stroke();
		c.fill();
		c.restore();
	}
	K.proto({
		id: 'needle-up',
		name: 'Needle up',
		css: `
#app { --font: 'Barlow'; --bg: #0b1a3d; --ink: #fff; --muted: #a9bbe3; --go: ${MINT}; --go-ink: #0b1a3d; --r: 18px; --nav: #0f2350; --nav-ink: #a9bbe3; --nav-on: ${MINT}; --focus: #fff; --panel: #17306a; --panel-ink: #fff; --panel-muted: #b9c8ea; --panel-line: #2b4688; --panel-soft: #2b4688; --bad: #ffb3a8; --on: #2ba586; }
.ride5 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto auto auto; gap: 14px; padding: 12px 20px calc(16px + env(safe-area-inset-bottom)); }
.dial { position: relative; }
.dial canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.dial div { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; container-type: size; }
.dial b { font-size: min(27cqw, 27cqh); line-height: 0.9; font-weight: 700; letter-spacing: -0.03em; }
.dial span { font-size: min(10cqw, 10cqh); line-height: 1.15; font-weight: 600; color: #fff; }
.time5 { display: flex; justify-content: space-between; align-items: flex-end; }
.time5 b { display: block; font-size: min(23vw, 11.500dvh); line-height: 0.86; font-weight: 700; letter-spacing: -0.03em; }
.time5 p + p { text-align: right; } .time5 p + p b { font-size: min(11.500vw, 6dvh); line-height: 1.05; }
.time5 span, .more5 { font-size: 17px; line-height: 1.3; color: var(--muted); font-weight: 500; }
.more5 { display: flex; justify-content: space-between; padding-top: 12px; border-top: 2px solid #1d3673; }
.more5 b { font-size: 26px; line-height: 1; font-weight: 700; color: #fff; margin-left: 6px; }
.keys { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.keys button { min-height: 64px; border-radius: 18px; background: #1d3673; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 19px; font-weight: 600; }
.keys button:active { background: #29478f; }
.keys .main { grid-column: span 2; background: ${MINT}; color: #0b1a3d; font-size: 21px; font-weight: 700; } .keys .main:active { background: #4fd0b2; }
@media (min-width: 900px) {
  .ride5 { grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) min(62vh, 50vw) minmax(0, 1fr); gap: 28px 40px; padding: 28px 56px 36px; }
  .dial { grid-column: 2; grid-row: 1; margin: 0 -40px; }
  .time5 { grid-column: 1; grid-row: 1; flex-direction: column; justify-content: center; align-items: flex-start; gap: 5dvh; }
  .time5 b { font-size: min(9.600vw, 18dvh); } .time5 p + p { text-align: left; } .time5 p + p b { font-size: min(6vw, 11dvh); }
  .time5 span { font-size: 24px; }
  .more5 { grid-column: 3; grid-row: 1; flex-direction: column; justify-content: center; align-items: flex-end; gap: 4dvh; border: 0; font-size: 24px; text-align: right; }
  .more5 b { display: block; margin: 0; font-size: min(7.500vw, 14dvh); line-height: 0.95; letter-spacing: -0.02em; }
  .keys { grid-column: 1 / -1; width: min(760px, 100%); margin: 0 auto; } .keys button { min-height: 72px; }
}
@media (max-height: 480px) {
  .ride5 { grid-template: minmax(0, 1fr) auto auto / 42% minmax(0, 1fr); gap: 8px 24px; padding: 8px 24px 10px; }
  .dial { grid-row: 1 / 4; } .time5 b { font-size: 25dvh; } .time5 p + p b { font-size: 12dvh; } .keys button { min-height: 54px; } .time5 { align-items: center; } .more5 { padding-top: 6px; }
}
.start5 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto auto; padding: 8px 20px 10px; }
.wheel { position: relative; }
.wheel .hub { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: min(46vw, 25dvh); aspect-ratio: 1; border-radius: 50%; background: ${MINT}; color: #0b1a3d; font-size: min(9vw, 5dvh); font-weight: 700; }
.wheel .hub:active { background: #4fd0b2; }
.wheel canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.pick5 { display: grid; gap: 8px; }
.pick5 label { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 60px; padding: 0 18px; border-radius: 18px; background: #132a5c; font-size: 20px; font-weight: 600; cursor: pointer; }
.pick5 label span { color: var(--muted); font-size: 17px; font-weight: 500; }
.pick5 input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.pick5 label:has(:checked) { background: #fff; color: #0b1a3d; } .pick5 label:has(:checked) span { color: #3b5088; }
.pick5 label:has(:focus-visible) { outline: 3px solid ${MINT}; outline-offset: 2px; }
.setup { min-height: 52px; display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 17px; }
@media (min-width: 900px) { .start5 { grid-template: 1fr auto auto 1fr / 1.1fr 1fr; padding: 24px 56px; column-gap: 56px; } .wheel { grid-row: 1 / -1; } .pick5 { grid-row: 2; } .pick5 label { min-height: 88px; font-size: 28px; padding: 0 28px; } .pick5 label span { font-size: 20px; } .setup { grid-row: 3; min-height: 72px; font-size: 19px; } .wheel .hub { width: min(20vw, 34dvh); font-size: min(4vw, 7dvh); } }
@media (max-height: 480px) { .start5 { grid-template: 1fr auto / 40% 1fr; column-gap: 20px; } .wheel { grid-row: 1 / 3; } .pick5 { align-content: center; } .pick5 label { min-height: 52px; } .wheel .hub { width: 34dvh; font-size: 9dvh; } }
.f-art { --art: #0f2350; }
`,
		start(root) {
			root.innerHTML = `<div class="start5"><div class="wheel"><canvas aria-hidden="true"></canvas><button class="hub" data-do="start">Start</button></div>
				<div class="pick5" role="radiogroup" aria-label="Ride">${R.menu.map((m, i) => `<label><input type="radio" name="ride" value="${m.id}"${i ? '' : ' checked'}>${m.name}<span>${m.short}</span></label>`).join('')}</div>${K.setupButton()}</div>`;
			const canvas = K.$('canvas', root);
			const pick = () => K.$('input:checked', root).value;
			return { pick, frame: () => K.asRide(pick(), () => round(canvas, 0)) };
		},
		ride(root) {
			shown = null;
			const { kind } = R.v;
			const mid = {
				workout: '<b data-v="power"></b><span data-v="of"></span>',
				climb: '<b data-v="power"></b><span data-v="of"></span>',
				outside: '<b data-v="kmhInt"></b><span data-v="of"></span>'
			}[kind];
			const time = {
				workout: `<p><span>Time left</span><b data-v="left"></b></p><p><span>Next</span><b data-v="next"></b><span data-v="nextLen"></span></p>`,
				climb: `<p><span>Gradient</span><b data-v="gradeText"></b></p><p><span>To the top</span><b data-v="farText"></b><span data-v="upText"></span></p>`,
				outside: `<p><span>Gradient</span><b data-v="gradeText"></b></p><p><span>Distance</span><b data-v="kmText"></b><span data-v="toGo"></span></p>`
			}[kind];
			const more = {
				workout:
					'<p>Cadence<b data-v="cad"></b></p><p>Heart<b data-v="hr"></b></p><p>To go<b data-v="allLeft"></b></p>',
				climb:
					'<p>Cadence<b data-v="cad"></b></p><p>Heart<b data-v="hr"></b></p><p>Gear<b data-v="gear"></b></p>',
				outside:
					'<p>Power<b data-v="power"></b></p><p>Heart<b data-v="hr"></b></p><p>Time<b data-v="t"></b></p>'
			}[kind];
			const keys = {
				workout: `<button data-do="easier" aria-label="Easier">${K.icon('minus')}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="harder" aria-label="Harder">${K.icon('plus')}</button><button data-do="skip" aria-label="Skip">${K.icon('skip')}</button>`,
				climb: `<button data-do="gear-down" aria-label="Easier gear">${K.icon('minus')}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="gear-up" aria-label="Harder gear">${K.icon('plus')}</button>`,
				outside: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button>`
			}[kind];
			root.innerHTML = `<div class="ride5"><div class="dial"><canvas aria-hidden="true"></canvas><div>${mid}</div></div><div class="time5">${time}</div><div class="more5">${more}</div><div class="keys">${keys}</div></div>`;
			const canvas = K.$('canvas', root);
			return {
				tick() {
					const x = K.values();
					x.kmhInt = F.int(R.v.kmh);
					x.of =
						kind === 'workout'
							? `of ${x.target} W${R.s.bias === 100 ? '' : `, ${x.bias}`}`
							: kind === 'climb'
								? 'watts'
								: 'km/h';
					x.gradeText = `${x.grade}%`;
					x.farText = `${x.left} ${x.leftUnit}`;
					x.upText = `${x.upLeft} m up`;
					x.kmText = `${x.km} km`;
					x.toGo = `average ${x.avgKmh} km/h`;
					K.fill(root, x);
				},
				frame: (dt) => dial(canvas, dt)
			};
		},
		done: (root) => K.finish(root, { art: (el) => round(el, 1) })
	});
	/** The whole ride around the clock, for before and after. */
	function round(canvas, done) {
		const { c, w, h } = K.fit(canvas);
		if (!w) return;
		const { ride } = R;
		const r = Math.min(w, h) / 2 - 10;
		const inner = r * 0.62;
		c.translate(w / 2, h / 2);
		const list = ride.kind === 'workout' ? ride.parts : ride.bands;
		for (const p of list) {
			const a = (p.from / ride.total) * Math.PI * 2 - Math.PI / 2;
			const b =
				(p.to / ride.total) * Math.PI * 2 -
				Math.PI / 2 -
				(ride.kind === 'workout' ? 0.012 : -0.004);
			c.fillStyle = K.hue(p);
			c.beginPath();
			const n = Math.max(2, Math.ceil((b - a) / 0.03));
			for (let i = 0; i <= n; i++) {
				const t = a + ((b - a) * i) / n;
				const q =
					inner + (r - inner) * R.high(Math.min(p.from + ((p.to - p.from) * i) / n, p.to - 0.5));
				c.lineTo(Math.cos(t) * q, Math.sin(t) * q);
			}
			c.arc(0, 0, inner, b, a, true);
			c.fill();
		}
		if (done) {
			c.fillStyle = MINT;
			c.font = `700 ${r * 0.3}px Barlow, sans-serif`;
			c.textAlign = 'center';
			c.textBaseline = 'middle';
			c.fillText('Done', 0, 0);
		}
	}
})();
