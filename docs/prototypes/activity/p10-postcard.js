// SPDX-License-Identifier: Apache-2.0
// 10. Postcard: a landscape made from the ride itself. Slide along the ridge; the light changes.
T.proto({
	id: 'postcard',
	name: 'Postcard',
	css: `
.p-postcard { --accent: #0d3b4a; --deep: #0d3b4a; font-family: 'Sofia Sans', system-ui, sans-serif; font-size: 17px; }
.p-postcard .front { position: relative; color: #fff; background: var(--deep); overflow: hidden; }
.p-postcard .front .words { position: absolute; inset: 0; pointer-events: none; padding: clamp(1rem, 2.6vw, 2.25rem) clamp(1rem, 4vw, 3.5rem); display: flex; flex-direction: column; }
.p-postcard .front .line { display: flex; justify-content: space-between; align-items: start; font-size: 1.15rem; font-weight: 500; }
.p-postcard .front .walk { pointer-events: auto; --soft: rgb(255 255 255 / 0.2); --accent: #fff; }
.p-postcard h1 { font-family: 'Sofia Sans Extra Condensed', 'Sofia Sans', sans-serif; font-weight: 800; font-size: clamp(4rem, 12.5vw, 11.5rem); line-height: 0.82; letter-spacing: -0.015em; margin-top: 0.1em; max-width: 9ch; }
.p-postcard .one h1 { max-width: none; font-size: clamp(4rem, 10.5vw, 9.5rem); }
.p-postcard .front dl { margin-top: auto; display: grid; grid-template-columns: repeat(4, auto); justify-content: space-between; gap: 0.5rem 1rem; }
.p-postcard .front dl div { display: flex; flex-direction: column-reverse; }
.p-postcard .front dd { font-family: 'Sofia Sans Extra Condensed', 'Sofia Sans', sans-serif; font-weight: 800; font-size: clamp(2.4rem, 5vw, 4.4rem); line-height: 0.95; }
.p-postcard .front dt { font-size: 1.05rem; }
.p-postcard .back { padding: 2.25rem clamp(1rem, 4vw, 3.5rem) 1rem; display: grid; gap: 2rem 3.5rem; }
.p-postcard .note p { font-size: clamp(1.35rem, 2.1vw, 1.75rem); line-height: 1.3; font-weight: 500; }
.p-postcard .note button { display: inline; text-align: left; border-bottom: 2px solid #9cc3ce; }
.p-postcard .note button:hover, .p-postcard .note button[aria-pressed=true] { border-color: var(--deep); background: #dcebef; }
.p-postcard .stamp { background: #dcebef; padding: 1.25rem 1.25rem 1.4rem; border-radius: 4px; --soft: #fff; }
.p-postcard h2 { font-weight: 700; font-size: 1.35rem; margin-bottom: 0.5rem; }
.p-postcard .rest { padding: 1.5rem clamp(1rem, 4vw, 3.5rem) 3.5rem; display: grid; gap: 2.5rem 3.5rem; }
.p-postcard .rest .links { margin-top: 1.75rem; }
@media (min-width: 900px) {
	.p-postcard .back { grid-template-columns: minmax(0, 1.5fr) minmax(320px, 1fr); align-items: start; }
	.p-postcard .rest { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.p-postcard .rest .full { grid-column: 1 / -1; }
}
@media (max-width: 560px) {
	.p-postcard .front dl { grid-template-columns: repeat(2, auto); }
	.p-postcard .front .line { font-size: 1rem; }
}`,
	render(app, a) {
		const w = a.whole;
		const run = a.sport === 'Run';
		const [hh, mm] = a.time.split(':').map(Number);
		const clock = (t) => {
			const m = Math.floor(hh * 60 + mm + t / 60);
			return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
		};
		app.innerHTML = `<div class="front ${!a.has.gps ? 'one' : ''}"><div class="scene"></div><div class="words"><div class="line"><span class="when">${a.day}</span>${T.walk()}</div><h1>${a.title}</h1><dl></dl></div></div>
			<div class="back"><div class="note"><p></p></div><div class="stamp"></div></div>
			<div class="rest"><section class="parts"><h2>${a.partWord}</h2></section><section class="chart"><h2>${a.has.power ? 'Power and heart rate' : 'Pace and heart rate'}</h2></section><section class="zone-box"><h2>Time in zones</h2></section><section class="best"><h2>Best efforts</h2></section><section class="full"><h2>All numbers</h2>${T.numbers()}${T.links()}</section></div>`;

		/* Sky by the hour: top and horizon. */
		const skies = [
			[0, [10, 20, 48], [34, 48, 92]],
			[7.6, [28, 44, 92], [150, 96, 128]],
			[8.7, [44, 88, 146], [226, 158, 126]],
			[10, [30, 98, 164], [122, 178, 206]],
			[13, [18, 92, 168], [104, 170, 208]],
			[15.6, [48, 92, 156], [226, 162, 100]],
			[16.8, [58, 52, 112], [246, 122, 92]],
			[18, [16, 26, 62], [58, 60, 112]],
			[24, [10, 20, 48], [34, 48, 92]]
		];
		const mix = (x, y, f) => x.map((v, i) => Math.round(v + (y[i] - v) * f));
		const sky = (hour) => {
			let i = 1;
			while (i < skies.length - 1 && skies[i][0] < hour) i++;
			const f = T.clamp((hour - skies[i - 1][0]) / (skies[i][0] - skies[i - 1][0]), 0, 1);
			return [mix(skies[i - 1][1], skies[i][1], f), mix(skies[i - 1][2], skies[i][2], f)];
		};
		const rgb = (c) => `rgb(${c.join(' ')})`;
		const key = a.has.gps ? 'ele' : 'power';
		const data = a.s[key];
		const soft = (span) =>
			data.map((_, i) => {
				let sum = 0;
				let n = 0;
				for (let k = Math.max(0, i - span); k <= Math.min(data.length - 1, i + span); k++) {
					sum += data[k];
					n++;
				}
				return sum / n;
			});
		const near = a.has.gps ? data : soft(3);
		const mid = soft(14);
		const far = soft(34);
		const [lo, hi] = T.extent(near);
		const share = (i) => (a.has.gps ? a.s.d[i] / a.km : i / (data.length - 1));
		const stars = Array.from({ length: 90 }, (_, i) => [
			(i * 0.6180339) % 1,
			((i * 0.7548776) % 1) * 0.55,
			(i % 5) / 5
		]);
		let W = 1;
		const scene = T.canvas(
			T.$('.scene', app),
			() => Math.max(520, Math.min(innerHeight - 48, innerWidth < 700 ? 660 : 900)),
			(ctx, width, h) => {
				W = width;
				const t = T.cursor ?? (a.has.gps ? a.n * 0.36 : a.n * 0.5);
				const hour = hh + mm / 60 + t / 3600;
				const [top, low] = sky(hour);
				const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
				g.addColorStop(0, rgb(top));
				g.addColorStop(1, rgb(low));
				ctx.fillStyle = g;
				ctx.fillRect(0, 0, width, h);
				const dark = T.clamp((hour - 16.8) / 1.2, 0, 1);
				if (dark) {
					ctx.fillStyle = '#fff';
					for (const [x, y, s] of stars) {
						ctx.globalAlpha = dark * (0.35 + s * 0.6);
						ctx.beginPath();
						ctx.arc(x * width, y * h, 0.7 + s, 0, 7);
						ctx.fill();
					}
					ctx.globalAlpha = 1;
				}
				/* Sun by day, moon by night, on the arc of the hour. */
				const up = dark ? T.clamp((hour - 17) / 6, 0, 1) : T.clamp((hour - 8.6) / 8, 0, 1);
				const sx = width * (a.has.gps ? 0.56 + up * 0.36 : 0.8 + up * 0.14);
				const sy = h * (0.5 - Math.sin(up * Math.PI) * 0.3 - 0.06);
				ctx.fillStyle = dark ? '#f2f0e4' : '#fff3cf';
				ctx.beginPath();
				ctx.arc(sx, sy, Math.max(22, width * 0.026), 0, 7);
				ctx.fill();
				const base = h * 0.75;
				const rise = width < 700 ? 0.36 : a.has.gps ? 0.33 : 0.26;
				const land = [13, 59, 74];
				const layer = (list, scale, lift, blend, shift) => {
					ctx.beginPath();
					ctx.moveTo(0, h);
					const n = list.length;
					for (let i = 0; i < n; i++) {
						const j = (i + Math.round(shift * n)) % n;
						const v = (list[j] - lo) / (hi - lo);
						ctx.lineTo(share(i) * width, base - lift - v * h * scale);
					}
					ctx.lineTo(width, h);
					ctx.fillStyle = rgb(mix(low, land, blend));
					ctx.fill();
				};
				layer(far, 0.24, h * 0.12, 0.3, 0.42);
				layer(mid, 0.26, h * 0.05, 0.6, 0.7);
				layer(near, rise, -h * 0.02, 1, 0);
				const Y = (i) => base + h * 0.02 - ((near[i] - lo) / (hi - lo)) * h * rise;
				ctx.beginPath();
				near.forEach((_, i) => (i ? ctx.lineTo(share(i) * width, Y(i)) : ctx.moveTo(0, Y(0))));
				ctx.strokeStyle = '#fff';
				ctx.lineWidth = 2.5;
				ctx.lineJoin = 'round';
				ctx.stroke();
				if (width > 700) {
					ctx.font = '600 17px "Sofia Sans", sans-serif';
					ctx.fillStyle = '#fff';
					for (const climb of a.climbs) {
						const i = Math.floor(climb.to / a.step);
						const x = share(i) * width;
						ctx.fillRect(x - 0.75, Y(i) - 30, 1.5, 26);
						ctx.fillText(climb.name, x + 7, Y(i) - 18);
					}
				}
				const i = Math.floor(t / a.step);
				ctx.beginPath();
				ctx.arc(share(i) * width, Y(i), 11, 0, 7);
				ctx.fillStyle = '#fff';
				ctx.fill();
				ctx.beginPath();
				ctx.arc(share(i) * width, Y(i), 6.5, 0, 7);
				ctx.fillStyle = '#e8432e';
				ctx.fill();
			}
		);
		T.on(scene.draw);
		const c = scene.canvas;
		c.tabIndex = 0;
		c.setAttribute('role', 'slider');
		c.setAttribute('aria-label', `${a.title}: slide along the ridge`);
		c.setAttribute('aria-valuemin', '0');
		c.setAttribute('aria-valuemax', String(a.n - 1));
		const at = (event) => {
			const f = T.clamp((event.clientX - c.getBoundingClientRect().left) / W, 0, 1);
			T.setCursor(a.has.gps ? a.timeAt(f * a.km) : f * a.n);
		};
		c.addEventListener('pointermove', at);
		c.addEventListener('pointerdown', at);
		c.addEventListener('pointerleave', () => T.setCursor(null));
		c.addEventListener('blur', () => T.setCursor(null));
		c.addEventListener('keydown', (event) => {
			const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
			if (by) T.setCursor((T.cursor ?? 0) + by * a.step * 4);
		});
		const whole = a.has.gps
			? [
					['Distance', `${F.one(w.dist)} km`],
					['Time', F.clock(w.sec)],
					['Climbing', `${F.int(w.gain)} m`],
					run ? ['Pace', `${F.pace(w.pace)} /km`] : ['Power', `${F.int(w.avgPower)} W`]
				]
			: [
					['Time', F.clock(w.sec)],
					['Power', `${F.int(w.avgPower)} W`],
					['Heart rate', `${F.int(w.avgHr)} bpm`],
					['Load', F.int(a.load)]
				];
		T.on(() => {
			const t = T.cursor;
			const show = (k) => T.show(k, T.at(k, t)).join(' ');
			const rows =
				t === null
					? whole
					: a.has.gps
						? [
								['Distance', T.place(t)],
								['Clock', clock(t)],
								['Elevation', show('ele')],
								[T.label(T.main()), show(T.main())]
							]
						: [
								['Time', F.clock(t)],
								['Power', show('power')],
								['Heart rate', show('hr')],
								['Cadence', show('cad')]
							];
			T.$('.front dl', app).innerHTML = rows
				.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
				.join('');
			c.setAttribute('aria-valuenow', String(t ?? 0));
			c.setAttribute('aria-valuetext', rows.map((r) => r.join(' ')).join(', '));
		});
		const note = T.$('.note p', app);
		a.findings.slice(0, 3).forEach((item) => {
			const b = T.h(`<button type="button" aria-pressed="false">${item.head}</button>`);
			b.onclick = () => {
				T.toggle(item);
				T.$('.chart', app).scrollIntoView({
					block: 'center',
					behavior: T.reduced() ? 'auto' : 'smooth'
				});
			};
			T.on(() => b.setAttribute('aria-pressed', String(T.picked === item)));
			note.append(b, document.createTextNode('. '));
		});
		T.feel(T.$('.stamp', app));
		T.rows(T.$('.parts', app));
		const chart = T.$('.chart', app);
		T.readout(chart, [T.main(), 'hr']);
		T.chart(chart, {
			height: 240,
			lanes: [
				{ k: T.main(), goal: true },
				{ k: 'hr', type: 'line', h: 0.7 }
			],
			pick: T.items
		});
		T.zones(T.$('.zone-box', app));
		if (!T.efforts(T.$('.best', app))) T.$('.best', app).remove();
	}
});
