// SPDX-License-Identifier: Apache-2.0
// 6. Versus: every number stands beside the one it should beat.
T.proto({
	id: 'versus',
	name: 'Versus',
	css: `
.p-versus { --now: #006a62; --accent: #006a62; --power: #006a62; --speed: #006a62; --hr: #006a62; --ghost: #9aa5af; font-family: 'Manrope', system-ui, sans-serif; padding-bottom: 3rem; }
.p-versus .pad { padding-inline: clamp(1rem, 4vw, 3.5rem); }
.p-versus .hero { background: var(--now); color: #fff; padding-block: 1.25rem 1.5rem; --soft: rgb(255 255 255 / 0.16); --accent: #fff; }
.p-versus .hero .top { display: flex; justify-content: space-between; align-items: start; gap: 1rem; }
.p-versus .hero .top b { font-weight: 700; font-size: 1.1rem; }
.p-versus .hero .top span { display: block; opacity: 0.85; }
.p-versus h1 { font-size: clamp(2.1rem, 5.4vw, 4rem); line-height: 1.03; font-weight: 700; letter-spacing: -0.045em; margin-top: 1.25rem; text-wrap: balance; }
.p-versus .pick { display: inline-flex; flex-wrap: wrap; gap: 4px; margin-top: 1.25rem; background: rgb(255 255 255 / 0.16); border-radius: 14px; padding: 4px; }
.p-versus .pick button { min-height: 44px; padding: 0 1.1rem; border-radius: 10px; font-weight: 600; }
.p-versus .pick button[aria-pressed=true] { background: #fff; color: var(--now); }
.p-versus .body { display: grid; gap: 2.5rem 3.5rem; padding-top: 1.75rem; }
.p-versus h2 { font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 0.4rem; }
.p-versus .legend { display: flex; gap: 1.25rem; color: var(--muted); font-size: 15px; }
.p-versus .legend i { display: inline-block; width: 18px; height: 3px; border-radius: 2px; vertical-align: middle; margin-right: 0.4rem; }
.p-versus .pairs div { display: grid; grid-template-columns: minmax(0, 1fr) 5.4rem 5.4rem 5rem; align-items: baseline; gap: 0.5rem; padding: 0.6rem 0; border-top: 1px solid var(--line); text-align: right; }
.p-versus .pairs div.h { border: 0; color: var(--muted); font-size: 15px; padding-block: 0 0.35rem; }
.p-versus .pairs span:first-child { text-align: left; }
.p-versus .pairs .a { font-weight: 700; font-size: 1.15rem; color: var(--now); }
.p-versus .pairs .b { color: var(--muted); }
.p-versus .duel button { display: grid; grid-template-columns: minmax(0, 11rem) minmax(0, 1fr) 5.5rem; align-items: center; gap: 0.25rem 1rem; width: 100%; padding: 0.6rem 0.5rem; text-align: left; border-radius: 10px; border-top: 1px solid var(--line); }
.p-versus .duel button:hover { background: var(--soft); }
.p-versus .duel button[aria-pressed=true] { background: #e3f1ef; }
.p-versus .duel .n { font-weight: 600; }
.p-versus .duel .bars { display: grid; gap: 3px; }
.p-versus .duel .bars i { display: flex; align-items: center; height: 20px; font-style: normal; font-size: 14px; }
.p-versus .duel .bars i::before { content: ''; height: 100%; width: var(--w); background: var(--c); border-radius: 0 4px 4px 0; margin-right: 0.5rem; flex: none; }
.p-versus .duel .bars i:last-child { height: 12px; color: var(--muted); }
.p-versus .duel .d { text-align: right; font-weight: 700; }
.p-versus .foot { padding-top: 2.5rem; }
.p-versus .foot .links { margin-top: 1.75rem; }
@media (min-width: 960px) {
	.p-versus .body { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
	.p-versus .body .full { grid-column: 1 / -1; }
}
@media (max-width: 560px) {
	.p-versus .pick { display: grid; grid-auto-flow: column; }
	.p-versus .pick button { padding: 0 0.5rem; font-size: 15px; }
	.p-versus .duel button { grid-template-columns: minmax(0, 1fr) auto; }
	.p-versus .duel .bars { grid-column: 1 / -1; grid-row: 2; }
	.p-versus .pairs div { grid-template-columns: minmax(0, 1fr) 4.6rem 4.6rem 4.4rem; font-size: 15px; }
}`,
	render(app, a) {
		const w = a.whole;
		const p = a.prev.whole;
		const run = a.sport === 'Run';
		const modes = [
			['last', a.prevLabel],
			...(a.has.target ? [['plan', 'The plan']] : []),
			...(a.has.power ? [['best', 'Six-week best']] : [])
		];
		let mode = 'last';
		app.innerHTML = `
			<div class="hero pad"><div class="top"><div><b>${a.title}</b><span>${a.when}, ${a.time}</span></div>${T.walk()}</div>
				<h1></h1>${modes.length > 1 ? '<div class="pick" role="group" aria-label="Compare with"></div>' : ''}</div>
			<div class="pad body"></div>
			<section class="pad foot"><h2>All numbers</h2>${T.numbers()}${T.links()}</section>`;
		const pick = T.$('.pick', app);
		const body = T.$('.body', app);
		const diff = (x, y, better, show) => {
			const d = x - y;
			if (Math.abs(d) < 0.5) return '<span>Same</span>';
			const good = better === 0 ? null : d * better > 0;
			return `<span class="${good === null ? '' : good ? 'good' : 'bad'}">${show(d)}</span>`;
		};
		const time = (d) => `${d < 0 ? '−' : '+'}${F.clock(Math.abs(d))}`;
		const num = (d) => F.signed(d);

		function draw() {
			T.select(null);
			body.replaceChildren();
			if (pick)
				T.$$('button', pick).forEach((b) =>
					b.setAttribute('aria-pressed', String(b.dataset.m === mode))
				);
			const h1 = T.$('h1', app);
			if (mode === 'last') last(h1);
			if (mode === 'plan') plan(h1);
			if (mode === 'best') best(h1);
			const feel = T.h('<section></section>');
			body.append(feel);
			T.feel(feel);
		}
		const key = (then) =>
			T.h(
				`<p class="legend"><span><i style="background:var(--now)"></i>Now</span><span><i style="background:var(--ghost)"></i>${then}</span></p>`
			);
		const duel = (host, items, value, show, delta, then) => {
			host.append(key(then));
			const top = Math.max(...items.flatMap((x) => value(x)));
			const box = T.h('<div class="duel"></div>');
			for (const item of items) {
				const [n, b] = value(item);
				const el = T.h(
					`<button type="button" aria-pressed="false"><span class="n">${item.name}</span><span class="bars"><i style="--w:${(n / top) * 72}%;--c:var(--now)"><b>${show(n)}</b></i><i style="--w:${(b / top) * 72}%;--c:var(--ghost)">${show(b)}</i></span><span class="d">${delta(item)}</span></button>`
				);
				el.onclick = () => T.toggle(item);
				T.on(() => el.setAttribute('aria-pressed', String(T.picked === item)));
				box.append(el);
			}
			host.append(box);
		};
		function last(h1) {
			const d = a.has.gps ? w.sec - p.sec : null;
			h1.textContent = a.has.gps
				? `${F.clock(Math.abs(d))} ${d < 0 ? 'faster' : 'slower'} than ${a.prevLabel}`
				: a.findings[1].head.replace('last time', a.prevLabel);
			const left = T.h(
				`<section><h2>${a.has.gps ? 'Where you gained time' : 'Power and heart rate, now and then'}</h2></section>`
			);
			body.append(left);
			if (a.has.gps) {
				T.readout(left, ['gap', T.main(), 'hr']);
				T.chart(left, {
					height: 330,
					lanes: [
						{ k: 'gap', type: 'line', color: '--now', width: 2.5, guides: [0], h: 1.6 },
						{ k: 'ele', alpha: 0.2 }
					],
					pick: T.items,
					draw(ctx, g) {
						const { Y } = g.lanes[0].box;
						ctx.font = `600 13px Manrope, sans-serif`;
						ctx.fillStyle = T.css(app, '--muted');
						ctx.fillText('Level', g.w - ctx.measureText('Level').width, Y(0) + 17);
						const end = a.s.gap.at(-1);
						const text = T.channels.gap.show(T.cursor === null ? end : T.at('gap', T.cursor));
						const x = T.cursor === null ? g.w : g.X(T.cursor);
						const y = Y(T.cursor === null ? end : T.at('gap', T.cursor));
						ctx.font = `700 15px Manrope, sans-serif`;
						ctx.fillStyle = T.css(app, '--now');
						const tw = ctx.measureText(text).width;
						ctx.fillText(text, T.clamp(x - tw - 8, 0, g.w - tw), Math.max(14, y - 10));
					}
				});
			} else {
				left.append(
					T.h(
						`<p class="legend"><span><i style="background:var(--now)"></i>Now</span><span><i style="background:var(--ghost)"></i>${a.prevLabel}</span></p>`
					)
				);
				T.chart(left, {
					height: 330,
					lanes: [
						{ k: 'power', type: 'line', ghost: true },
						{ k: 'hr', type: 'line', ghost: true }
					],
					pick: () => a.parts
				});
			}
			const rows = [
				...(a.has.gps
					? [['Time', F.clock(w.sec), F.clock(p.sec), diff(w.sec, p.sec, -1, time)]]
					: []),
				...(run ? [['Pace', F.pace(w.pace), F.pace(p.pace), diff(w.pace, p.pace, -1, num)]] : []),
				...(a.has.power
					? [
							[
								'Average power',
								F.int(w.avgPower),
								F.int(p.avgPower),
								diff(w.avgPower, p.avgPower, 1, num)
							],
							['Normalized', F.int(w.np), F.int(p.np), diff(w.np, p.np, 1, num)]
						]
					: []),
				['Heart rate', F.int(w.avgHr), F.int(p.avgHr), diff(w.avgHr, p.avgHr, 0, num)],
				['Highest', F.int(w.maxHr), F.int(p.maxHr), diff(w.maxHr, p.maxHr, 0, num)],
				['Cadence', F.int(w.avgCad), F.int(p.avgCad), diff(w.avgCad, p.avgCad, 0, num)],
				['Load', F.int(a.load), F.int(a.prev.load), diff(a.load, a.prev.load, 0, num)]
			];
			body.append(
				T.h(
					`<section><h2>Side by side</h2><div class="pairs"><div class="h"><span></span><span>Now</span><span>${a.prevShort}</span><span></span></div>${rows.map(([k, x, y, z]) => `<div><span>${k}</span><span class="a">${x}</span><span class="b">${y}</span>${z}</div>`).join('')}</div></section>`
				)
			);
			const parts = T.h(`<section class="full"><h2>${a.partWord}</h2></section>`);
			body.append(parts);
			duel(
				parts,
				a.has.gps ? T.items() : a.parts.filter((x) => x.kind === 'work'),
				(x) => {
					const c = T.cells(x);
					return a.has.gps ? [c.s.sec, c.b.sec] : [c.s.avgPower, c.b.avgPower];
				},
				a.has.gps ? F.clock : (v) => `${F.int(v)} W`,
				(x) => {
					const c = T.cells(x);
					return `<span class="${c.same ? '' : c.good ? 'good' : 'bad'}">${c.delta}</span>`;
				},
				a.prevLabel
			);
		}
		function plan(h1) {
			h1.textContent = a.findings[0].head;
			const left = T.h(
				'<section class="full"><h2>What was asked, what you did</h2><p class="legend"><span><i style="background:var(--now)"></i>You</span><span><i style="background:repeating-linear-gradient(90deg,var(--ink) 0 5px,transparent 5px 8px)"></i>The plan</span></p></section>'
			);
			body.append(left);
			T.readout(left, ['power', 'hr', 'cad']);
			T.chart(left, { height: 300, lanes: [{ k: 'power', goal: true }], pick: () => a.parts });
			const parts = T.h('<section><h2>Step by step</h2></section>');
			body.append(parts);
			duel(
				parts,
				a.parts,
				(x) => {
					const s = a.stats(x.from, x.to);
					return [s.avgPower, s.target];
				},
				(v) => `${F.int(v)} W`,
				(x) => {
					const s = a.stats(x.from, x.to);
					return `${Math.round((s.avgPower / s.target) * 100)}%`;
				},
				'The plan'
			);
		}
		function best(h1) {
			const up = a.curve.filter((e) => e.watts > e.before);
			h1.textContent = up.length
				? `${up.length === 1 ? 'One new best' : `${up.length} new bests`} in six weeks: ${up.map((e) => F.span(e.sec)).join(' and ')}`
				: `No new bests; closest at ${F.span(a.curve.reduce((x, y) => (y.watts / y.before > x.watts / x.before ? y : x)).sec)}`;
			const left = T.h('<section><h2>Where it happened</h2></section>');
			body.append(left);
			T.readout(left, ['power', 'hr']);
			T.chart(left, { height: 300, lanes: [{ k: 'power', behind: a.has.gps ? 'ele' : null }] });
			const parts = T.h('<section><h2>Best power by length</h2></section>');
			body.append(parts);
			duel(
				parts,
				a.curve.map((e) => ({ ...e, name: F.span(e.sec) })),
				(e) => [e.watts, e.before],
				(v) => `${F.int(v)} W`,
				(e) =>
					`<span class="${e.watts > e.before ? 'good' : ''}">${Math.round((e.watts / e.before) * 100)}%</span>`,
				'Best in the six weeks before'
			);
		}
		for (const [m, label] of modes.length > 1 ? modes : []) {
			const b = T.h(`<button type="button" data-m="${m}">${label}</button>`);
			b.onclick = () => {
				mode = m;
				draw();
			};
			pick.append(b);
		}
		draw();
	}
});
