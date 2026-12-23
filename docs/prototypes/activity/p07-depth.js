// SPDX-License-Identifier: Apache-2.0
// 7. Depth: one control decides how much you see. Glance, read or study.
T.proto({
	id: 'depth',
	name: 'Depth',
	css: `
.p-depth { --red: #f03e1d; --accent: #c92f10; --power: #f03e1d; --speed: #f03e1d; --hr: #14202b; --cad: #6f7b87; font-family: 'Geist', system-ui, sans-serif; }
.p-depth .bar { display: flex; align-items: center; gap: 1rem; padding: 0.9rem clamp(1rem, 4vw, 3.5rem); position: sticky; top: 48px; z-index: 6; background: #fff; }
.p-depth .bar .who { flex: 1; }
.p-depth .bar b { font-weight: 600; font-size: 1.1rem; display: block; line-height: 1.25; }
.p-depth .bar .who span { color: var(--muted); font-size: 15px; }
.p-depth .seg { display: grid; grid-template-columns: repeat(3, 1fr); background: var(--soft); border-radius: 12px; padding: 4px; }
.p-depth .seg button { min-height: 44px; padding: 0 1.25rem; border-radius: 9px; font-weight: 600; color: var(--muted); }
.p-depth .seg button[aria-pressed=true] { background: var(--ink); color: #fff; }
.p-depth .glance { position: relative; min-height: calc(100dvh - 48px - 76px); display: flex; flex-direction: column; overflow: hidden; }
.p-depth .glance h1 { font-size: clamp(2.3rem, 6.2vw, 5rem); line-height: 1; letter-spacing: -0.05em; font-weight: 600; max-width: 13ch; text-wrap: balance; padding: clamp(1rem, 5vh, 3.5rem) clamp(1rem, 4vw, 3.5rem) 0; }
.p-depth .glance .three { display: flex; flex-wrap: wrap; gap: 0.75rem clamp(1.5rem, 4vw, 3.5rem); padding: 1.5rem clamp(1rem, 4vw, 3.5rem) 0; }
.p-depth .glance .three div { display: flex; flex-direction: column-reverse; }
.p-depth .glance .three dd { font-size: clamp(1.5rem, 2.6vw, 2.1rem); font-weight: 600; line-height: 1.1; letter-spacing: -0.03em; }
.p-depth .glance .three dt { color: var(--muted); }
.p-depth .glance svg.route { position: absolute; right: clamp(1rem, 7vw, 7rem); top: clamp(1rem, 7vh, 4rem); width: clamp(120px, 27vw, 400px); overflow: visible; }
.p-depth .glance svg.route path { fill: none; stroke: var(--ink); stroke-width: 2.4; stroke-linejoin: round; }
.p-depth .glance .mass { margin-top: auto; }
.p-depth .glance .mass canvas { cursor: default; }
.p-depth .wrap { padding: 0.75rem clamp(1rem, 4vw, 3.5rem) 6rem; }
.p-depth h2 { font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; margin: 0 0 0.5rem; }
.p-depth .cols { display: grid; gap: 2.25rem 3.5rem; margin-top: 2.25rem; }
.p-depth .say { display: grid; gap: 0 2.5rem; }
.p-depth .say button { text-align: left; padding: 0.8rem 0; border-top: 1px solid var(--line); }
.p-depth .say b { display: block; font-weight: 600; font-size: 1.1rem; line-height: 1.3; }
.p-depth .say span { color: var(--muted); }
.p-depth .say button:hover b, .p-depth .say button[aria-pressed=true] b { color: var(--accent); }
.p-depth .mapbox { border-radius: 14px; overflow: hidden; }
.p-depth .study .stage { display: grid; gap: 1.5rem; }
.p-depth .study .links { margin-top: 2rem; }
@media (min-width: 960px) {
	.p-depth .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.p-depth .say { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.p-depth .study .stage.m { grid-template-columns: minmax(0, 1fr) 320px; }
}
@media (max-width: 700px) {
	.p-depth .seg { position: fixed; left: 1rem; right: 1rem; bottom: 1rem; z-index: 7; box-shadow: 0 0 0 1px var(--line), 0 6px 24px rgb(20 32 43 / 0.2); background: #fff; }
	.p-depth .glance { min-height: calc(100dvh - 48px - 74px); }
	.p-depth .glance h1 { font-size: 2.5rem; }
	.p-depth .glance svg.route { position: static; width: 64%; margin: 1.75rem auto 0.5rem; }
	.p-depth .glance svg.route path { stroke-width: 3; }
}
@keyframes depth-in { from { opacity: 0; } }
@media (prefers-reduced-motion: no-preference) { .p-depth .level > * { animation: depth-in 0.25s ease-out; } }`,
	render(app, a) {
		const w = a.whole;
		const run = a.sport === 'Run';
		const levels = ['Glance', 'Read', 'Study'];
		let level = 'Glance';
		try {
			level = levels.find((l) => l === sessionStorage.getItem('depth')) ?? level;
		} catch {
			/* Storage may be refused; the first level is fine. */
		}
		app.innerHTML = `<div class="bar"><div class="who"><b>${a.title}</b><span>${a.when}</span></div><div class="seg" role="group" aria-label="How much to show">${levels.map((l) => `<button type="button">${l}</button>`).join('')}</div>${T.walk()}</div><div class="level"></div>`;
		const host = T.$('.level', app);
		const three = a.has.gps
			? [
					['Distance', `${F.one(w.dist)} km`],
					['Time', F.clock(w.sec)],
					run ? ['Pace', `${F.pace(w.pace)} /km`] : ['Climbing', `${F.int(w.gain)} m`]
				]
			: [
					['Time', F.clock(w.sec)],
					['Power', `${F.int(w.avgPower)} W`],
					['Heart rate', `${F.int(w.avgHr)} bpm`]
				];
		const say = (list) => {
			const box = T.h('<div class="say"></div>');
			for (const item of list) {
				const b = T.h(
					`<button type="button" aria-pressed="false"><b>${item.head}</b><span>${item.sub}</span></button>`
				);
				b.onclick = () => T.toggle(item);
				T.on(() => b.setAttribute('aria-pressed', String(T.picked === item)));
				box.append(b);
			}
			return box;
		};
		const views = {
			Glance() {
				host.innerHTML = `<div class="glance"><h1>${a.findings[0].head}</h1><dl class="three">${three.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${a.has.gps ? `<svg class="route" viewBox="-3 -3 136 106" aria-hidden="true"><path d="${T.route(100, 1.3)}"/></svg>` : ''}<div class="mass"></div></div>`;
				const mass = T.$('.mass', host);
				T.chart(mass, {
					height: () =>
						innerWidth < 700
							? a.has.gps
								? 190
								: innerHeight * 0.5
							: Math.max(200, innerHeight * (a.has.gps ? 0.34 : 0.42)),
					axis: false,
					dim: 0,
					pad: { l: 0, r: 0, t: 8, b: innerWidth < 700 ? 76 : 0 },
					lanes: [{ k: a.has.gps ? 'ele' : 'power', color: '--red', alpha: 1, width: 1 }],
					draw(ctx, g) {
						ctx.fillStyle = T.css(app, '--red');
						ctx.fillRect(0, g.bottom, g.w, g.h);
					}
				});
			},
			Read() {
				host.innerHTML = '<div class="wrap read"></div>';
				const box = host.firstChild;
				T.readout(box, [T.main(), 'hr', 'ele']);
				T.chart(box, {
					height: 280,
					lanes: [{ k: T.main(), behind: a.has.gps ? 'ele' : null, goal: true }],
					pick: T.items
				});
				const cols = T.h('<div class="cols"></div>');
				box.append(cols);
				const s1 = T.h('<section><h2>What stood out</h2></section>');
				s1.append(say(a.findings));
				T.$('.say', s1).style.gridTemplateColumns = '1fr';
				cols.append(s1);
				if (a.has.gps) {
					const m = T.h('<div class="mapbox"></div>');
					cols.append(m);
					T.map(m, { height: 380, names: true });
				}
				const s2 = T.h(`<section><h2>${a.partWord}</h2></section>`);
				cols.append(s2);
				T.rows(s2);
				const s3 = T.h('<section></section>');
				cols.append(s3);
				T.feel(s3);
			},
			Study() {
				host.innerHTML = `<div class="wrap study"><div class="stage ${a.has.gps ? 'm' : ''}"><div class="lanes"></div></div></div>`;
				const box = host.firstChild;
				const lanes = T.$('.lanes', box);
				const keys = ['power', 'hr', 'speed', 'cad', 'ele'].filter(T.has);
				T.readout(lanes, keys);
				T.chart(lanes, {
					height: keys.length * 104 + 30,
					lanes: keys.map((k) => ({
						k,
						type: k === 'ele' ? 'area' : 'line',
						alpha: 0.2,
						width: 1.5,
						goal: k === 'power'
					})),
					pick: T.items
				});
				if (a.has.gps) {
					const m = T.h('<div class="mapbox"></div>');
					T.$('.stage', box).append(m);
					T.map(m, { height: () => (innerWidth < 960 ? 260 : 480) });
				}
				const cols = T.h('<div class="cols"></div>');
				box.append(cols);
				const add = (title, fill) => {
					const s = T.h(`<section><h2>${title}</h2></section>`);
					cols.append(s);
					if (fill(s) === null) s.remove();
				};
				add(run || !a.has.gps ? a.partWord : 'Section by section', (s) => T.rows(s, a.parts));
				add('Best efforts, beside your last six weeks', (s) => T.efforts(s));
				add('Time in zones', (s) => T.zones(s));
				const all = T.h(
					`<section style="margin-top:2.25rem"><h2>All numbers</h2>${T.numbers()}${T.links()}</section>`
				);
				box.append(all);
			}
		};
		const buttons = T.$$('.seg button', app);
		const show = (next) => {
			level = next;
			try {
				sessionStorage.setItem('depth', next);
			} catch {
				/* Not remembered; nothing else depends on it. */
			}
			T.select(null);
			buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === next)));
			views[next]();
			scrollTo(0, 0);
		};
		buttons.forEach((b) => (b.onclick = () => show(b.textContent)));
		show(level);
	}
});
