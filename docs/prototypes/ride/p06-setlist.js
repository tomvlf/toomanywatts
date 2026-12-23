// SPDX-License-Identifier: Apache-2.0
// 6. Setlist: the ride as a list you move down, like the words of a song. The line you are on is
// large and alive, what comes next is always readable below it.
(() => {
	K.proto({
		id: 'setlist',
		name: 'Setlist',
		css: `
#app { --font: 'Onest'; --bg: #f0f2fa; --ink: #191c33; --muted: #575c78; --go: #191c33; --go-ink: #fff; --r: 18px; --nav: #fff; --nav-on: #191c33; }
.ride6 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
.reel { position: relative; overflow: hidden; -webkit-mask: linear-gradient(transparent, #000 48px, #000 calc(100% - 40px), transparent); mask: linear-gradient(transparent, #000 48px, #000 calc(100% - 40px), transparent); }
.roll { position: absolute; inset: 0 0 auto; padding: 0 16px; transition: transform 0.6s cubic-bezier(0.3, 0.8, 0.2, 1); }
.line { position: relative; width: 100%; min-height: 64px; padding: 0 12px; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px; text-align: left; font-size: 30px; line-height: 1.1; font-weight: 750; letter-spacing: -0.03em; border-radius: 18px; }
.line span { font-weight: 550; font-size: 22px; letter-spacing: -0.01em; color: var(--muted); }
.line small { display: block; font-size: 16px; line-height: 1.3; font-weight: 500; letter-spacing: 0; color: var(--muted); }
.line.past { color: #5c617c; } .line.past span { color: #5c617c; }
.line.now { display: block; margin: 6px 0; padding: 18px 20px 20px; border-radius: 26px; color: #fff; background: var(--deep); overflow: hidden; }
.line.now::before { content: ''; position: absolute; inset: 0 auto 0 0; width: calc(var(--done) * 100%); background: rgb(0 0 0 / 0.16); }
.line.now > * { position: relative; }
.line.now .row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.line.now .row span { color: #fff; font-size: 25px; font-weight: 700; letter-spacing: -0.02em; }
.line.now .huge small { display: inline; color: inherit; font-size: 0.5em; font-weight: 700; letter-spacing: -0.02em; margin-left: 0.08em; }
.line.now .huge { font-size: min(25vw, 14dvh); line-height: 1; font-weight: 800; letter-spacing: -0.055em; margin-top: 4px; }
.line.now .huge b { font-weight: inherit; }
.line.now .huge b small { font-size: 0.3em; }
.line.now .huge.units { font-size: min(22vw, 13dvh); }
.line.now .huge i { font-style: normal; font-size: 0.55em; letter-spacing: -0.04em; font-weight: 750; }
.line .jump { padding: 10px 18px; border-radius: 22px; background: var(--ink); color: #fff; font-size: 17px; letter-spacing: 0; font-weight: 650; }
.foot6 { background: #fff; border-radius: 26px 26px 0 0; padding: 16px 20px calc(16px + env(safe-area-inset-bottom)); display: grid; gap: 14px; }
.foot6 dl { display: flex; justify-content: space-between; } .foot6 dl div { display: flex; flex-direction: column-reverse; }
.foot6 dt { font-size: 16px; line-height: 1.25; color: var(--muted); } .foot6 dd { font-size: 38px; line-height: 1; font-weight: 750; letter-spacing: -0.04em; }
.keys { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.keys button { min-height: 62px; border-radius: 20px; background: #eceef7; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 17px; font-weight: 650; }
.keys button:active { background: #dcdfed; }
.keys .main { grid-column: span 2; background: #191c33; color: #fff; font-size: 20px; }
@media (min-width: 900px) {
  .ride6 { grid-template: minmax(0, 1fr) / minmax(0, 1fr) 380px; }
  .roll { padding: 0 56px; } .line { min-height: 88px; font-size: 44px; } .line span { font-size: 32px; } .line small { font-size: 19px; }
  .line.now { padding: 28px 36px 32px; border-radius: 34px; } .line.now .row span { font-size: 38px; } .line.now .huge, .line.now .huge.units { font-size: min(15vw, 26dvh); }
  .foot6 { border-radius: 0; padding: 48px 40px 36px; align-content: space-between; } .foot6 dl { flex-direction: column; gap: 4dvh; } .foot6 dt { font-size: 21px; } .foot6 dd { font-size: min(6.600vw, 12dvh); }
  .keys { grid-auto-flow: row; grid-template-columns: 1fr 1fr; } .keys button { min-height: 72px; } .keys .main { grid-column: 1 / -1; min-height: 84px; font-size: 24px; }
}
@media (max-height: 480px) {
  .ride6 { grid-template: minmax(0, 1fr) / minmax(0, 1fr) 300px; } .line { min-height: 46px; font-size: 22px; } .line span { font-size: 17px; } .line small { display: none; } .line.now { padding: 10px 18px 12px; } .line.now .huge, .line.now .huge.units { font-size: 34dvh; margin: 0; }
  .foot6 { border-radius: 0; padding: 14px 18px; align-content: space-between; } .foot6 dd { font-size: 30px; } .keys { grid-auto-flow: row; grid-template-columns: repeat(3, 1fr); gap: 8px; } .keys button { min-height: 50px; } .keys .main { grid-column: 1 / -1; } .keys.few { grid-template-columns: 1fr 1fr; }
}
.start6 { height: 100%; display: flex; flex-direction: column; justify-content: flex-end; padding: 16px 16px 8px; gap: 4px; }
.start6 button.line { min-height: 0; flex: 1; max-height: 230px; padding: 0 20px; border-radius: 26px; font-size: clamp(34px, 9.500vw, 44px); }
.start6 button.line span { display: grid; place-items: center; width: 60px; height: 60px; border-radius: 30px; background: #fff; color: var(--ink); }
.start6 .line.first { background: var(--deep); color: #fff; } .start6 .line.first small { color: #fff; } 
.start6 .line small { margin-top: 6px; font-size: 18px; }
.setup { min-height: 56px; padding: 0 20px; display: flex; align-items: center; gap: 10px; font-size: 17px; color: var(--muted); }
@media (min-width: 900px) { .start6 { padding: 40px 56px 24px; justify-content: center; } .start6 button.line { padding: 0 44px; font-size: clamp(44px, 5vw, 84px); max-height: 260px; border-radius: 36px; } .start6 .line small { font-size: 24px; } .start6 button.line span { width: 88px; height: 88px; border-radius: 44px; } .setup { padding: 0 44px; font-size: 19px; } }
@media (max-height: 480px) { .start6 button.line { font-size: 26px; } .start6 .line small { font-size: 15px; margin: 0; } .start6 button.line span { width: 48px; height: 48px; } .setup { min-height: 44px; } }
.fin { --panel: #fff; } .f-art { --art: #f0f2fa; }
`,
		start(root) {
			root.innerHTML = `<div class="start6" style="--deep:${K.DEEP[5]}">${R.menu.map((m, i) => `<button class="line${i ? '' : ' first'}" data-do="begin-${m.id}" aria-label="Start ${m.name}, ${m.short}"><b style="font-weight:inherit">${m.name}<small>${m.short}</small></b><span>${K.icon('play', 30)}</span></button>`).join('')}${K.setupButton()}</div>`;
			return {};
		},
		ride(root) {
			const { kind } = R.v;
			const w = kind === 'workout';
			const d = (label, key) => `<div><dt>${label}</dt><dd data-v="${key}"></dd></div>`;
			const facts = {
				workout: d('Cadence', 'cad') + d('Heart', 'hr') + d('To go', 'allLeft'),
				climb: d('Cadence', 'cad') + d('Heart', 'hr') + d('Gear', 'gear'),
				outside: d('Power', 'power') + d('Heart', 'hr') + d('Time', 't')
			}[kind];
			const keys = {
				workout: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="easier">Easier</button><button data-do="harder">Harder</button>`,
				climb: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="gear-down">Easier</button><button data-do="gear-up">Harder</button>`,
				outside: `<button class="main" data-do="pause">${K.icon('pause')}Pause</button>`
			}[kind];
			root.innerHTML = `<div class="ride6"><div class="reel"><div class="roll"></div></div><div class="foot6"><dl>${facts}</dl><div class="keys few">${keys}</div></div></div>`;
			const reel = K.$('.reel', root);
			const roll = K.$('.roll', root);
			let drawn = '';
			let picked = -1;
			const title = (p) =>
				w ? `${R.askText(p)} W` : kind === 'climb' ? `${F.one(p.grade)}%` : p.name;
			const nowHtml = {
				workout: `<div class="row"><span data-v="lead"></span><span data-v="side"></span></div><div class="row huge"><b data-v="power"></b><i data-v="left"></i></div>`,
				climb: `<div class="row"><span data-v="lead"></span><span data-v="side"></span></div><div class="row huge units"><b><i style="font-size:1em;letter-spacing:inherit" data-v="grade"></i><small>%</small></b><i><i style="font-size:1em" data-v="part"></i><small data-v="partUnit"></small></i></div>`,
				outside: `<div class="row"><span data-v="lead"></span><span data-v="side"></span></div><div class="row huge units"><b><i style="font-size:1em;letter-spacing:inherit" data-v="kmhInt"></i><small>km/h</small></b><i><i style="font-size:1em" data-v="part"></i><small data-v="partUnit"></small></i></div>`
			}[kind];
			function draw(jump) {
				const { i } = R.v;
				const key = `${i}|${picked}|${R.s.bias}|${R.ride.total}`;
				if (key !== drawn) {
					const done = R.sum().parts;
					roll.innerHTML = R.ride.parts
						.map((p, k) =>
							k === i
								? `<div class="line now">${nowHtml}</div>`
								: `<button class="line${k < i ? ' past' : ''}" data-line="${k}"${w ? '' : ' disabled style="cursor:default"'}><b style="font-weight:inherit">${title(p)}${kind === 'outside' ? `<small>${F.one(p.grade).replace('-', '−')}%</small>` : ''}</b>${k === picked ? `<span class="jump">Start this</span>` : `<span>${k < i && done[k]?.sec ? `${done[k].avg} W` : R.length(p)}</span>`}</button>`
						)
						.join('');
					drawn = key;
				}
				const now = roll.children[i];
				const spot = reel.clientHeight * (innerWidth >= 900 ? 0.24 : 0.2);
				if (jump) roll.style.transition = 'none';
				roll.style.transform = `translateY(${Math.round(spot - now.offsetTop)}px)`;
				if (jump) {
					roll.getBoundingClientRect();
					roll.style.transition = '';
				}
				return now;
			}
			reel.addEventListener('click', (event) => {
				const el = event.target.closest('[data-line]');
				if (!el || !w) return;
				const k = Number(el.dataset.line);
				if (picked === k) {
					picked = -1;
					R.jump(k);
				} else {
					picked = k;
					screen.tick();
				}
			});
			let first = true;
			const screen = {
				tick() {
					const x = K.values();
					const { v } = R;
					const now = draw(first);
					first = false;
					x.kmhInt = F.int(v.kmh);
					if (w) {
						x.lead =
							v.feel === 'on'
								? `Hold ${x.target} W`
								: v.feel === 'under'
									? `${-v.off} W under ${x.target}`
									: `${v.off} W over ${x.target}`;
						x.side = R.s.bias === 100 ? 'left' : x.bias;
					} else {
						x.lead = kind === 'climb' ? `${x.power} W` : v.part.name;
						x.side = kind === 'climb' ? `${x.left} ${x.leftUnit} to go` : `${x.grade}%`;
					}
					K.fill(root, x);
					now.style.setProperty('--deep', K.mood()[0]);
				},
				frame() {
					const now = roll.children[R.v.i];
					const p = R.v.part;
					now?.style.setProperty(
						'--done',
						R.clamp((R.e.x - p.from) / (p.to - p.from), 0, 1).toFixed(4)
					);
				}
			};
			return screen;
		},
		done: (root) =>
			K.finish(root, {
				zones: K.DEEP,
				steeps: K.ROAD,
				strip: { top: 40, fill: (p) => K.hue(p, K.DEEP, K.ROAD) }
			})
	});
})();
