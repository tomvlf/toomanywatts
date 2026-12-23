// SPDX-License-Identifier: Apache-2.0
// 1. Quiet page: today's content, put in order. Three sizes of number, one chart, no hidden fields.
T.proto({
	id: 'quiet-page',
	name: 'Quiet page',
	css: `
.p-quiet-page { --accent: #1f4fd1; padding: 1.5rem clamp(1rem, 4vw, 3.5rem) 4rem; }
.p-quiet-page header { display: flex; justify-content: space-between; align-items: start; gap: 1rem; }
.p-quiet-page h1 { font-size: clamp(2rem, 4.6vw, 3.25rem); line-height: 1.05; font-weight: 600; letter-spacing: -0.025em; text-wrap: balance; }
.p-quiet-page .when { color: var(--muted); margin-top: 0.4rem; }
.p-quiet-page .keys { display: flex; flex-wrap: wrap; align-items: end; gap: 1.25rem clamp(1.5rem, 3.4vw, 3.25rem); margin: 1.75rem 0 1.5rem; }
.p-quiet-page .keys div { display: grid; }
.p-quiet-page .keys dt { color: var(--muted); font-size: 15px; }
.p-quiet-page .keys dd { font-size: 1.5rem; line-height: 1.2; font-weight: 500; }
.p-quiet-page .keys .big dd { font-size: clamp(2rem, 3.6vw, 2.75rem); line-height: 1.05; font-weight: 600; letter-spacing: -0.02em; }
.p-quiet-page .keys small { font-size: 0.6em; font-weight: 500; color: var(--muted); letter-spacing: 0; }
.p-quiet-page .stage { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem; }
.p-quiet-page .stage .map { border-radius: 14px; overflow: hidden; }
.p-quiet-page .cols { display: grid; gap: 2.5rem clamp(2rem, 4vw, 4rem); margin-top: 2.5rem; }
.p-quiet-page .col { display: grid; gap: 2.5rem; align-content: start; }
.p-quiet-page h2 { font-size: 1.25rem; font-weight: 600; margin-bottom: 0.6rem; letter-spacing: -0.01em; }
.p-quiet-page .foot { margin-top: 3rem; padding-top: 2rem; border-top: 1px solid var(--line); }
.p-quiet-page .foot .links { margin-top: 2rem; }
@media (min-width: 960px) {
	.p-quiet-page .stage.has-map { grid-template-columns: minmax(0, 1fr) minmax(300px, 30%); }
	.p-quiet-page .cols { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
}
@media (max-width: 560px) {
	.p-quiet-page .keys { display: grid; grid-template-columns: repeat(3, minmax(0, auto)); gap: 1rem 0.75rem; justify-content: space-between; }
	.p-quiet-page .keys dd { font-size: 1.25rem; }
	.p-quiet-page .keys .big dd { font-size: 1.75rem; }
}`,
	render(app, a) {
		const w = a.whole;
		const run = a.sport === 'Run';
		const big = a.has.gps
			? [
					['Distance', F.one(w.dist), 'km'],
					['Time', F.clock(w.sec), ''],
					['Climbing', F.int(w.gain), 'm']
				]
			: [
					['Time', F.clock(w.sec), ''],
					['Normalized power', F.int(w.np), 'W'],
					['Load', F.int(a.load), '']
				];
		const rest = [
			...(run ? [['Pace', F.pace(w.pace), '/km']] : []),
			...(a.has.power
				? [
						['Average power', F.int(w.avgPower), 'W'],
						...(a.has.gps ? [['Normalized', F.int(w.np), 'W']] : [])
					]
				: []),
			['Heart rate', F.int(w.avgHr), 'bpm'],
			['Highest', F.int(w.maxHr), 'bpm'],
			...(a.has.gps ? [['Load', F.int(a.load), '']] : [])
		];
		const cell =
			(cls) =>
			([k, v, u]) =>
				`<div class="${cls}"><dt>${k}</dt><dd>${v}<small> ${u}</small></dd></div>`;
		app.innerHTML = `
			<header><div><h1>${a.title}</h1><p class="when">${a.when}, ${a.time}</p></div>${T.walk()}</header>
			<dl class="keys">${big.map(cell('big')).join('')}${rest.map(cell('')).join('')}</dl>
			<div class="stage ${a.has.gps ? 'has-map' : ''}"><div class="chart"></div><div class="map"></div></div>
			<div class="cols">
				<div class="col"><section class="parts"><h2>${a.partWord}</h2></section>
				<section class="best"><h2>Best efforts, beside your last six weeks</h2></section></div>
				<div class="col"><section class="feel-box"></section>
				<section class="zone-box"><h2>${a.has.power ? 'Time in power zones' : 'Time in heart rate zones'}</h2></section></div>
			</div>
			<section class="foot"><h2>All numbers</h2>${T.numbers()}${T.links()}</section>`;
		const chart = T.$('.chart', app);
		T.readout(chart, ['power', 'speed', 'hr', 'ele']);
		T.chart(chart, {
			height: 330,
			lanes: [
				{ k: T.main(), h: 2, behind: a.has.gps ? 'ele' : null, goal: true },
				{ k: 'hr', h: 1, type: 'line' }
			],
			pick: () => T.items(),
			label: 'Power and heart rate through the activity'
		});
		const map = T.$('.map', app);
		if (!T.map(map, { height: () => (innerWidth < 960 ? 260 : 374), color: 'grade' })) map.remove();
		T.rows(T.$('.parts', app));
		T.feel(T.$('.feel-box', app));
		T.zones(T.$('.zone-box', app));
		if (!T.efforts(T.$('.best', app))) T.$('.best', app).remove();
	}
});
