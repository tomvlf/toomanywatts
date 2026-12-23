// SPDX-License-Identifier: Apache-2.0
// 9. Player: press play. The activity as a track, its climbs and intervals as chapters.
T.proto({
	id: 'player',
	name: 'Player',
	css: `
.p-player { color-scheme: dark; --bg: #2a1a35; --surface: #2a1a35; --soft: #3a2847; --ink: #fff7fb; --muted: #cbb8d3; --line: #4a3658; --accent: #ffb3d1; --on-accent: #2a1a35; --ele-soft: #3a2847; --ghost: #8f7a9c; --good: #7fe0bd; --bad: #ffad94; --casing: #20132a; --land0: #33213f; --land1: #3a2747; --land2: #422e50; --land3: #4b365a; --land4: #553f65; --contour: rgb(255 255 255 / 0.1); --g1: #5fd08a; --g2: #ffd166; --g3: #ff9650; --g4: #ff5d7d; --z1: #a99bb8; --z2: #6cb4f5; --z3: #63cf8e; --z4: #f5cb4e; --z5: #ff9a52; --z6: #ff6a5c; --z7: #d18af0; font-family: 'Red Hat Display', system-ui, sans-serif; }
.p-player .deck { display: grid; gap: 1.25rem; padding: 1rem clamp(1rem, 4vw, 3.5rem) 2rem; max-width: 1500px; margin: auto; }
.p-player .art { border-radius: 24px; overflow: hidden; background: var(--soft); }
.p-player .who { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
.p-player h1 { font-size: clamp(1.6rem, 3vw, 2.4rem); line-height: 1.1; font-weight: 800; letter-spacing: -0.02em; }
.p-player .who p { color: var(--muted); }
.p-player .live { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
.p-player .live dt { color: var(--muted); font-size: 15px; }
.p-player .live dd { font-size: clamp(1.9rem, 4vw, 3rem); line-height: 1.1; font-weight: 800; letter-spacing: -0.03em; }
.p-player .live small { font-size: 0.42em; font-weight: 600; letter-spacing: 0; }
.p-player .wave { touch-action: none; }
.p-player .times { display: flex; justify-content: space-between; color: var(--muted); font-size: 15px; font-weight: 500; }
.p-player .keys { display: flex; align-items: center; justify-content: center; gap: 1rem; position: relative; }
.p-player .keys button { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; }
.p-player .keys button:hover { background: var(--soft); }
.p-player .keys .go { width: 76px; height: 76px; background: var(--ink); color: var(--bg); }
.p-player .keys .go:hover { background: var(--accent); }
.p-player .keys .rate { position: absolute; right: 0; width: auto; padding: 0 1rem; height: 44px; border-radius: 99px; background: var(--soft); font-weight: 700; font-size: 15px; }
.p-player .list button { position: relative; display: grid; grid-template-columns: 28px minmax(0, 1fr) auto auto; align-items: center; gap: 0.75rem; width: 100%; min-height: 60px; padding: 0.4rem 0.9rem; text-align: left; border-radius: 14px; overflow: hidden; }
.p-player .list button:hover { background: var(--soft); }
.p-player .list button.on { background: var(--soft); }
.p-player .list button .fill { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--accent); }
.p-player .list b { font-weight: 700; display: block; line-height: 1.25; }
.p-player .list small { color: var(--muted); font-size: 15px; }
.p-player .list .sw { width: 14px; height: 28px; border-radius: 4px; justify-self: center; }
.p-player .list .t { color: var(--muted); min-width: 3.4rem; text-align: right; }
.p-player .list .p { font-weight: 700; min-width: 4.6rem; text-align: right; }
.p-player h2 { font-size: 1.2rem; font-weight: 800; margin-bottom: 0.5rem; }
.p-player .liner { padding: 2rem clamp(1rem, 4vw, 3.5rem) 3rem; max-width: 1500px; margin: auto; display: grid; gap: 2.25rem 3.5rem; }
.p-player .liner .links { margin-top: 1.5rem; }
.p-player .zones i, .p-player .efforts i { border-radius: 4px; }
@media (min-width: 960px) {
	.p-player .deck { grid-template-columns: minmax(0, 1.25fr) minmax(340px, 0.75fr); gap: 1rem 3rem; padding-top: 1.75rem; }
	.p-player .left { display: grid; gap: 1rem; align-content: start; }
	.p-player .liner { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.p-player .liner .full { grid-column: 1 / -1; }
}
@media (max-width: 959px) { .p-player .left { display: grid; gap: 1rem; } }`,
	render(app, a) {
		const run = a.sport === 'Run';
		app.innerHTML = `<div class="deck"><div class="left"><div class="art"></div>
			<div class="who"><div><h1>${a.title}</h1><p>${a.when}, ${a.time}</p></div>${T.walk()}</div>
			<div><div class="wave"></div><div class="times"><span class="t0"></span><span class="t1"></span></div></div>
			<div class="keys"><button type="button" data-k="prev" aria-label="Previous chapter">${T.icon('rew', 26)}</button><button type="button" class="go" data-k="play" aria-label="Play">${T.icon('play', 34)}</button><button type="button" data-k="next" aria-label="Next chapter">${T.icon('skip', 26)}</button><button type="button" class="rate" data-k="rate" aria-label="Playback speed">60×</button></div>
			</div><div class="right"><dl class="live" aria-live="off"></dl><h2 style="margin-top:1.25rem">Chapters</h2><div class="list"></div></div></div>
			<div class="liner"><section class="zone-box"><h2>Time in zones</h2></section><section class="best"><h2>Best efforts</h2></section><section class="feel-box"></section><section class="full"><h2>All numbers</h2>${T.numbers()}${T.links()}</section></div>`;
		const art = T.$('.art', app);
		let pos =
			a.id === 'ride'
				? a.climbs[1].from + 480
				: a.id === 'workout'
					? a.parts[3].from + 260
					: a.parts[7].from + 40;
		const wide = () => innerWidth >= 960;
		const map = T.map(art, {
			height: () => (wide() ? Math.max(240, innerHeight - 480) : 250),
			width: 5,
			input: false,
			names: true
		});
		if (!map) art.remove();
		const key = a.has.power ? 'power' : 'speed';
		const source = a.has.power ? 'power' : 'hr';
		let W = 1;
		const by = a.has.gps
			? (t) => a.raw.d[T.clamp(Math.round(t), 0, a.n - 1)] / a.km
			: (t) => t / a.n;
		const unby = (f) => (a.has.gps ? a.timeAt(f * a.km) : f * a.n);
		const waveBox = T.$('.wave', app);
		const wave = T.canvas(
			waveBox,
			() => (map ? 128 : 300),
			(ctx, w, h) => {
				W = w;
				const bar = 4;
				const gap = 2;
				const count = Math.floor(w / (bar + gap));
				const [, hi] = T.extent(a.s[key]);
				const lo = run ? 7 : 0;
				for (let i = 0; i < count; i++) {
					const t0 = unby(i / count);
					const t1 = Math.max(t0 + a.step, unby((i + 1) / count));
					let sum = 0;
					let n = 0;
					let z = 0;
					for (let t = t0; t < t1; t += a.step) {
						sum += T.at(key, t);
						z += T.at(source, t);
						n++;
					}
					const f = T.clamp((sum / n - lo) / (hi - lo), 0.03, 1);
					const tall = f ** 1.25 * (h - 12);
					ctx.globalAlpha = (i + 0.5) / count <= by(T.cursor ?? 0) ? 1 : 0.38;
					ctx.fillStyle = T.css(app, `--z${a.zoneOf(z / n) + 1}`);
					ctx.beginPath();
					ctx.roundRect(i * (bar + gap), (h - tall) / 2, bar, tall, 2);
					ctx.fill();
				}
				ctx.globalAlpha = 1;
				ctx.fillStyle = T.css(app, '--ink');
				ctx.fillRect(by(T.cursor ?? 0) * w - 1, 0, 2, h);
			}
		);
		T.on(wave.draw);
		const c = wave.canvas;
		c.style.touchAction = 'pan-y';
		c.tabIndex = 0;
		c.setAttribute('role', 'slider');
		c.setAttribute('aria-label', 'Position');
		c.setAttribute('aria-valuemin', '0');
		c.setAttribute('aria-valuemax', String(a.n - 1));
		const seek = (t) => {
			pos = T.clamp(t, 0, a.n - 1);
			T.setCursor(pos);
		};
		const from = (event) =>
			seek(unby(T.clamp((event.clientX - c.getBoundingClientRect().left) / W, 0, 1)));
		c.addEventListener('pointerdown', (event) => {
			c.setPointerCapture(event.pointerId);
			from(event);
		});
		c.addEventListener('pointermove', (event) => event.buttons && from(event));

		let playing = false;
		let rate = 60;
		let last = 0;
		let alive = true;
		T.off(() => (alive = false));
		const go = T.$('.go', app);
		const set = (on) => {
			playing = on;
			go.innerHTML = T.icon(on ? 'pause' : 'play', 34);
			go.setAttribute('aria-label', on ? 'Pause' : 'Play');
			if (on) {
				if (pos >= a.n - 2) pos = 0;
				last = performance.now();
				requestAnimationFrame(tick);
			}
		};
		const tick = (now) => {
			if (!playing || !alive) return;
			seek(pos + ((now - last) / 1000) * rate);
			last = now;
			if (pos >= a.n - 1) set(false);
			else requestAnimationFrame(tick);
		};
		const chapter = () => a.parts.findIndex((p) => pos >= p.from && pos < p.to);
		const act = {
			play: () => set(!playing),
			prev: () => {
				const i = chapter();
				const p = a.parts[i];
				seek(pos - p.from > 20 ? p.from : a.parts[Math.max(0, i - 1)].from);
			},
			next: () => seek(a.parts[Math.min(a.parts.length - 1, chapter() + 1)].from),
			rate: () => {
				rate = { 30: 60, 60: 120, 120: 30 }[rate];
				T.$('.rate', app).textContent = `${rate}×`;
			}
		};
		T.$$('.keys button', app).forEach((b) => (b.onclick = act[b.dataset.k]));
		T.key((event) => {
			if (event.key === ' ' && event.target.tagName !== 'BUTTON') {
				event.preventDefault();
				act.play();
			}
			if (event.target !== c) return;
			if (event.key === 'ArrowRight') seek(pos + 15);
			if (event.key === 'ArrowLeft') seek(pos - 15);
		});
		const list = T.$('.list', app);
		const rows = a.parts.map((p) => {
			const cell = T.cells(p);
			const b = T.h(
				`<button type="button"><span class="sw" style="background:var(--z${cell.zone})"></span><span><b>${p.name}</b><small>${cell.sub || `${cell.hr} bpm`}</small></span><span class="p">${cell.main.join(' ')}</span><span class="t">${cell.time}</span><span class="fill" style="width:0"></span></button>`
			);
			b.onclick = () => {
				seek(p.from);
				if (!playing) set(true);
			};
			list.append(b);
			return b;
		});
		const live = T.$('.live', app);
		const keys = [T.main(), 'hr', a.has.gps ? (run ? 'cad' : 'speed') : 'cad'];
		live.innerHTML = keys
			.map((k) => `<div><dt>${T.label(k)}</dt><dd data-k="${k}"></dd></div>`)
			.join('');
		T.on(() => {
			const t = T.cursor ?? 0;
			for (const k of keys) {
				const [v, u] = T.show(k, T.at(k, t));
				T.$(`[data-k=${k}]`, live).innerHTML = `${v}<small> ${u}</small>`;
			}
			T.$('.t0', app).textContent = `${F.clock(t)}${a.has.gps ? `, km ${F.one(a.raw.d[t])}` : ''}`;
			T.$('.t1', app).textContent = F.clock(a.n);
			c.setAttribute('aria-valuenow', String(t));
			c.setAttribute('aria-valuetext', F.clock(t));
			a.parts.forEach((p, i) => {
				const on = t >= p.from && t < p.to;
				rows[i].classList.toggle('on', on);
				T.$('.fill', rows[i]).style.width = on ? `${((t - p.from) / (p.to - p.from)) * 100}%` : '0';
			});
		});
		T.zones(T.$('.zone-box', app));
		if (!T.efforts(T.$('.best', app))) T.$('.best', app).remove();
		T.feel(T.$('.feel-box', app));
		seek(pos);
	}
});
