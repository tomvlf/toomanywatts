// SPDX-License-Identifier: Apache-2.0
// 8. Workbench: outline, stage, inspector. For the big screen and the long look.
T.proto({
	id: 'workbench',
	name: 'Workbench',
	css: `
.p-workbench { color-scheme: dark; --bg: #24282e; --surface: #24282e; --soft: #30353d; --ink: #f1f3f5; --muted: #a9b2bc; --line: #3a4049; --accent: #8fb4ff; --on-accent: #14202b; --power: #6f9bf7; --hr: #ee5f66; --speed: #27b39b; --cad: #c79235; --ele: #98a3ae; --ele-soft: #30353d; --ghost: #6b7580; --good: #4ccfa8; --bad: #ff9478; --casing: #1a1d21; --land0: #272c31; --land1: #2c3237; --land2: #32393e; --land3: #394146; --land4: #414a4f; --contour: rgb(255 255 255 / 0.09); --g1: #4bb765; --g2: #e0b13a; --g3: #f0803c; --g4: #f0506a; font-family: 'Inter Tight', system-ui, sans-serif; font-size: 15px; }
.p-workbench .side { background: #1c2024; }
.p-workbench .who { padding: 1rem 1rem 0.75rem; display: flex; justify-content: space-between; align-items: start; }
.p-workbench h1 { font-size: 1.2rem; line-height: 1.2; font-weight: 600; }
.p-workbench .who p { color: var(--muted); font-size: 14px; }
.p-workbench .tree h2 { font-size: 14px; font-weight: 500; color: var(--muted); padding: 0.9rem 1rem 0.25rem; }
.p-workbench .tree button { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.1rem 0.5rem; width: 100%; min-height: 44px; padding: 0.35rem 1rem; text-align: left; }
.p-workbench .tree button:hover { background: #272c32; }
.p-workbench .tree button[aria-pressed=true] { background: #37507f; }
.p-workbench .tree button b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.p-workbench .tree button i { grid-column: 1 / -1; height: 3px; background: var(--line); border-radius: 2px; }
.p-workbench .tree button i u { display: block; height: 100%; background: var(--c); border-radius: 2px; }
.p-workbench .mid { padding: 0.5rem 1.1rem 0.5rem; display: flex; flex-direction: column; }
.p-workbench .mapbox { border-radius: 8px; overflow: hidden; margin-bottom: 0.5rem; }
.p-workbench .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.p-workbench .chips button { display: flex; align-items: center; gap: 0.45rem; min-height: 40px; padding: 0 0.8rem; border-radius: 8px; background: var(--soft); }
.p-workbench .chips button i { width: 10px; height: 10px; border-radius: 3px; background: var(--c); }
.p-workbench .chips button[aria-pressed=false] { background: none; box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); }
.p-workbench .chips button[aria-pressed=false] i { background: var(--line); }
.p-workbench .now { min-height: 40px; display: flex; align-items: center; gap: 0.75rem; font-weight: 600; font-size: 1.05rem; }
.p-workbench .now button { min-height: 32px; padding: 0 0.7rem; border-radius: 6px; background: var(--soft); font-weight: 500; font-size: 14px; }
.p-workbench .insp { padding: 1rem; }
.p-workbench .insp h2 { font-size: 1.05rem; font-weight: 600; margin-bottom: 0.5rem; }
.p-workbench .insp .vals div { display: grid; grid-template-columns: minmax(0, 1fr) auto 4.2rem; align-items: baseline; gap: 0.75rem; padding: 0.42rem 0; border-top: 1px solid var(--line); }
.p-workbench .vals.all div { grid-template-columns: minmax(0, 1fr) auto; }
.p-workbench .vals.all dd:nth-of-type(2) { display: none; }
.p-workbench .insp .vals dt { color: var(--muted); }
.p-workbench .insp .vals dd:nth-of-type(1) { font-weight: 600; font-size: 1.1rem; }
.p-workbench .insp .vals dd:nth-of-type(2) { text-align: right; color: var(--muted); }
.p-workbench .insp .vals .h { border: 0; font-size: 14px; padding: 0; color: var(--muted); }
.p-workbench .insp .vals .h dd { font-size: 14px !important; font-weight: 400 !important; }
.p-workbench .insp section + section { margin-top: 1.5rem; }
.p-workbench .insp .strip { display: flex; gap: 2px; height: 26px; border-radius: 6px; overflow: hidden; }
.p-workbench .insp .strip + p { color: var(--muted); margin-top: 0.4rem; }
.p-workbench .insp .links { margin-top: 1.5rem; }
.p-workbench .insp .links button { border-radius: 8px; }
.p-workbench .feel-row button { font-size: 14px; height: 40px; }
@media (min-width: 1000px) {
	.p-workbench .bench { display: grid; grid-template-columns: 250px minmax(0, 1fr) 310px; height: calc(100dvh - 48px); }
	.p-workbench .side { overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
	.p-workbench .mid { height: 100%; }
}
@media (max-width: 999px) {
	.p-workbench .bench { display: flex; flex-direction: column; }
	.p-workbench .head-m { order: 0; } .p-workbench .mid { order: 1; } .p-workbench .insp { order: 2; } .p-workbench .outline { order: 3; padding-bottom: 1.5rem; }
	.p-workbench .outline .who { display: none; }
	.p-workbench .chips { flex-wrap: nowrap; overflow-x: auto; margin-inline: -1.1rem; padding-inline: 1.1rem; scrollbar-width: none; }
	.p-workbench .chips button { flex: none; min-height: 44px; }
}
@media (min-width: 1000px) { .p-workbench .head-m { display: none; } }`,
	render(app, a) {
		const run = a.sport === 'Run';
		const who = `<div class="who"><div><h1>${a.title}</h1><p>${a.when}, ${a.time}</p></div>${T.walk()}</div>`;
		app.innerHTML = `<div class="bench"><div class="side head-m">${who}</div><div class="side outline">${who}<div class="tree"></div></div>
			<div class="mid"><div class="now"><span></span><button type="button" hidden>Whole ${a.sport.toLowerCase()}</button></div><div class="mapbox"></div><div class="plot"></div><div class="chips" role="group" aria-label="Lines on the chart"></div></div>
			<div class="side insp"><section><h2></h2><dl class="vals"></dl></section><section class="zo"><h2>Zones</h2><div class="strip"></div><p></p></section><section class="fe"></section>${T.links()}</div></div>`;
		/* outline */
		const tree = T.$('.tree', app);
		const items = [];
		const group = (title, list, value, color) => {
			if (!list.length) return;
			tree.append(T.h(`<h2>${title}</h2>`));
			const top = Math.max(...list.map((x) => value(x)[1]));
			const low = run ? top * 0.7 : 0;
			for (const item of list) {
				const [text, size] = value(item);
				const b = T.h(
					`<button type="button" aria-pressed="false"><b>${item.name}</b><span>${text}</span><i><u style="width:${((size - low) / (top - low)) * 100}%;--c:${color(item)}"></u></i></button>`
				);
				b.onclick = () => T.toggle(item);
				T.on(() => b.setAttribute('aria-pressed', String(T.picked === item)));
				tree.append(b);
				items.push(item);
			}
		};
		const main = (item) => {
			const c = T.cells(item);
			return [c.main.join(' '), c.value];
		};
		const zone = (item) => `var(--z${T.cells(item).zone})`;
		group(a.partWord, T.items(), main, zone);
		if (a.climbs.length)
			group(
				'Between the climbs',
				a.parts.filter((x) => x.kind !== 'climb'),
				main,
				zone
			);
		group(
			'Best efforts',
			a.curve.map((e) => ({ name: F.span(e.sec), from: e.from, to: e.to, watts: e.watts })),
			(e) => [`${F.int(e.watts)} W`, e.watts],
			() => 'var(--power)'
		);
		T.key((event) => {
			if (event.target.tagName === 'CANVAS' || !['ArrowDown', 'ArrowUp'].includes(event.key))
				return;
			event.preventDefault();
			const i = items.indexOf(T.picked);
			const next = items[(i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
			T.select(next.from, next.to, next);
		});
		/* stage */
		const mapBox = T.$('.mapbox', app);
		const wide = () => innerWidth >= 1000;
		const map = T.map(mapBox, {
			height: () => (wide() ? Math.round((innerHeight - 48) * 0.36) : 220),
			width: 4
		});
		if (!map) mapBox.remove();
		const keys = ['power', 'speed', 'hr', 'cad', 'ele'].filter(T.has);
		const on = new Set(keys.filter((k) => k !== 'speed' || run));
		if (a.has.gps && !run) on.delete('cad');
		const plot = T.$('.plot', app);
		const chart = T.chart(plot, {
			height: () =>
				wide()
					? innerHeight - 48 - (map ? Math.round((innerHeight - 48) * 0.36) + 8 : 0) - 110
					: 330,
			lanes: () =>
				keys
					.filter((k) => on.has(k))
					.map((k) => ({
						k,
						h: k === T.main() ? 1.7 : 1,
						alpha: 0.18,
						width: 1.5,
						type: k === 'hr' || k === 'cad' ? 'line' : 'area',
						goal: k === 'power'
					})),
			pick: T.items,
			draw(ctx, g) {
				ctx.font = '500 13px "Inter Tight", sans-serif';
				ctx.fillStyle = T.css(app, '--muted');
				for (const lane of g.lanes) ctx.fillText(T.label(lane.k), 0, lane.box.y + 11);
			}
		});
		const chips = T.$('.chips', app);
		for (const k of keys) {
			const b = T.h(
				`<button type="button" aria-pressed="${on.has(k)}" style="--c:var(--${k})"><i></i>${T.label(k)}</button>`
			);
			b.onclick = () => {
				if (on.has(k) && on.size > 1) on.delete(k);
				else on.add(k);
				b.setAttribute('aria-pressed', String(on.has(k)));
				chart.redraw();
			};
			chips.append(b);
		}
		/* inspector */
		const clear = T.$('.now button', app);
		clear.onclick = () => T.select(null);
		const w = a.whole;
		const vals = (s) => [
			['Time', F.clock(s.sec)],
			...(a.has.gps
				? [
						['Distance', `${F.one(s.dist)} km`],
						['Climbing', `${F.int(s.gain)} m`],
						['Gradient', `${F.one(s.grade)}%`]
					]
				: []),
			...(a.has.power
				? [
						['Power', `${F.int(s.avgPower)} W`],
						['Normalized', `${F.int(s.np)} W`],
						['Highest', `${F.int(s.maxPower)} W`]
					]
				: [['Pace', `${F.pace(s.pace)} /km`]]),
			...(a.has.target && s.target ? [['Target', `${F.int(s.target)} W`]] : []),
			['Heart rate', `${F.int(s.avgHr)} bpm`],
			['Highest HR', `${F.int(s.maxHr)} bpm`],
			['Cadence', `${F.int(s.avgCad)} ${run ? 'spm' : 'rpm'}`],
			...(s === w || !T.range
				? [
						['Load', F.int(a.load)],
						['Drift', `${F.one(a.drift)}%`]
					]
				: [])
		];
		T.on(() => {
			const s = T.scope();
			clear.hidden = !T.range;
			T.$('.now span', app).textContent =
				s.kind === 'moment'
					? `${s.name}   ${T.show(T.main(), s.value[T.main()]).join(' ')}   ${T.show('hr', s.value.hr).join(' ')}`
					: s.name;
			const part = T.range ? a.stats(T.range.from, T.range.to) : w;
			T.$('.insp h2', app).textContent = T.range
				? (T.picked?.name ?? 'Selection')
				: `Whole ${a.sport.toLowerCase()}`;
			const whole = vals(w);
			T.$('.vals', app).classList.toggle('all', !T.range);
			T.$('.vals', app).innerHTML =
				(T.range ? `<div class="h"><dt></dt><dd></dd><dd>Whole</dd></div>` : '') +
				vals(part)
					.map(
						([k, v], i) =>
							`<div><dt>${k}</dt><dd>${v}</dd><dd>${T.range ? (whole[i]?.[1] ?? '').replace(/ (W|bpm|rpm|spm|km|m|\/km)$/, '') : ''}</dd></div>`
					)
					.join('');
			const source = a.has.power ? a.raw.power : a.raw.hr;
			const count = a.zones.map(() => 0);
			for (let i = T.range?.from ?? 0; i < (T.range?.to ?? a.n); i++) count[a.zoneOf(source[i])]++;
			const top = count.indexOf(Math.max(...count));
			T.$('.strip', app).innerHTML = count
				.map((c, i) => (c ? `<i style="flex:${c};background:var(--z${i + 1})"></i>` : ''))
				.join('');
			T.$('.zo p', app).textContent =
				`Mostly ${a.zones[top].name.toLowerCase()}, ${F.clock(count[top])}`;
		});
		T.feel(T.$('.fe', app));
	}
});
