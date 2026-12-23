// SPDX-License-Identifier: Apache-2.0
// 2. Level: the screen fills to your power, and the target is the line across it. Colour says how
// hard, height says how close; both read from the other side of the room.
(() => {
	K.proto({
		id: 'level',
		name: 'Level',
		css: `
#app { --font: 'Red Hat Display'; --bg: #e9f0f8; --ink: #14243a; --muted: #44566d; --go: #14243a; --go-ink: #fff; --r: 34px; --nav: #fff; --nav-ink: #5b6b7e; --nav-on: #14243a; --focus: #14243a; }
.tank { --deep: #1766bd; position: absolute; inset: 0; background: var(--pale); color: color-mix(in srgb, var(--deep) 45%, #050b14); transition: background 0.6s; }
.face { position: absolute; inset: 0; display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; padding: 18px 22px calc(18px + env(safe-area-inset-bottom)); }
.wet { background: var(--deep); color: #fff; transition: background 0.6s; }
.face .top { display: flex; justify-content: space-between; align-items: flex-start; }
.face span { display: block; font-size: 18px; line-height: 1.2; font-weight: 600; }
.face .top b { font-size: min(18vw, 11dvh); line-height: 1; font-weight: 800; letter-spacing: -0.03em; }
.face .top div + div { text-align: right; }
.face .top div + div b { font-size: min(9vw, 6dvh); line-height: 1.25; }
.face .mid { display: grid; place-content: center; text-align: center; }
.face .big { font-size: min(47vw, 30dvh); line-height: 0.86; font-weight: 900; letter-spacing: -0.055em; }
.face .hold { margin-top: 0.35em; font-size: min(9.500vw, 5.600dvh); line-height: 1.1; font-weight: 800; letter-spacing: -0.02em; }
.face .two { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.face .two b { font-size: min(11vw, 6.400dvh); line-height: 1.05; font-weight: 800; letter-spacing: -0.03em; }
.face .two p:nth-child(2) { text-align: center; } .face .two p:nth-child(3) { text-align: right; }
.face .pad { height: 72px; }
.mark { position: absolute; left: 0; right: 0; top: 47%; height: 0; border-top: 4px dashed; opacity: 0.9; pointer-events: none; }
.over { position: absolute; left: 22px; right: 22px; bottom: calc(18px + env(safe-area-inset-bottom)); height: 72px; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.over button { border-radius: 36px; background: rgb(255 255 255 / 0.94); color: #14243a; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 18px; font-weight: 700; }
.over button:active { background: #fff; }
.over .main { grid-column: span 2; font-size: 21px; }
@media (min-width: 900px) {
  .face, .over { padding-inline: 34px; }
  .over { left: 56px; right: 56px; width: min(900px, 100% - 112px); margin: auto; padding: 0; }
  .face { padding: 32px 56px 28px; }
  .face span { font-size: 22px; }
  .face .top b { font-size: min(11vw, 17dvh); } .face .top div + div b { font-size: min(6vw, 9dvh); line-height: 1.15; }
  .face .big { font-size: min(30vw, 46dvh); }
  .face .hold { font-size: min(4.500vw, 7dvh); }
  .face .two { position: absolute; inset: auto 56px 150px; margin: 0; grid-template-columns: 1fr 1fr; pointer-events: none; }
  .face .two b { font-size: min(8vw, 13dvh); } .face .two p:nth-child(2) { text-align: right; } .face .two p:nth-child(3) { display: none; }
}
@media (max-height: 480px) {
  .face { padding: 10px 24px; } .face .top b { font-size: 21dvh; } .face .top div + div b { font-size: 12dvh; }
  .face .mid { position: absolute; inset: 0 0 64px; } .face .big { font-size: 52dvh; } .face .hold { font-size: 11dvh; margin-top: 0.1em; }
  .face .two { position: absolute; inset: auto 24px 74px; margin: 0; grid-template-columns: 1fr 1fr; } .face .two b { font-size: 15dvh; } .face .two p:nth-child(2) { text-align: right; } .face .two p:nth-child(3) { display: none; }
  .over { height: 54px; bottom: 10px; }
}
.start2 { height: 100%; display: flex; flex-direction: column; }
.start2 .go2 { position: relative; flex: 1; display: grid; align-content: space-between; text-align: left; padding: 18px 22px; color: #fff; background: var(--c); overflow: hidden; }
.start2 .go2 canvas { position: absolute; inset: auto 0 0; width: 100%; height: 62%; opacity: 0.22; }
.start2 .go2 b { position: relative; font-size: clamp(24px, 6.600vw, 34px); line-height: 1.05; font-weight: 800; letter-spacing: -0.02em; }
.start2 .go2 span { position: relative; display: block; margin-top: 3px; font-size: 17px; line-height: 1.3; font-weight: 500; }
.start2 .go2 em { position: relative; font-style: normal; display: flex; justify-content: space-between; align-items: flex-end; font-size: clamp(56px, 18vw, 84px); line-height: 0.85; font-weight: 900; letter-spacing: -0.05em; }
.start2 .go2 small { font-size: 0.4em; letter-spacing: -0.01em; margin-left: 0.15em; }
.start2 .go2 .play { width: 64px; height: 64px; border-radius: 32px; background: #fff; color: var(--c); display: grid; place-items: center; }
.start2 .go2:focus-visible { outline: 4px solid #fff; outline-offset: -8px; }
.setup { min-height: 60px; width: 100%; padding: 0 22px; display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 600; background: #fff; }
@media (min-width: 900px) {
  .start2 { display: grid; grid-template: 1fr auto / repeat(3, 1fr); }
  .start2 .go2 { padding: 40px; } .start2 .go2 b { font-size: clamp(32px, 3.400vw, 54px); } .start2 .go2 span { font-size: 20px; }
  .start2 .go2 em { font-size: clamp(72px, 8vw, 150px); } .start2 .go2 .play { width: 96px; height: 96px; border-radius: 48px; } .start2 .go2 canvas { height: 55%; }
  .setup { grid-column: 1 / -1; min-height: 72px; padding: 0 40px; font-size: 19px; }
}
@media (max-height: 480px) { .start2 { display: grid; grid-template: 1fr auto / repeat(3, 1fr); } .setup { grid-column: 1 / -1; min-height: 48px; } .start2 .go2 em { font-size: 48px; } .start2 .go2 .play { width: 52px; height: 52px; } }
.f-art { --art: #1766bd; }
.fin { --panel: #fff; }
`,
		start(root) {
			const C = { workout: '#c04a10', climb: '#a81733', outside: '#1f7a4b' };
			root.innerHTML = `<div class="start2">${R.menu
				.map(
					(m) =>
						`<button class="go2" style="--c:${C[m.id]}" data-do="begin-${m.id}" aria-label="Start ${m.name}, ${m.short}"><canvas data-ride="${m.id}"></canvas><p><b>${m.name}</b><span>${m.line}</span></p><em><span style="font:inherit;margin:0">${m.big}<small>${m.unit}</small></span><i class="play">${K.icon('play', 34)}</i></em></button>`
				)
				.join('')}${K.setupButton()}</div>`;
			return {
				frame() {
					for (const el of K.$$('canvas', root))
						K.asRide(el.dataset.ride, () => {
							const { c, w, h } = K.fit(el);
							K.skyline(c, { x: 0, y: 4, w, h: h - 4, gap: 2, fill: () => '#fff' });
						});
				}
			};
		},
		ride(root) {
			const { kind } = R.v;
			const w = kind === 'workout';
			const face = {
				workout: `<div class="top"><div><span>Time left</span><b data-v="left"></b></div><div><span>Next</span><b data-v="next"></b><span data-v="nextLen"></span></div></div>
					<div class="mid"><b class="big" data-v="power"></b><b class="hold" data-v="hold"></b></div>`,
				climb: `<div class="top"><div><span>Gradient</span><b data-v="gradeText"></b></div><div><span>To the top</span><b data-v="farText"></b><span data-v="upText"></span></div></div>
					<div class="mid"><b class="big" data-v="power"></b><b class="hold" data-v="watts"></b></div>`,
				outside: `<div class="top"><div><span>Gradient</span><b data-v="gradeText"></b></div><div><span>To go</span><b data-v="allLeft"></b><span data-v="t"></span></div></div>
					<div class="mid"><b class="big" data-v="kmh"></b><b class="hold" data-v="watts"></b></div>`
			}[kind];
			const low = `<div class="two"><p><span>Cadence</span><b data-v="cad"></b></p><p><span>Heart</span><b data-v="hr"></b></p><p><span>${kind === 'climb' ? 'Gear' : w ? 'To go' : 'Time'}</span><b data-v="${kind === 'climb' ? 'gear' : w ? 'allLeft' : 't'}"></b></p></div><div class="pad"></div>`;
			const keys = {
				workout: `<button data-do="easier" aria-label="Easier">${K.icon('minus', 28)}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="harder" aria-label="Harder">${K.icon('plus', 28)}</button><button data-do="skip" aria-label="Skip">${K.icon('skip', 28)}</button>`,
				climb: `<button data-do="gear-down" aria-label="Easier gear">${K.icon('minus', 28)}</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="gear-up" aria-label="Harder gear">${K.icon('plus', 28)}</button>`,
				outside: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button>`
			}[kind];
			root.innerHTML = `<div class="tank"><div class="face">${face}${low}</div><div class="face wet" aria-hidden="true">${face}${low}</div>${w ? '<div class="mark"></div>' : ''}<div class="over">${keys}</div></div>`;
			const tank = K.$('.tank', root);
			const wet = K.$('.wet', root);
			const mark = K.$('.mark', root);
			let clock = 0;
			let y = null;
			let tilt = 0;
			return {
				tick() {
					const x = K.values();
					const { v } = R;
					x.hold = w ? (R.s.bias === 100 ? `Hold ${x.target}` : `Hold ${x.target}, ${x.bias}`) : '';
					x.gradeText = `${x.grade}%`;
					x.farText = `${x.left} ${x.leftUnit}`;
					x.upText = `${x.upLeft} m up`;
					x.watts = kind === 'climb' ? 'watts' : `${x.power} W`;
					if (kind === 'outside') x.kmh = F.int(v.kmh);
					K.fill(root, x);
					const [deep, pale] = K.mood();
					tank.style.setProperty('--deep', deep);
					tank.style.setProperty('--pale', pale);
				},
				frame(dt) {
					clock += dt;
					const { e, v } = R;
					const W = root.clientWidth;
					const H = root.clientHeight;
					// Ten percent off target moves the level a tenth of the screen.
					const goal = w ? 0.47 - (e.ratio - 1) * 1.05 : 0.96 - v.done * 0.9;
					y = y === null ? goal : y + (goal - y) * Math.min(1, dt * 3);
					const lean = w ? 0 : (e.grade / 100) * Math.min(1.7, 900 / W);
					tilt += (lean - tilt) * Math.min(1, dt * 2 + (dt ? 0 : 1));
					const top = R.clamp(y, 0.05, 0.95) * H;
					const wave = K.calm() || R.s.paused ? 0 : 3.5;
					const pts = [];
					for (let i = 0; i <= 36; i++) {
						const x = (i / 36) * W;
						const yy =
							top -
							(x - W / 2) * tilt +
							Math.sin(x / 70 + clock * 1.7) * wave +
							Math.sin(x / 31 - clock * 2.3) * wave * 0.4;
						pts.push(`${x.toFixed(1)}px ${yy.toFixed(1)}px`);
					}
					wet.style.clipPath = `polygon(${pts.join(',')},${W}px ${H}px,0 ${H}px)`;
					if (mark)
						mark.style.borderColor =
							v.feel === 'under' ? 'currentColor' : v.feel === 'over' ? '#fff' : 'transparent';
				}
			};
		},
		done: (root) =>
			K.finish(root, {
				zones: K.DEEP,
				steeps: K.ROAD,
				strip: { fill: () => 'rgb(255 255 255 / 0.9)', top: 60 }
			})
	});
})();
