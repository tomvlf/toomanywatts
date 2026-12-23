// SPDX-License-Identifier: Apache-2.0
// 4. Map and sheet: the same page as the activity you open afterwards. The ride fills the
// screen; a sheet holds the numbers and pulls up to show every part.
(() => {
	let open = 'half';
	K.proto({
		id: 'map-sheet',
		name: 'Map and sheet',
		css: `
#app { --font: 'Albert Sans'; --bg: #eff3ea; --ink: #14202b; --muted: #55616d; --go: #14202b; --go-ink: #fff; --r: 28px; --nav: #fff; --nav-on: #14202b; }
.ground { position: absolute; inset: 0; width: 100%; height: 100%; }
.sheet4 { position: absolute; left: 0; right: 0; bottom: 0; height: var(--h, 372px); max-height: calc(100% - 60px); display: grid; grid-template-rows: auto auto auto minmax(0, 1fr); background: #fff; border-radius: 22px 22px 0 0; box-shadow: 0 0 28px rgb(20 32 43 / 0.16); transition: height 0.28s cubic-bezier(0.2, 0.8, 0.2, 1); }
.sheet4.drag { transition: none; }
.grip { height: 48px; width: 100%; margin-top: -20px; padding-top: 20px; display: grid; place-items: center; touch-action: none; position: relative; z-index: 1; }
.grip::before { content: ''; width: 44px; height: 5px; border-radius: 3px; background: #c3cad0; }
.heads { padding: 0 20px; display: grid; grid-template-columns: 1fr 1fr auto; column-gap: 18px; row-gap: 14px; }
.heads p { font-size: 16px; line-height: 1.25; color: var(--muted); }
.heads b { display: block; color: var(--ink); font-weight: 700; letter-spacing: -0.035em; font-size: min(14vw, 56px); line-height: 1; }
.heads .s b { font-size: 36px; line-height: 1.05; }
.heads small { font-size: 0.42em; font-weight: 600; letter-spacing: 0; margin-left: 0.12em; }
.heads .x b { color: #1c5ee0; }
.heads[data-feel='over'] .x b { color: #c23d0d; } .heads[data-feel='under'] .x b { color: #1c5ee0; }
.keys { padding: 16px 20px; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.keys button { min-height: 60px; border-radius: 30px; background: #eef1f4; font-weight: 650; font-size: 18px; display: flex; align-items: center; justify-content: center; gap: 8px; }
.keys button:active { background: #dde3e8; }
.keys .main { grid-column: span 2; background: #14202b; color: #fff; font-size: 20px; }
.parts { overflow-y: auto; padding: 4px 20px 20px; border-top: 1px solid #e4e8eb; }
.parts li { display: grid; grid-template-columns: 10px 1fr auto auto; align-items: center; gap: 14px; min-height: 52px; font-size: 17px; border-bottom: 1px solid #edf0f2; }
.parts i { width: 10px; height: 28px; border-radius: 4px; }
.parts b { font-weight: 650; min-width: 64px; text-align: right; }
.parts span { color: var(--muted); }
.parts .past { color: #56626d; } .parts .past i { opacity: 0.45; }
.parts .now { background: #eef3fe; margin: 0 -20px; padding: 0 20px; font-weight: 700; } .parts .now span { color: var(--ink); }
.whole { position: absolute; display: none; }
.zoom { position: absolute; right: 14px; top: 14px; min-height: 48px; padding: 0 18px; border-radius: 24px; background: #fff; box-shadow: 0 2px 12px rgb(20 32 43 / 0.16); font-weight: 650; font-size: 16px; }
.title4 { position: absolute; left: 14px; top: 14px; min-height: 48px; padding: 0 18px; display: flex; align-items: center; gap: 10px; border-radius: 24px; background: #fff; box-shadow: 0 2px 12px rgb(20 32 43 / 0.16); font-weight: 650; font-size: 16px; }
.title4 span { color: var(--muted); font-weight: 500; }
@media (min-width: 900px) {
  .sheet4 { left: 20px; right: auto; top: 20px; bottom: 20px; width: 440px; height: auto !important; max-height: none; border-radius: 22px; grid-template-rows: auto auto minmax(0, 1fr); padding-top: 24px; }
  .grip { display: none; }
  .heads { padding: 0 24px; } .heads b { font-size: 62px; } .heads .s b { font-size: 40px; }
  .keys { padding: 20px 24px; } .parts { padding: 4px 24px 20px; } .parts .now { margin: 0 -24px; padding: 0 24px; }
  .whole { display: block; left: 480px; right: 20px; bottom: 20px; height: 150px; padding: 16px 22px 14px; border-radius: 22px; background: #fff; box-shadow: 0 0 28px rgb(20 32 43 / 0.16); }
  .whole p { display: flex; justify-content: space-between; font-size: 17px; font-weight: 650; } .whole p span { font-weight: 500; color: var(--muted); }
  .whole canvas { width: 100%; height: 84px; margin-top: 8px; }
  .title4 { left: 480px; top: 20px; } .zoom { right: 20px; top: 20px; }
}
@media (max-height: 480px) {
  .sheet4 { left: 8px; right: auto; top: 8px; bottom: 8px; width: 350px; height: auto !important; max-height: none; border-radius: 18px; grid-template-rows: auto auto minmax(0, 1fr); padding-top: 12px; }
  .grip, .title4 { display: none; } .heads { padding: 0 16px; row-gap: 6px; column-gap: 12px; } .heads b { font-size: 46px; } .heads .s b { font-size: 26px; } .heads p { font-size: 14px; }
  .keys { padding: 10px 16px; gap: 8px; } .keys button { min-height: 52px; font-size: 16px; } .parts { padding: 0 16px; } .parts .now { margin: 0 -16px; padding: 0 16px; }
}
.start4 { position: absolute; left: 0; right: 0; bottom: 0; background: #fff; border-radius: 22px 22px 0 0; padding: 18px 20px 14px; box-shadow: 0 0 28px rgb(20 32 43 / 0.16); }
.start4 label { position: relative; display: grid; grid-template-columns: 44px 1fr auto; gap: 14px; align-items: center; min-height: 68px; border-radius: 16px; padding: 0 12px; cursor: pointer; }
.start4 label:has(:checked) { background: #eef3fe; }
.start4 label:has(:focus-visible) { outline: 3px solid #1c5ee0; }
.start4 input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.start4 .ic { width: 44px; height: 44px; border-radius: 22px; background: #eef1f4; display: grid; place-items: center; }
.start4 label:has(:checked) .ic { background: #14202b; color: #fff; }
.start4 b { display: block; font-size: 19px; line-height: 1.25; font-weight: 700; } .start4 small { font-size: 16px; color: var(--muted); line-height: 1.3; }
.start4 .dot { width: 24px; height: 24px; border-radius: 12px; border: 2px solid #8b96a0; } .start4 label:has(:checked) .dot { border: 7px solid #1c5ee0; }
.start4 .go { width: 100%; margin-top: 12px; min-height: 64px; border-radius: 32px; }
.setup { width: 100%; min-height: 52px; margin-top: 4px; padding: 0 12px; display: flex; align-items: center; gap: 14px; color: var(--muted); font-size: 16px; }
@media (min-width: 900px) { .start4 { left: 20px; right: auto; bottom: 20px; width: 430px; border-radius: 22px; padding: 22px 20px 18px; } }
@media (max-height: 480px) { .start4 { left: 8px; top: 8px; bottom: 8px; right: auto; width: 370px; border-radius: 18px; padding: 8px 12px; overflow-y: auto; } .start4 label { min-height: 54px; } .start4 .go { min-height: 52px; margin-top: 4px; } }
.fin { --panel: #fff; } .f-art { --art: #e6edde; }
`,
		start(root) {
			root.innerHTML = `<canvas class="ground" aria-hidden="true"></canvas><div class="start4"><div role="radiogroup" aria-label="Ride">${R.menu
				.map(
					(m, i) =>
						`<label><input type="radio" name="ride" value="${m.id}"${i ? '' : ' checked'}><span class="ic">${K.icon(K.menuIcon[m.id])}</span><span><b>${m.name}</b><small>${m.short}</small></span><i class="dot"></i></label>`
				)
				.join('')}</div>${K.setupButton()}<button class="go" data-do="start">Start</button></div>`;
			const canvas = K.$('.ground', root);
			const pick = () => K.$('input:checked', root).value;
			const card = K.$('.start4', root);
			return {
				pick,
				frame() {
					K.asRide(pick(), () => ground(canvas, { whole: true, card }));
				}
			};
		},
		ride(root) {
			const { kind } = R.v;
			const n = (label, key, unit, cls = '') =>
				`<p class="${cls}"><b><i style="font-style:normal" data-v="${key}"></i>${unit ? `<small>${unit}</small>` : ''}</b>${label}</p>`;
			const far = `<p><b><i style="font-style:normal" data-v="left"></i><small data-v="leftUnit"></small></b>To the top</p>`;
			const heads = {
				workout:
					n('You', 'power', '', 'x') +
					n('Target', 'target') +
					n('Left', 'left') +
					n('Cadence', 'cad', '', 's') +
					n('Heart', 'hr', '', 's') +
					n('To go', 'allLeft', '', 's'),
				climb:
					n('Power', 'power', '', 'x') +
					n('Gradient', 'grade', '%') +
					far +
					n('Cadence', 'cad', '', 's') +
					n('Heart', 'hr', '', 's') +
					n('Gear', 'gear', '', 's'),
				outside:
					n('Speed', 'kmhInt', '', 'x') +
					n('Power', 'power') +
					n('Distance', 'km', 'km') +
					n('Cadence', 'cad', '', 's') +
					n('Heart', 'hr', '', 's') +
					n('Time', 't', '', 's')
			}[kind];
			const keys = {
				workout: `<button data-do="easier" aria-label="Easier">${K.icon('minus')}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="harder" aria-label="Harder">${K.icon('plus')}</button><button data-do="skip" aria-label="Skip">${K.icon('skip')}</button>`,
				climb: `<button data-do="gear-down" aria-label="Easier gear">${K.icon('minus')}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="gear-up" aria-label="Harder gear">${K.icon('plus')}</button>`,
				outside: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button>`
			}[kind];
			root.innerHTML = `<canvas class="ground" aria-hidden="true"></canvas>
				<div class="title4"><i style="font-style:normal">${R.ride.name}</i><span data-v="bias"></span></div>
				<button class="zoom" data-do="whole" aria-pressed="false">Whole ride</button>
				<div class="whole"><p>${kind === 'workout' ? 'Whole workout' : 'Whole ride'}<span data-v="allLeft"></span></p><canvas aria-hidden="true"></canvas></div>
				<div class="sheet4"><button class="grip" aria-label="Show more or less"></button><div class="heads">${heads}</div><div class="keys">${keys}</div><ul class="parts"></ul></div>`;
			const canvas = K.$('.ground', root);
			const strip = K.$('.whole canvas', root);
			const sheet = K.$('.sheet4', root);
			const list = K.$('.parts', root);
			const grip = K.$('.grip', root);
			const heights = () => ({ low: 148, half: 330, full: root.clientHeight - 70 });
			const place = () => sheet.style.setProperty('--h', `${heights()[open]}px`);
			place();
			let from = null;
			grip.addEventListener('pointerdown', (e) => {
				from = { y: e.clientY, h: sheet.offsetHeight, moved: false };
				grip.setPointerCapture(e.pointerId);
			});
			grip.addEventListener('pointermove', (e) => {
				if (!from) return;
				if (Math.abs(e.clientY - from.y) > 6) from.moved = true;
				if (!from.moved) return;
				sheet.classList.add('drag');
				sheet.style.setProperty(
					'--h',
					`${R.clamp(from.h + from.y - e.clientY, 120, heights().full)}px`
				);
			});
			grip.addEventListener('pointerup', () => {
				if (from?.moved) {
					const h = sheet.offsetHeight;
					open = Object.entries(heights()).sort(
						(a, b) => Math.abs(a[1] - h) - Math.abs(b[1] - h)
					)[0][0];
				}
				sheet.classList.remove('drag');
				place();
			});
			grip.addEventListener('click', () => {
				if (!from?.moved) open = { low: 'half', half: 'full', full: 'low' }[open];
				from = null;
				place();
			});
			let whole = false;
			let zoom = 0;
			let last = -1;
			return {
				do(what) {
					if (what !== 'whole') return false;
					whole = !whole;
					const b = K.$('.zoom', root);
					b.setAttribute('aria-pressed', whole);
					K.set(b, whole ? 'Follow me' : 'Whole ride');
					return true;
				},
				tick() {
					const x = K.values();
					x.kmhInt = F.int(R.v.kmh);
					x.bias = kind === 'workout' ? (R.s.bias === 100 ? '' : x.bias) : '';
					K.fill(root, x);
					K.$('.heads', root).dataset.feel = R.v.feel ?? '';
					const { i } = R.v;
					const done = R.sum().parts;
					list.innerHTML = R.ride.parts
						.map((p, k) => {
							const what =
								kind === 'workout'
									? `${R.askText(p)} W`
									: `${p.name && kind === 'outside' ? `${p.name}, ` : ''}${F.one(p.grade).replace('-', '−')}%`;
							return `<li class="${k < i ? 'past' : k === i ? 'now' : ''}"><i style="background:${K.hue(p)}"></i>${what}<span>${R.length(p)}</span><b>${k < i ? `${done[k]?.avg ?? '--'} W` : k === i ? x.part + (x.partUnit ? ` ${x.partUnit}` : '') : ''}</b></li>`;
						})
						.join('');
					if (i !== last) {
						const row = list.children[i];
						list.scrollTop = Math.max(0, row.offsetTop - list.offsetTop - 56);
						last = i;
					}
				},
				frame(dt) {
					zoom += ((whole ? 1 : 0) - zoom) * Math.min(1, dt * 6);
					ground(canvas, { whole, zoom, card: sheet, chart: K.$('.whole', root) });
					K.strip(strip, { mark: '#14202b', top: 4 });
				}
			};
		},
		done: (root) =>
			K.finish(root, {
				art: (el) =>
					R.ride.kind === 'outside'
						? K.map(el, { line: 5 })
						: ground(el, { whole: true, bare: true })
			})
	});
	/** The map outside; indoors the same place shows the workout or the climb, close up. */
	function ground(canvas, o) {
		const W = canvas.clientWidth;
		const H = canvas.clientHeight;
		const wide = W >= 900 || H < 432;
		const cover =
			o.card && !o.bare
				? wide
					? o.card.offsetLeft + o.card.offsetWidth
					: Math.min(o.card.offsetHeight, H * 0.6)
				: 0;
		const under = wide && o.chart && W >= 900 ? 170 : 0;
		if (R.ride.kind === 'outside') {
			if (o.whole)
				return K.map(canvas, {
					names: true,
					line: 5,
					dot: 10,
					font: "600 14px 'Albert Sans'",
					pad: wide ? [80, 60, 40 + under, cover + 60] : [80, 40, cover + 30, 40]
				});
			return K.map(canvas, {
				names: true,
				line: 8,
				zoom: 150,
				font: "600 15px 'Albert Sans'",
				ax: wide ? (cover + (W - cover) / 2) / W : 0.5,
				ay: wide ? (H - under) / 2 / H : (H - cover) / 2 / H + 0.06
			});
		}
		const { c, w, h } = K.fit(canvas);
		if (!w) return;
		const workout = R.ride.kind === 'workout';
		const left = wide ? cover : 0;
		const base = wide ? h - under : h - cover;
		c.fillStyle = '#eff3ea';
		c.fillRect(0, 0, w, h);
		const span = workout ? 1080 : 2600;
		const x0 = o.whole ? 0 : R.e.x - span * 0.36;
		const x1 = o.whole ? R.ride.total : x0 + span * Math.max(1, (w - left) / 700);
		const box = { x: left, y: 84, w: w - left, h: base - 84, from: x0, to: x1, gap: 3, round: 6 };
		c.save();
		c.beginPath();
		c.rect(left ? left - 40 : 0, 0, w, h);
		c.clip();
		const { X, Y } = K.skyline(c, box);
		if (!workout) {
			c.lineWidth = 4;
			c.strokeStyle = '#14202b';
			c.beginPath();
			for (let x = Math.max(0, x0); x <= Math.min(R.ride.total, x1); x += (x1 - x0) / 200)
				c.lineTo(X(x), Y(R.high(x)));
			c.stroke();
		}
		// What is behind you fades; what is ahead keeps its colour.
		if (!o.bare) {
			const at = X(R.e.x);
			c.fillStyle = 'rgb(239 243 234 / 0.62)';
			c.fillRect(left, 0, Math.max(0, at - left), base + 40);
			K.trace(c, { from: x0, to: x1, ink: '#14202b', line: 3 }, X, Y);
			if (R.s.t > 0 || !o.whole) {
				c.fillStyle = '#14202b';
				c.fillRect(at - 1.5, 78, 3, base - 78);
				c.beginPath();
				c.arc(at, Y(workout ? R.e.power / R.ftp / 1.3 : R.high(R.e.x)), 9, 0, 7);
				c.fillStyle = '#1c5ee0';
				c.fill();
				c.lineWidth = 3;
				c.strokeStyle = '#fff';
				c.stroke();
			}
		}
		if (!o.whole && !o.bare) {
			c.textAlign = 'center';
			c.fillStyle = '#14202b';
			R.ride.parts.forEach((p, i) => {
				if (i <= R.v.i) return;
				const a = X(p.from);
				const b = X(p.to);
				if (b - a < 54 || (a + b) / 2 > w - 30) return;
				const top = Math.min(Y(R.high(p.from + 1)), Y(R.high(p.to - 1)));
				c.font = "700 18px 'Albert Sans'";
				c.fillText(workout ? R.askText(p) : `${F.one(p.grade)}%`, (a + b) / 2, top - 26);
				c.font = "500 15px 'Albert Sans'";
				c.fillText(R.length(p), (a + b) / 2, top - 9);
			});
			c.textAlign = 'start';
		}
		c.restore();
	}
})();
