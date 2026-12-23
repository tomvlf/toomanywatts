// SPDX-License-Identifier: Apache-2.0
// 2. Map and sheet: the route is the page. Everything else slides over it.
T.proto({
	id: 'map-sheet',
	name: 'Map and sheet',
	css: `
.p-map-sheet { --accent: #14202b; font-family: 'Albert Sans', system-ui, sans-serif; position: relative; height: calc(100dvh - 48px); overflow: hidden; background: var(--land0); }
.p-map-sheet .stage { position: absolute; inset: 0; }
.p-map-sheet .stage.flat { background: #e9edf2; display: grid; align-items: start; }
.p-map-sheet .sheet { position: absolute; z-index: 3; background: #fff; box-shadow: 0 6px 32px rgb(20 32 43 / 0.2); display: flex; flex-direction: column; }
.p-map-sheet .grab { display: block; width: 100%; height: 32px; flex: none; }
.p-map-sheet .grab::before { content: ''; display: block; width: 40px; height: 5px; margin: 0 auto; border-radius: 3px; background: #b9c2ca; }
.p-map-sheet .scroll { overflow-y: auto; padding: 0 1.25rem 1.5rem; overscroll-behavior: contain; }
.p-map-sheet .top { display: flex; justify-content: space-between; align-items: start; }
.p-map-sheet h1 { font-size: 1.7rem; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; }
.p-map-sheet .when { color: var(--muted); font-size: 15px; margin-top: 0.2rem; }
.p-map-sheet .three { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; margin: 0.9rem 0 1rem; }
.p-map-sheet .three dd { font-size: 1.6rem; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; }
.p-map-sheet .three dt { color: var(--muted); font-size: 14px; }
.p-map-sheet .three div { display: flex; flex-direction: column-reverse; }
.p-map-sheet h2 { font-size: 1.1rem; font-weight: 700; margin: 1.6rem 0 0.4rem; }
.p-map-sheet .strip { background: #fff; padding: 0.35rem 1.25rem 0; }
.p-map-sheet .strip .readout { gap: 0 1.1rem; font-size: 15px; }
.p-map-sheet .strip .scope { min-width: 9.5rem; }
.p-map-sheet .color { position: absolute; z-index: 2; display: flex; background: #fff; border-radius: 99px; padding: 4px; box-shadow: 0 2px 12px rgb(20 32 43 / 0.18); }
.p-map-sheet .color button { min-height: 40px; padding: 0 0.9rem; border-radius: 99px; font-weight: 600; font-size: 15px; }
.p-map-sheet .color button[aria-pressed=true] { background: var(--ink); color: #fff; }
.p-map-sheet .key { position: absolute; z-index: 2; display: flex; gap: 0.9rem; font-size: 14px; font-weight: 500; background: rgb(255 255 255 / 0.92); border-radius: 99px; padding: 0.35rem 0.9rem; }
.p-map-sheet .key span { display: flex; align-items: center; gap: 0.35rem; white-space: nowrap; }
.p-map-sheet .key i { width: 14px; height: 5px; border-radius: 3px; }
.p-map-sheet .row { grid-template-columns: minmax(0, 1fr) 3.4rem 4.2rem 4rem; padding-inline: 0.25rem; }
.p-map-sheet .row > :nth-child(4) { display: none; }
.p-map-sheet .links { margin-top: 1.5rem; }
.p-map-sheet .zones li { grid-template-columns: 5.6rem 5.4rem minmax(0, 1fr) 3.6rem; font-size: 15px; }
.p-map-sheet .efforts button { grid-template-columns: 3.4rem minmax(0, 1fr) 3.6rem 5.6rem; }
@media (min-width: 900px) {
	.p-map-sheet .sheet { left: 20px; top: 20px; bottom: 20px; width: 410px; border-radius: 18px; padding-top: 1.25rem; }
	.p-map-sheet .grab { display: none; }
	.p-map-sheet .strip { position: absolute; left: 450px; right: 20px; bottom: 20px; border-radius: 18px; box-shadow: 0 6px 32px rgb(20 32 43 / 0.2); padding: 0.5rem 1.25rem 0.25rem; }
	.p-map-sheet .color { right: 20px; top: 20px; }
	.p-map-sheet .key { right: 24px; top: 80px; }
}
@media (max-width: 899px) {
	.p-map-sheet .sheet { left: 0; right: 0; bottom: 0; height: var(--h, 330px); border-radius: 20px 20px 0 0; padding-top: 10px; }
	.p-map-sheet .strip { flex: none; }
	.p-map-sheet .color { left: 10px; top: 10px; }
	.p-map-sheet .key { left: 12px; top: 68px; font-size: 13px; gap: 0.6rem; padding: 0.3rem 0.7rem; }
	.p-map-sheet .color button { padding: 0 0.75rem; font-size: 14px; min-height: 44px; }
}
@media (max-width: 899px) and (prefers-reduced-motion: no-preference) {
	.p-map-sheet .sheet:not(.drag) { transition: height 0.32s cubic-bezier(0.2, 0.8, 0.2, 1); }
}`,
	render(app, a) {
		const w = a.whole;
		const run = a.sport === 'Run';
		const wide = matchMedia('(min-width: 900px)');
		const three = a.has.gps
			? [
					['Distance', `${F.one(w.dist)} km`],
					['Time', F.clock(w.sec)],
					['Climbing', `${F.int(w.gain)} m`]
				]
			: [
					['Time', F.clock(w.sec)],
					['Power', `${F.int(w.avgPower)} W`],
					['Load', F.int(a.load)]
				];
		app.innerHTML = `
			<div class="stage ${a.has.gps ? '' : 'flat'}"></div>
			<div class="color" role="group" aria-label="Color the route by"></div>
			<div class="key"></div>
			<div class="sheet">
				<button type="button" class="grab" aria-label="Resize the sheet"></button>
				<div class="scroll">
					<div class="top"><div><h1>${a.title}</h1><p class="when">${a.when}, ${a.time}</p></div>${T.walk()}</div>
					<dl class="three">${three.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
					<div class="slot"></div>
					<div class="parts"></div>
					<div class="zone-box"><h2>Time in zones</h2></div>
					<div class="best"><h2>Best efforts</h2></div>
					<h2>All numbers</h2>${T.numbers()}
					${T.links()}
				</div>
			</div>`;
		const strip = T.h('<div class="strip"></div>');
		const sheet = T.$('.sheet', app);
		const stage = T.$('.stage', app);
		const settle = () =>
			wide.matches ? app.append(strip) : sheet.insertBefore(strip, T.$('.scroll', app));
		settle();
		wide.addEventListener('change', settle);
		T.off(() => wide.removeEventListener('change', settle));

		let height = 330;
		const map = T.map(stage, {
			height: () => stage.clientHeight,
			width: 6,
			names: true,
			color: run ? 'speed' : 'grade',
			pad: () =>
				wide.matches
					? { l: 470, r: 60, t: 60, b: 230 }
					: { l: 34, r: 34, t: 116, b: Math.min(height, innerHeight * 0.55) + 24 }
		});
		const choices = T.$('.color', app);
		const key = T.$('.key', app);
		if (map) {
			const keys = {
				grade: [
					['Under 3%', '--g1'],
					['3 to 6%', '--g2'],
					['6 to 9%', '--g3'],
					['Over 9%', '--g4']
				],
				power: [
					['Easy', '--r0'],
					['', '--r1'],
					['', '--r2'],
					['', '--r3'],
					['Hard', '--r4']
				],
				hr: [
					['Low', '--r0'],
					['', '--r1'],
					['', '--r2'],
					['', '--r3'],
					['High', '--r4']
				],
				speed: [
					['Slow', '--r0'],
					['', '--r1'],
					['', '--r2'],
					['', '--r3'],
					['Fast', '--r4']
				]
			};
			const list = [
				['grade', 'Gradient'],
				...(a.has.power ? [['power', 'Power']] : []),
				['hr', 'Heart rate'],
				['speed', run ? 'Pace' : 'Speed']
			];
			const paint = (now) => {
				T.$$('button', choices).forEach((b) =>
					b.setAttribute('aria-pressed', String(b.dataset.c === now))
				);
				key.innerHTML = keys[now]
					.map(([t, c]) => `<span><i style="background:var(${c})"></i>${t}</span>`)
					.join('');
			};
			for (const [c, label] of list) {
				const b = T.h(`<button type="button" data-c="${c}">${label}</button>`);
				b.onclick = () => {
					map.recolor(c);
					paint(c);
				};
				choices.append(b);
			}
			paint(run ? 'speed' : 'grade');
		} else {
			choices.remove();
			key.remove();
			T.chart(stage, {
				height: () => (wide.matches ? stage.clientHeight - 206 : stage.clientHeight),
				axis: false,
				gap: 0,
				surface: '--ele-soft',
				pad: wide.matches ? { l: 470, r: 40, t: 90, b: 0 } : { l: 0, r: 0, t: 30, b: 330 },
				lanes: [{ k: 'power', type: 'zones', goal: true }],
				pick: () => a.parts
			});
		}
		T.readout(strip, [T.main(), 'hr', ...(a.has.gps ? ['ele'] : ['cad'])]);
		T.chart(strip, {
			height: () => (wide.matches ? 118 : 84),
			lanes: a.has.gps ? [{ k: 'ele', alpha: 0.28 }] : [{ k: 'hr', type: 'line' }],
			pick: () => T.items(),
			label: 'Elevation; slide to move along the route'
		});
		T.feel(T.$('.slot', app));
		const parts = T.$('.parts', app);
		parts.append(T.h(`<h2>${a.partWord}</h2>`));
		T.rows(parts);
		T.zones(T.$('.zone-box', app));
		if (!T.efforts(T.$('.best', app))) T.$('.best', app).remove();

		/* Three heights: peek, half, full. Tap the handle to step, or drag it. */
		const grab = T.$('.grab', app);
		const stops = () => [330, Math.round(app.clientHeight * 0.62), app.clientHeight - 12];
		const setH = (h) => {
			height = h;
			sheet.style.setProperty('--h', `${h}px`);
		};
		let start = null;
		grab.addEventListener('pointerdown', (event) => {
			start = { y: event.clientY, h: sheet.clientHeight, moved: false };
			grab.setPointerCapture(event.pointerId);
			sheet.classList.add('drag');
		});
		grab.addEventListener('pointermove', (event) => {
			if (!start) return;
			const by = start.y - event.clientY;
			if (Math.abs(by) > 4) start.moved = true;
			if (start.moved) setH(T.clamp(start.h + by, 200, app.clientHeight - 12));
		});
		grab.addEventListener('pointerup', () => {
			sheet.classList.remove('drag');
			const list = stops();
			if (start?.moved)
				setH(list.reduce((x, y) => (Math.abs(y - height) < Math.abs(x - height) ? y : x)));
			map?.refit();
		});
		grab.addEventListener('click', () => {
			if (!start?.moved) {
				const list = stops();
				const i = list.findIndex((h) => Math.abs(h - height) < 8);
				setH(list[(i + 1) % 3]);
				map?.refit();
			}
			start = null;
		});
	}
});
