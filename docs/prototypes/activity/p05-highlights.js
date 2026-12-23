// SPDX-License-Identifier: Apache-2.0
// 5. Highlights: the page says what stood out; the stage shows where.
T.proto({
	id: 'highlights',
	name: 'Highlights',
	css: `
.p-highlights { --stage: #1c39bb; --accent: #1c39bb; font-family: 'Instrument Sans', system-ui, sans-serif; }
.p-highlights .stage { background: var(--stage); color: #fff; --ink: #fff; --muted: #d3dbff; --line: rgb(255 255 255 / 0.25); --surface: #1c39bb; --power: #fff; --hr: #ffc2cf; --speed: #fff; --ghost: #8fa3f5; --ele-soft: #3350cd; --casing: #1c39bb; --accent: #ffd84d; display: flex; flex-direction: column; justify-content: space-between; gap: 0.5rem; padding: 1.25rem clamp(1rem, 2.4vw, 2rem) 0.75rem; }
.p-highlights .stage .now { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.25rem 1.5rem; align-items: baseline; font-size: 1.05rem; min-height: 2rem; }
.p-highlights .stage .now b { font-weight: 600; }
.p-highlights .stage .now > span { display: flex; flex-wrap: wrap; gap: 0 1.1rem; }
.p-highlights .feel-box { margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1px solid var(--line); }
.p-highlights .side { padding: 1.5rem clamp(1rem, 2.6vw, 2.25rem) 1rem; }
.p-highlights .top { display: flex; justify-content: space-between; align-items: start; }
.p-highlights h1 { font-size: 1.2rem; line-height: 1.25; font-weight: 600; }
.p-highlights .when { color: var(--muted); font-size: 15px; }
.p-highlights .list { margin-top: 1rem; }
.p-highlights .list button { display: block; width: 100%; text-align: left; padding: 0.85rem 0 0.95rem; border-top: 1px solid var(--line); }
.p-highlights .list b { display: block; font-size: clamp(1.25rem, 1.75vw, 1.6rem); line-height: 1.2; font-weight: 600; letter-spacing: -0.02em; color: #63707c; text-wrap: balance; }
.p-highlights .list span { display: block; color: var(--muted); margin-top: 0.25rem; max-width: 46ch; }
.p-highlights .list button:hover b { color: var(--ink); }
.p-highlights .list button[aria-pressed=true] b { color: var(--accent); }
.p-highlights .list button[aria-pressed=true] span { color: var(--ink); }
.p-highlights .rest { padding: 2.5rem clamp(1rem, 3.4vw, 3rem) 3.5rem; display: grid; gap: 2.5rem 3.5rem; }
.p-highlights .rest h2 { font-size: 1.3rem; font-weight: 600; margin-bottom: 0.5rem; letter-spacing: -0.015em; }
.p-highlights .rest .full .links { margin-top: 1.75rem; }
@media (min-width: 900px) {
	.p-highlights .duo { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(360px, 1fr); min-height: calc(100dvh - 48px); }
	.p-highlights .stage { position: sticky; top: 48px; height: calc(100dvh - 48px); }
	.p-highlights .rest { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.p-highlights .rest .full { grid-column: 1 / -1; }
}
@media (max-width: 899px) {
	.p-highlights .stage { position: sticky; top: 48px; z-index: 5; padding-bottom: 0.25rem; }
	.p-highlights .side { padding-bottom: 0; }
	.p-highlights .list { display: flex; gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory; margin-inline: -1rem; padding: 0 1rem 0.5rem; scroll-padding: 1rem; scrollbar-width: none; }
	.p-highlights .list button { flex: none; width: 82%; scroll-snap-align: start; border: 0; background: var(--soft); border-radius: 14px; padding: 1rem 1.1rem; align-self: stretch; }
	.p-highlights .list button[aria-pressed=true] { background: var(--accent); }
	.p-highlights .list button[aria-pressed=true] b, .p-highlights .list button[aria-pressed=true] span { color: #fff; }
}`,
	render(app, a) {
		const w = a.whole;
		const overview = {
			head: a.has.gps
				? `${F.one(w.dist)} km in ${F.clock(w.sec)}`
				: `${F.clock(w.sec)} at ${F.int(w.avgPower)} W`,
			sub: a.has.gps
				? `${F.int(w.gain)} m of climbing, ${a.has.power ? `${F.int(w.avgPower)} W` : `${F.pace(w.pace)} per km`}, load ${F.int(a.load)}.`
				: `Heart rate ${F.int(w.avgHr)} bpm, load ${F.int(a.load)}.`,
			from: 0,
			to: a.n,
			lane: T.main()
		};
		const list = [overview, ...a.findings];
		app.innerHTML = `
			<div class="duo">
				<div class="stage"><div class="map"></div><div class="plot"><p class="now"></p></div></div>
				<div class="side"><div class="top"><div><h1>${a.title}</h1><p class="when">${a.when}, ${a.time}</p></div>${T.walk()}</div><div class="list"></div><section class="feel-box"></section></div>
			</div>
			<div class="rest">
				<section class="parts"><h2>${a.partWord}</h2></section>
				<section class="zone-box"><h2>Time in zones</h2></section>
				<section class="best"><h2>Best efforts, beside your last six weeks</h2></section>
				<section class="full"><h2>All numbers</h2>${T.numbers()}${T.links()}</section>
			</div>`;
		const wide = () => innerWidth >= 900;
		const mapBox = T.$('.map', app);
		const map = T.map(mapBox, {
			height: () => (wide() ? innerHeight - 48 - 330 : 150),
			terrain: false,
			color: '--power',
			width: 4,
			pad: { t: 10, b: 10, l: 10, r: 10 }
		});
		if (!map) mapBox.remove();
		let now = overview;
		const plot = T.$('.plot', app);
		const lane = { k: T.main(), type: 'line', ghost: false, width: 2 };
		const chart = T.chart(plot, {
			height: () => (wide() ? (map ? 240 : innerHeight - 170) : 170),
			dim: 0,
			lanes: () => [
				lane,
				...(lane.k === 'hr' || !wide()
					? []
					: [{ k: 'hr', type: 'line', h: 0.6, ghost: lane.ghost }])
			]
		});
		const box = T.$('.list', app);
		const go = (item, button) => {
			now = item;
			lane.k = item.lane;
			lane.ghost = !!item.ghost;
			const room = (item.to - item.from) * 0.12;
			T.select(item.from, item.to, item);
			chart.zoom(Math.max(0, item.from - room), Math.min(a.n, item.to + room));
			T.$$('button', box).forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
			if (!wide())
				box.scrollTo({ left: button.offsetLeft - 16, behavior: T.reduced() ? 'auto' : 'smooth' });
		};
		list.forEach((item, i) => {
			const b = T.h(
				`<button type="button" aria-pressed="${i === 0}"><b>${item.head}</b><span>${item.sub}</span></button>`
			);
			b.onclick = () => go(item, b);
			box.append(b);
		});
		T.on(() => {
			const s = T.scope();
			const keys = [T.main(), 'hr'];
			T.$('.now', app).innerHTML =
				`<b>${T.cursor === null && now !== overview && T.picked === now ? `${T.place(now.from)} to ${T.place(now.to - 1)}` : s.name}</b><span>${keys
					.map((k) => `<span>${T.label(k)} <b>${T.show(k, s.value[k]).join(' ')}</b></span>`)
					.join('')}${now.ghost ? `<span>Pale line: ${a.prevLabel}</span>` : ''}</span>`;
		});
		T.rows(T.$('.parts', app));
		T.zones(T.$('.zone-box', app));
		if (!T.efforts(T.$('.best', app))) T.$('.best', app).remove();
		T.feel(T.$('.feel-box', app));
	}
});
