// SPDX-License-Identifier: Apache-2.0
// 3. Tiles: one screen of answers, each a door to its own detail.
T.proto({
	id: 'tiles',
	name: 'Tiles',
	css: `
.p-tiles { --t-power: #2347c5; --t-hr: #c22447; --t-hill: #f3b61f; --t-zone: #14202b; --t-map: #e5ecdc; --accent: #2347c5; font-family: 'Onest', system-ui, sans-serif; padding: 1.25rem clamp(0.75rem, 2.4vw, 2rem) 3rem; }
.p-tiles > .head { display: flex; justify-content: space-between; align-items: end; gap: 1rem; margin-bottom: 1.1rem; }
.p-tiles h1 { font-size: clamp(1.7rem, 3.4vw, 2.6rem); line-height: 1.08; font-weight: 700; letter-spacing: -0.03em; }
.p-tiles .when { color: var(--muted); }
.p-tiles .grid { display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 168px; }
.p-tiles .tile { position: relative; overflow: hidden; border-radius: 22px; padding: 1rem 1.1rem; text-align: left; display: flex; flex-direction: column; background: var(--soft); color: var(--ink); }
.p-tiles .tile .t { font-weight: 600; font-size: 15px; }
.p-tiles .tile .v { font-variant-numeric: normal; font-size: clamp(1.9rem, 3vw, 2.7rem); line-height: 1.05; font-weight: 700; letter-spacing: -0.035em; margin-top: 0.15rem; }
.p-tiles .tile .v small { font-size: 0.5em; font-weight: 600; letter-spacing: 0; }
.p-tiles .tile .s { font-size: 15px; }
.p-tiles .tile .art { position: absolute; inset: auto 0 0; pointer-events: none; }
.p-tiles .tile .art canvas { cursor: inherit; }
.p-tiles button.tile:hover { filter: brightness(1.05); }
.p-tiles .power { background: var(--t-power); color: #fff; --power: #fff; --speed: #fff; }
.p-tiles .heart { background: var(--t-hr); color: #fff; --hr: #fff; }
.p-tiles .hill { background: var(--t-hill); --ele: #14202b; }
.p-tiles .mapt { grid-column: 1 / -1; grid-row: span 2; padding: 0; background: var(--t-map); }
.p-tiles .no-map .mapt { background: #dfe6ee; }
.p-tiles .mapt .cap { position: absolute; left: 1.1rem; top: 1rem; z-index: 1; }
.p-tiles .wide { grid-column: 1 / -1; }
.p-tiles .bar7 { display: flex; gap: 2px; height: 44px; margin-top: auto; border-radius: 10px; overflow: hidden; }
.p-tiles .bar7 i { min-width: 0; }
.p-tiles .zonet .ld { position: absolute; right: 1.1rem; top: 1rem; text-align: right; }
.p-tiles .zonet .ld b { display: block; font-size: 1.9rem; line-height: 1.05; letter-spacing: -0.03em; }
.p-tiles .feelt { justify-content: space-between; grid-column: 1 / -1; }
.p-tiles .feelt .feel { width: 100%; }
.p-tiles .feelt .feel-row button { background: #fff; }
.p-tiles .feelt .feel-row button.in { background: var(--accent); }
.p-tiles .past .v { color: var(--good); }
.p-tiles .past .v.bad { color: var(--bad); }
.p-tiles dialog { border: 0; padding: 0; width: min(100%, 980px); max-width: 100%; max-height: 92dvh; border-radius: 26px; color: var(--ink); background: #fff; }
.p-tiles dialog::backdrop { background: rgb(20 32 43 / 0.55); }
.p-tiles dialog .in { padding: 1.25rem clamp(1rem, 3vw, 2rem) 2rem; }
.p-tiles dialog header { display: flex; justify-content: space-between; align-items: start; gap: 1rem; margin-bottom: 0.75rem; }
.p-tiles dialog h2 { font-size: 1.8rem; line-height: 1.15; font-weight: 700; letter-spacing: -0.025em; }
.p-tiles dialog h3.sub { font-size: 1.1rem; font-weight: 700; margin: 1.5rem 0 0.5rem; }
.p-tiles .x { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; background: var(--soft); flex: none; }
.p-tiles .all { margin-top: 2rem; }
.p-tiles .all summary { min-height: 48px; display: flex; align-items: center; font-weight: 600; cursor: pointer; }
.p-tiles .all .links { margin-top: 1.5rem; }
@media (min-width: 900px) {
	.p-tiles .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(180px, calc((100dvh - 350px) / 2))) 146px; }
	.p-tiles .mapt { grid-column: span 2; }
	.p-tiles .wide, .p-tiles .feelt { grid-column: span 2; }
	.p-tiles .no-map .mapt { grid-column: span 2; grid-row: span 2; }
}
@media (max-width: 899px) {
	.p-tiles dialog { margin: auto 0 0; width: 100%; border-radius: 26px 26px 0 0; }
	.p-tiles .no-map .mapt { grid-row: span 1; }
}`,
	render(app, a) {
		const w = a.whole;
		const run = a.sport === 'Run';
		const now = a.has.gps ? a.n : a.stats(a.parts[5].from, a.parts[5].to).avgPower;
		const then = a.has.gps ? a.prev.n : a.prev.stats(a.parts[5].from, a.parts[5].to).avgPower;
		const better = a.has.gps ? now < then : now > then;
		const zonesTop = a.zones.reduce((x, y) => (y.sec > x.sec ? y : x));
		app.innerHTML = `
			<div class="head"><div><h1>${a.title}</h1><p class="when">${a.when}, ${a.time}</p></div>${T.walk()}</div>
			<div class="grid ${a.has.gps ? '' : 'no-map'}">
				<button type="button" class="tile mapt" data-d="map"><span class="cap"><span class="t">${a.has.gps ? 'Distance' : 'The workout'}</span><span class="v" style="display:block">${a.has.gps ? `${F.one(w.dist)}<small> km</small>` : F.clock(w.sec)}</span>${a.has.gps ? `<span class="v" style="display:block">${F.clock(w.sec)}</span>` : ''}</span><span class="art"></span></button>
				${
					a.has.power
						? `<button type="button" class="tile power" data-d="power"><span class="t">Power</span><span class="v">${F.int(w.avgPower)}<small> W</small></span><span class="s">Normalized ${F.int(w.np)} W</span><span class="art"></span></button>`
						: `<button type="button" class="tile power" data-d="power"><span class="t">Pace</span><span class="v">${F.pace(w.pace)}<small> /km</small></span><span class="s">Fastest km ${F.pace(Math.min(...a.parts.slice(0, 10).map((p) => a.stats(p.from, p.to).pace)))}</span><span class="art"></span></button>`
				}
				<button type="button" class="tile heart" data-d="heart"><span class="t">Heart rate</span><span class="v">${F.int(w.avgHr)}<small> bpm</small></span><span class="s">Highest ${F.int(w.maxHr)}</span><span class="art"></span></button>
				${
					a.has.gps
						? `<button type="button" class="tile hill" data-d="hill"><span class="t">Climbing</span><span class="v">${F.int(w.gain)}<small> m</small></span><span class="art"></span></button>`
						: `<button type="button" class="tile cadt" data-d="power"><span class="t">Cadence</span><span class="v">${F.int(w.avgCad)}<small> rpm</small></span><span class="art"></span></button>`
				}
				<button type="button" class="tile past" data-d="past"><span class="t">Since ${a.prevLabel}</span><span class="v ${better ? '' : 'bad'}">${a.has.gps ? `${better ? '−' : '+'}${F.clock(Math.abs(now - then))}` : `${F.signed(now - then)}<small> W</small>`}</span><span class="s">${a.has.gps ? (better ? 'Faster' : 'Slower') : 'Last interval'}</span><span class="art"></span></button>
				<button type="button" class="tile wide zonet" data-d="zones"><span class="t">Mostly ${zonesTop.name.toLowerCase()}</span><span class="s">${F.clock(zonesTop.sec)} of ${F.clock(w.sec)}</span><span class="ld"><span class="t">Load</span><b>${F.int(a.load)}</b></span><span class="bar7">${a.zones
					.filter((z) => z.sec)
					.map((z) => `<i style="flex:${z.sec};background:var(--z${z.z})"></i>`)
					.join('')}</span></button>
				<div class="tile feelt"></div>
			</div>
			<details class="all"><summary>All numbers</summary>${T.numbers()}${T.links()}</details>
			<dialog aria-labelledby="tile-title"><div class="in"></div></dialog>`;
		const art = (sel) => T.$(`${sel} .art`, app);
		const spark = (sel, lane, h = 74) =>
			T.chart(art(sel), {
				height: h,
				axis: false,
				input: false,
				dim: 0,
				pad: { l: 0, r: 0, t: 6, b: 0 },
				lanes: [{ alpha: 0.24, width: 2, ...lane }]
			});
		T.feel(T.$('.feelt', app));
		const mapt = T.$('.mapt', app);
		if (a.has.gps) {
			art('.mapt').style.inset = 0;
			T.map(art('.mapt'), {
				height: () => mapt.clientHeight,
				input: false,
				width: 6,
				color: run ? '--t-power' : 'grade',
				pad: () =>
					mapt.clientWidth > 520 ? { t: 34, l: 190, r: 40, b: 34 } : { t: 122, l: 30, r: 30, b: 20 }
			});
			spark('.hill', { k: 'ele' });
		} else spark('.mapt', { k: 'power', type: 'zones' }, () => mapt.clientHeight * 0.62);
		if (a.has.gps)
			spark('.past', { k: 'gap', type: 'line', color: better ? '--good' : '--bad', guides: [0] });
		else spark('.past', { k: 'power', type: 'line', ghost: true, color: '--good' });
		if (!a.has.gps) spark('.cadt', { k: 'cad', color: '--muted' });
		spark('.power', { k: T.main() });
		spark('.heart', { k: 'hr' });

		const dialog = T.$('dialog', app);
		const body = T.$('.in', dialog);
		const sub = (text) => body.append(T.h(`<h3 class="sub">${text}</h3>`));
		const views = {
			map() {
				if (a.has.gps)
					T.map(body, { height: () => Math.min(430, innerHeight * 0.45), names: true, width: 6 });
				T.readout(body, [T.main(), 'hr', 'ele']);
				T.chart(body, {
					height: 130,
					lanes: a.has.gps
						? [{ k: 'ele', alpha: 0.28 }]
						: [{ k: 'power', type: 'zones', goal: true }],
					pick: T.items
				});
				T.rows(body);
				return a.has.gps ? 'Where you went' : 'The workout';
			},
			power() {
				T.readout(body, [T.main(), 'cad']);
				T.chart(body, {
					height: 260,
					lanes: [{ k: T.main(), goal: true, behind: a.has.gps ? 'ele' : null }],
					pick: T.items
				});
				if (a.curve.length) {
					sub('Best efforts, beside your last six weeks');
					T.efforts(body);
				} else T.rows(body);
				return T.label(T.main());
			},
			heart() {
				T.readout(body, ['hr', T.main()]);
				T.chart(body, { height: 240, lanes: [{ k: 'hr' }], pick: T.items });
				body.append(
					T.h(
						`<p style="margin-top:1rem;font-size:1.1rem">${Math.abs(a.drift) < 5 ? 'Steady' : 'Rising'}: heart rate drifted ${F.one(a.drift)}% against your ${a.has.power ? 'power' : 'pace'} from the first half to the second.</p>`
					)
				);
				return 'Heart rate';
			},
			hill() {
				T.readout(body, ['ele', T.main(), 'hr']);
				T.chart(body, { height: 220, lanes: [{ k: 'ele', alpha: 0.28 }], pick: T.items });
				T.rows(body);
				return 'Climbing';
			},
			parts() {
				T.rows(body, a.parts);
				return run ? 'Every kilometre' : 'Section by section';
			},
			zones() {
				T.zones(body);
				return a.has.power ? 'Time in power zones' : 'Time in heart rate zones';
			},
			numbers() {
				body.append(T.h(T.numbers()));
				return 'All numbers';
			},
			past() {
				T.readout(body, [T.main(), 'hr']);
				T.chart(body, {
					height: 280,
					lanes: [
						{ k: T.main(), ghost: true, type: 'line' },
						{ k: 'hr', ghost: true, type: 'line' }
					],
					pick: T.items
				});
				body.append(T.h(`<p style="color:var(--muted)">Grey: ${a.prevLabel}</p>`));
				T.rows(body);
				return `Beside ${a.prevLabel}`;
			}
		};
		T.$$('button.tile', app).forEach((tile) => {
			tile.onclick = () => {
				body.replaceChildren();
				const title = views[tile.dataset.d]();
				const head = T.h(
					`<header><h2 id="tile-title">${title}</h2><button type="button" class="x" aria-label="Close">${T.icon('close')}</button></header>`
				);
				body.prepend(head);
				T.$('.x', head).onclick = () => dialog.close();
				dialog.showModal();
				dialog.scrollTop = 0;
			};
		});
		dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
		dialog.addEventListener('close', () => T.select(null));
	}
});
