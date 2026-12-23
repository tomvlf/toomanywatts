// SPDX-License-Identifier: Apache-2.0
// 1. Three numbers: the target as large as your own power, nothing that moves, dark on white.
K.proto({
	id: 'three-numbers',
	name: 'Three numbers',
	css: `
#app { --font: 'Figtree'; --bg: #fff; --ink: #101a22; --muted: #52606b; --go: #1557d6; --go-ink: #fff; --r: 14px; --nav-on: #1557d6; --soft: #eef2f5; }
.ride1 { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1.15fr) minmax(0, 1.25fr) minmax(0, 0.95fr) auto auto; }
.ride1 .head { display: flex; justify-content: space-between; padding: 12px 20px 0; font-size: 17px; line-height: 1.3; color: var(--muted); }
.ride1 .head b { color: var(--ink); font-weight: 650; }
.band { padding: 0 20px; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; align-items: center; column-gap: 20px; }
.band.top { transition: background 0.4s; margin-top: 10px; }
.band.top[data-feel='under'] { background: #d9e7ff; }
.band.top[data-feel='over'] { background: #ffdccb; }
.n span { display: block; font-size: 17px; line-height: 1.2; font-weight: 550; color: var(--muted); }
.n b { display: block; font-weight: 700; line-height: 0.98; letter-spacing: -0.045em; white-space: nowrap; font-size: min(22.500vw, 12dvh); margin-left: -0.035em; }
.n small { font-size: 0.32em; font-weight: 600; letter-spacing: 0; margin-left: 0.12em; }
.wide b { font-size: min(35vw, 19dvh); }
.low b { font-size: min(19vw, 9.6dvh); }
.band.top[data-feel='under'] .n:nth-child(2) b { color: #1557d6; }
.band.top[data-feel='over'] .n:nth-child(2) b { color: #b43c08; }
.ride1 .strip { height: 60px; margin: 0 20px; }
.ride1 .strip.map { height: 150px; margin: 0; }
.ride1 .strip canvas { width: 100%; height: 100%; }
.keys { display: grid; grid-template-columns: 1fr 1.5fr 1fr; gap: 10px; padding: 12px 20px calc(16px + env(safe-area-inset-bottom)); }
.keys button { min-height: 56px; border-radius: var(--r); background: var(--soft); display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 17px; font-weight: 650; }
.keys button:active { background: #dbe2e8; }
.keys .main { background: var(--go); color: #fff; font-size: 20px; min-height: 68px; }
.keys .main:active { background: #0f46b0; }
.keys .set { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1.5fr 1fr; gap: 10px; align-items: center; text-align: center; }
.keys .set p { font-size: 17px; line-height: 1.2; color: var(--muted); }
.keys .set p b { display: block; font-size: 22px; color: var(--ink); }
.no-back .keys { grid-template-columns: 1fr; }
@media (min-width: 900px) {
  .ride1 { grid-template: auto minmax(0, 1.25fr) minmax(0, 0.9fr) auto auto / minmax(0, 2.1fr) minmax(0, 1.25fr); }
  .ride1 .head { grid-column: 1 / -1; padding: 20px 48px 0; font-size: 20px; }
  .band { padding: 0 48px; }
  .band.top { margin: 16px 0 0; }
  .band .n span { font-size: 22px; }
  .n b { font-size: min(14.800vw, 31dvh); }
  .wide b { font-size: min(14.800vw, 31dvh); }
  .low { grid-column: 1; }
  .low b { font-size: min(10vw, 19dvh); }
  .ride1 .strip { grid-column: 1 / -1; height: 84px; margin: 0 48px; }
  .ride1 .strip.map { grid-column: 2; grid-row: 1 / 6; height: auto; margin: 0; }
  .with-map .wide { grid-column: 1; grid-row: 3; }
  .with-map .low { grid-row: 4; }
  .with-map .keys { grid-column: 1; grid-row: 5; }
  .with-map { grid-template: auto minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.8fr) auto / minmax(0, 1.5fr) minmax(0, 1fr); }
  .with-map .n b { font-size: min(11.500vw, 23dvh); }
  .with-map .head { grid-column: 1; }
  .ride1 .strip.map { grid-row: 1 / 6; }
  .with-map .low b { font-size: min(8vw, 14dvh); }
  .keys { grid-column: 1 / -1; padding: 20px 48px 28px; grid-template-columns: 1fr 1.6fr 1fr 2.6fr; }
  .keys .set { grid-column: auto; }
  .keys button { min-height: 72px; }
  .no-back .keys { grid-template-columns: 1.6fr 2.6fr; }
  .ride1 .aside { display: block; }
}
.aside { display: none; align-self: center; padding-right: 48px; }
.aside span { font-size: 22px; line-height: 1.2; color: var(--muted); font-weight: 550; }
.aside b { display: block; font-size: min(4.6vw, 9dvh); line-height: 1.1; font-weight: 700; letter-spacing: -0.03em; }
.aside b + b { color: var(--muted); }
@media (max-height: 480px) {
  .ride1 { grid-template: minmax(0, 1fr) minmax(0, 0.8fr) auto auto / minmax(0, 1.5fr) minmax(0, 1fr); }
  .ride1 .head, .ride1 .aside { display: none; }
  .band.top { margin: 0; }
  .n b { font-size: min(13vw, 34dvh); }
  .wide b { font-size: min(13vw, 34dvh); }
  .low { grid-column: 1 / -1; }
  .low b { font-size: min(9vw, 22dvh); }
  .ride1 .strip { grid-column: 1 / -1; height: 36px; margin: 0 20px; }
  .keys { grid-column: 1 / -1; grid-template-columns: 1fr 1.6fr 1fr 2.6fr; padding: 8px 20px; }
  .keys .set { grid-column: auto; }
  .keys button, .keys .main { min-height: 52px; }
  .no-back .keys { grid-template-columns: 1.6fr 2.6fr; }
  .ride1 .strip.map { grid-column: 2; grid-row: 1 / 5; height: auto; margin: 0; }
  .with-map { grid-template: minmax(0, 1fr) minmax(0, 0.9fr) minmax(0, 0.8fr) auto / minmax(0, 1.4fr) minmax(0, 1fr); }
  .with-map .n b { font-size: min(10vw, 23dvh); }
  .with-map .wide, .with-map .low, .with-map .keys { grid-column: 1; }
  .with-map .keys { grid-template-columns: 1fr; }
}
.start1 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
.start1 .list { display: grid; grid-auto-rows: minmax(0, 1fr); padding: 0 20px; }
.start1 label { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 34%; align-items: center; gap: 16px; border-bottom: 2px solid #e4e9ed; cursor: pointer; }
.start1 input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; cursor: pointer; }
.start1 label b { display: block; font-size: clamp(28px, 7.6vw, 34px); line-height: 1.08; font-weight: 700; letter-spacing: -0.025em; }
.start1 label span { font-size: 17px; line-height: 1.35; color: var(--muted); }
.start1 canvas { width: 100%; height: min(84px, 70%); opacity: 0.35; }
.start1 label:has(:checked) canvas { opacity: 1; }
.start1 label:has(:checked) b { color: var(--go); }
.start1 label:has(:focus-visible) { outline: 3px solid var(--go); outline-offset: -3px; }
.start1 .foot { padding: 8px 20px 16px; display: grid; gap: 8px; }
.start1 .foot .go { min-height: 72px; font-size: 24px; }
.setup { min-height: 48px; display: flex; align-items: center; gap: 10px; font-size: 17px; color: var(--muted); }
@media (min-width: 900px) {
  .start1 .list { grid-template-columns: repeat(3, 1fr); grid-auto-rows: 1fr; padding: 48px 48px 0; gap: 48px; }
  .start1 label { grid-template: auto 1fr / 1fr; border-bottom: 6px solid #e4e9ed; align-items: start; }
  .start1 label:has(:checked) { border-color: var(--go); }
  .start1 label b { font-size: clamp(34px, 3.6vw, 56px); }
  .start1 label span { font-size: 20px; }
  .start1 canvas { height: 100%; min-height: 0; }
  .start1 .foot { grid-template-columns: 1fr minmax(280px, 30%); padding: 28px 48px 36px; align-items: center; }
}
@media (max-height: 480px) {
  .start1 .foot { grid-template-columns: 1fr 1fr; padding: 6px 20px; align-items: center; }
  .start1 .foot .go { min-height: 52px; }
  .start1 label b { font-size: 22px; } .start1 label span { font-size: 15px; }
}
.fin { --panel: #fff; }
`,
	start(root) {
		root.innerHTML = `<div class="start1">
			<div class="list" role="radiogroup" aria-label="Ride">${R.menu
				.map(
					(m, i) =>
						`<label><input type="radio" name="ride" value="${m.id}"${i ? '' : ' checked'}><div><b>${m.name}</b><span>${m.short}</span></div><canvas data-ride="${m.id}"></canvas></label>`
				)
				.join('')}</div>
			<div class="foot">${K.setupButton()}<button class="go" data-do="start">Start</button></div>
		</div>`;
		return {
			pick: () => K.$('input:checked', root).value,
			frame() {
				for (const el of K.$$('canvas', root))
					K.asRide(el.dataset.ride, () => {
						const { c, w, h } = K.fit(el);
						K.skyline(c, { x: 0, y: 4, w, h: h - 4, gap: 1 });
					});
			}
		};
	},
	ride(root) {
		const { kind } = R.v;
		const n = (label, key, unit = '') =>
			`<p class="n"><span>${label}</span><b><i data-v="${key}" style="font-style:normal"></i>${unit ? `<small>${unit}</small>` : ''}</b></p>`;
		const top = {
			workout: n('Target', 'target') + n('You', 'power'),
			climb: n('Gradient', 'grade') + n('Power', 'power'),
			outside: n('Speed', 'kmh') + n('Power', 'power')
		}[kind];
		const mid = {
			workout: n('Time left', 'left'),
			climb: `<p class="n"><span>To the top</span><b><i data-v="left" style="font-style:normal"></i><small data-v="leftUnit"></small></b></p>`,
			outside: n('Distance', 'km', 'km')
		}[kind];
		const keys = {
			workout: `<button data-do="back">${K.icon('back')}Back</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="skip">Skip${K.icon('skip')}</button>
				<div class="set"><button data-do="easier">Easier</button><p><b data-v="bias"></b>intensity</p><button data-do="harder">Harder</button></div>`,
			climb: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button><div class="set"><button data-do="gear-down">Easier</button><p><b data-v="gear"></b>gear</p><button data-do="gear-up">Harder</button></div>`,
			outside: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button>`
		}[kind];
		root.innerHTML = `<div class="ride1${kind === 'workout' ? '' : ' no-back'}${kind === 'outside' ? ' with-map' : ''}">
			<div class="head"><b data-v="name"></b><span data-v="total"></span></div>
			<div class="band top">${top}</div>
			<div class="band wide">${mid}</div>
			<div class="band low">${n('Cadence', 'cad')}${n('Heart', 'hr')}</div>
			${kind === 'outside' ? '' : `<div class="aside"><span>Next</span><b data-v="next"></b><b data-v="nextLen"></b></div>`}
			<div class="strip${kind === 'outside' ? ' map' : ''}"><canvas aria-hidden="true"></canvas></div>
			<div class="keys">${keys}</div>
		</div>`;
		const canvas = K.$('.strip canvas', root);
		const band = K.$('.band.top', root);
		return {
			tick() {
				const x = K.values();
				x.total = kind === 'workout' ? `${x.allLeft} to go` : x.t;
				K.fill(root, x);
				band.dataset.feel = R.v.feel ?? '';
			},
			frame() {
				if (kind === 'outside') K.map(canvas, { zoom: 105, line: 7 });
				else K.strip(canvas, { mark: '#101a22', top: 6 });
			}
		};
	},
	done: (root) => K.finish(root, { strip: { top: 40 } })
});
