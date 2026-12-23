// SPDX-License-Identifier: Apache-2.0
// 4. Blocks: the activity as a row of blocks. Wide is long, tall is hard. Tap one.
T.proto({
	id: 'blocks',
	name: 'Blocks',
	css: `
.p-blocks { --accent: #14202b; font-variant-numeric: normal; font-family: 'Schibsted Grotesk', system-ui, sans-serif; padding-bottom: 3rem; }
.p-blocks .pad { padding-inline: clamp(1rem, 4vw, 3.5rem); }
.p-blocks > .head { display: flex; justify-content: space-between; align-items: start; padding-top: 1.5rem; }
.p-blocks h1 { font-size: clamp(1.8rem, 3.6vw, 2.75rem); line-height: 1.08; font-weight: 700; letter-spacing: -0.025em; }
.p-blocks .when { color: var(--muted); }
.p-blocks .sum { font-size: 1.15rem; margin-top: 0.75rem; display: flex; flex-wrap: wrap; gap: 0.2rem 1.5rem; }
.p-blocks .sum b { font-weight: 700; }
.p-blocks .wall { display: flex; align-items: end; gap: 3px; height: clamp(210px, 34vh, 320px); margin-top: 1.25rem; border-bottom: 2px solid var(--ink); }
.p-blocks .wall button { position: relative; height: 100%; display: flex; flex-direction: column; justify-content: end; }
.p-blocks .wall .b { display: block; border-radius: 6px 6px 0 0; background: var(--c); opacity: 0.5; }
.p-blocks .wall.none .b, .p-blocks .wall button:hover .b { opacity: 0.85; }
.p-blocks .wall button[aria-pressed=true] .b { opacity: 1; }
.p-blocks .wall .top { position: absolute; left: 0; right: 0; font-weight: 700; font-size: 15px; padding-bottom: 0.25rem; white-space: nowrap; text-align: center; }
.p-blocks .wall .last { position: absolute; left: 0; right: 0; height: 2px; background: var(--ink); opacity: 0.55; }
.p-blocks .wall button[aria-pressed=true]::after { content: ''; position: absolute; bottom: -16px; left: 50%; margin-left: -12px; border: 12px solid transparent; border-bottom-color: var(--soft); border-top: 0; }
.p-blocks .focus { background: var(--soft); margin-top: 14px; padding-block: 1.5rem 1.75rem; }
.p-blocks .focus .bar { display: flex; align-items: center; gap: 0.25rem; margin-left: -0.75rem; }
.p-blocks .focus .bar button { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; }
.p-blocks .focus .bar button:hover { background: #fff; }
.p-blocks .focus h2 { font-size: 1.35rem; font-weight: 700; letter-spacing: -0.01em; }
.p-blocks .focus .grid { display: grid; gap: 1.5rem 3rem; margin-top: 0.5rem; }
.p-blocks .main { font-size: clamp(3.4rem, 8vw, 5.5rem); line-height: 1; font-weight: 700; letter-spacing: -0.045em; }
.p-blocks .main small { font-size: 0.35em; letter-spacing: 0; font-weight: 600; }
.p-blocks .facts { display: grid; grid-template-columns: repeat(3, auto); justify-content: start; gap: 0.75rem 2rem; margin-top: 0.9rem; }
.p-blocks .facts dt { font-size: 15px; color: var(--muted); }
.p-blocks .facts dd { font-size: 1.25rem; font-weight: 600; }
.p-blocks .zoom { background: #fff; border-radius: 12px; padding: 0.75rem 1rem 0.25rem; }
.p-blocks .zoom p { font-size: 15px; color: var(--muted); }
.p-blocks .more { display: grid; gap: 2rem 3rem; padding-top: 2rem; }
.p-blocks .more h2 { font-size: 1.25rem; font-weight: 700; margin-bottom: 0.5rem; }
.p-blocks .mapbox { border-radius: 12px; overflow: hidden; }
.p-blocks .end { padding-top: 2.25rem; }
.p-blocks .end .links { margin-top: 1.75rem; }
@media (min-width: 900px) {
	.p-blocks .focus .grid { grid-template-columns: minmax(300px, 0.8fr) minmax(0, 1.4fr); align-items: center; }
	.p-blocks .more { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
	.p-blocks .wall { gap: 2px; }
	.p-blocks .wall .top { position: absolute; left: 0; right: 0; font-size: 13px; font-weight: 600; }
}`,
	render(app, a) {
		const w = a.whole;
		const items = a.parts;
		const cells = items.map(T.cells);
		const run = a.sport === 'Run';
		const hardest = cells.reduce((best, c, i) => (c.value > cells[best].value ? i : best), 0);
		const first = a.id === 'ride' ? items.indexOf(a.climbs[1]) : a.id === 'workout' ? 5 : hardest;
		const top = Math.max(
			...cells.map((c) => Math.max(c.value, a.has.power ? c.b.avgPower : c.b.avgSpeed))
		);
		const low = run ? 9 : 0;
		const tall = (v) => T.clamp((v - low) / (top - low), 0.04, 1) * 82;
		app.innerHTML = `
			<div class="pad head"><div><h1>${a.title}</h1><p class="when">${a.when}, ${a.time}</p></div>${T.walk()}</div>
			<p class="pad sum">${a.has.gps ? `<span><b>${F.one(w.dist)}</b> km</span>` : ''}<span><b>${F.clock(w.sec)}</b></span>${a.has.gps ? `<span><b>${F.int(w.gain)}</b> m up</span>` : ''}<span><b>${T.show(T.main(), a.has.power ? w.avgPower : w.avgSpeed)[0]}</b> ${T.show(T.main(), 1)[1]}</span><span><b>${F.int(w.avgHr)}</b> bpm</span><span>Load <b>${F.int(a.load)}</b></span></p>
			<div class="pad"><div class="wall" role="group" aria-label="${a.partWord}, wide is long and tall is hard"></div></div>
			<section class="focus"><div class="pad"><div class="bar"><button type="button" data-by="-1" aria-label="Previous block">${T.icon('back')}</button><h2></h2><button type="button" data-by="1" aria-label="Next block">${T.icon('next')}</button></div>
				<div class="grid"><div><div class="main"></div><dl class="facts"></dl></div><div class="zoom"><p></p></div></div></div></section>
			<div class="pad more"><div class="mapbox"></div><section class="zone-box"><h2>Time in zones</h2></section><section class="best"><h2>Best efforts</h2></section><section class="feel-box"></section></div>
			<section class="pad end"><h2>All numbers</h2>${T.numbers()}${T.links()}</section>`;
		const wall = T.$('.wall', app);
		items.forEach((item, i) => {
			const c = cells[i];
			const before = a.has.power ? c.b.avgPower : c.b.avgSpeed;
			const b = T.h(
				`<button type="button" aria-label="${item.name}, ${c.main.join(' ')}, ${c.time}" style="flex:${(item.to - item.from) ** 0.8} 1 0;min-width:24px"><span class="top" style="bottom:${Math.max(tall(c.value), tall(before))}%">${c.main[0]}</span><span class="b" style="height:${tall(c.value)}%;--c:var(--z${c.zone})"></span><span class="last" style="bottom:${tall(before)}%"></span></button>`
			);
			b.onclick = () => T.select(item.from, item.to, item);
			T.on(() => b.setAttribute('aria-pressed', String(T.picked === item)));
			wall.append(b);
		});
		const fit = () =>
			T.$$('button', wall).forEach((b) => {
				const t = T.$('.top', b);
				t.style.visibility = t.scrollWidth > b.clientWidth + 6 ? 'hidden' : '';
			});
		const seen = new ResizeObserver(fit);
		seen.observe(wall);
		T.off(() => seen.disconnect());

		const zoomBox = T.$('.zoom', app);
		const zoom = T.chart(zoomBox, {
			height: 210,
			dim: 0,
			view: [items[first].from, items[first].to],
			lanes: [
				{ k: T.main(), h: 1.5, ghost: true, goal: true, type: 'line', width: 2.25 },
				{ k: 'hr', ghost: true, type: 'line' }
			],
			label: 'The selected block, second by second'
		});
		let index = first;
		const step = (by) => {
			index = (index + by + items.length) % items.length;
			const item = items[index];
			T.select(item.from, item.to, item);
		};
		T.$$('.focus .bar button', app).forEach((b) => (b.onclick = () => step(Number(b.dataset.by))));
		T.key((event) => {
			if (event.target.tagName === 'CANVAS' || event.altKey || event.metaKey) return;
			if (event.key === 'ArrowRight') step(1);
			if (event.key === 'ArrowLeft') step(-1);
		});
		let drawn = -1;
		const h2 = T.$('.focus h2', app);
		T.on(() => {
			const i = items.indexOf(T.picked);
			if (i >= 0) index = i;
			const item = items[index];
			const c = cells[index];
			const live = T.cursor !== null && T.cursor >= item.from && T.cursor < item.to;
			const [v, u] = live ? T.show(T.main(), T.at(T.main(), T.cursor)) : c.main;
			T.$('.main', app).innerHTML = `${v}<small> ${u}</small>`;
			T.$('.zoom p', app).textContent = live
				? `${T.place(T.cursor)}, ${T.show('hr', T.at('hr', T.cursor)).join(' ')}`
				: `Grey: ${a.prevLabel}`;
			if (drawn === index) return;
			drawn = index;
			h2.textContent = item.name;
			T.$('.facts', app).innerHTML = [
				['Time', c.time],
				['Heart rate', `${c.hr} bpm`],
				c.s.target && item.kind === 'work'
					? ['Of target', `${Math.round((c.s.avgPower / c.s.target) * 100)}%`]
					: a.has.gps
						? ['Gradient', `${F.one(c.s.grade)}%`]
						: ['Cadence', `${F.int(c.s.avgCad)} rpm`],
				[
					`vs ${a.prevShort}`,
					`<span class="${c.same ? '' : c.good ? 'good' : 'bad'}">${c.delta}</span>`
				],
				['Then', a.has.gps ? F.clock(c.b.sec) : `${F.int(c.b.avgPower)} W`],
				['HR then', `${F.int(c.b.avgHr)} bpm`]
			]
				.map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`)
				.join('');
			zoom.zoom(item.from, item.to);
		});
		T.select(items[first].from, items[first].to, items[first]);
		const mapbox = T.$('.mapbox', app);
		if (!T.map(mapbox, { height: 300, color: run ? '--z3' : 'grade' })) mapbox.remove();
		T.zones(T.$('.zone-box', app));
		if (!T.efforts(T.$('.best', app))) T.$('.best', app).remove();
		T.feel(T.$('.feel-box', app));
	}
});
