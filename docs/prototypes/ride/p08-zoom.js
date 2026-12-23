// SPDX-License-Identifier: Apache-2.0
// 8. Zoom: one number or nine, on one slider. Tap a tile to make it the big one. Each control
// sits in the tile it changes.
(() => {
	const STEPS = [1, 2, 4, 6, 8];
	let zoom = 2;
	const order = {};
	const TILES = {
		power: ['Power', '#cfdfff', (x) => x.power, 'W'],
		target: ['Target', '#dcd6ff', (x) => x.target, 'W'],
		left: ['Time left', '#ffe07d', (x) => x.left, ''],
		hr: ['Heart', '#ffcdcb', (x) => x.hr, ''],
		cad: ['Cadence', '#bfebd5', (x) => x.cad, ''],
		next: ['Next', '#ffd3a8', (x) => x.next.replace(' W', ''), ''],
		avg: ['This step, average', '#cdeaf5', (x) => x.partAvg, 'W'],
		go: ['To go', '#e4e7ec', (x) => x.allLeft, ''],
		grade: ['Gradient', '#ffd3a8', (x) => x.grade, '%'],
		top: ['To the top', '#ffe07d', (x) => x.left, 'km'],
		gear: ['Gear', '#dcd6ff', (x) => x.gear, ''],
		up: ['Still to climb', '#e4e7ec', (x) => x.upLeft, 'm'],
		kmh: ['Speed', '#ffe07d', () => F.int(R.v.kmh), 'km/h'],
		map: ['', '#dce6d1', () => '', ''],
		km: ['Distance', '#dcd6ff', (x) => x.km, 'km'],
		time: ['Time', '#e4e7ec', (x) => x.t, '']
	};
	const SETS = {
		workout: ['power', 'left', 'target', 'hr', 'cad', 'next', 'avg', 'go'],
		climb: ['power', 'top', 'grade', 'gear', 'hr', 'cad', 'up', 'time'],
		outside: ['kmh', 'map', 'power', 'hr', 'km', 'grade', 'cad', 'time']
	};
	K.proto({
		id: 'zoom',
		name: 'Zoom',
		css: `
#app { --font: 'Archivo'; --bg: #fff; --ink: #121a2b; --muted: #3f4960; --go: #121a2b; --go-ink: #fff; --r: 0px; --nav: #fff; --nav-on: #121a2b; }
.ride8 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
.tiles { display: grid; }
.tile { position: relative; container-type: size; background: var(--c); overflow: hidden; }
.tile .hit { position: absolute; inset: 0; width: 100%; height: 100%; display: grid; place-items: center; }
.tile .hit:focus-visible { outline-offset: -6px; }
.tile label, .tile .l { position: absolute; left: 14px; top: 10px; font-size: 17px; line-height: 1.2; font-weight: 550; text-align: left; }
.tile b { position: relative; font-weight: 750; letter-spacing: -0.05em; line-height: 0.8; font-size: min(calc(136cqw / var(--n)), 58cqh); padding-top: 0.12em; white-space: nowrap; }
.tile .fill { position: absolute; inset: 0 auto 0 0; background: rgb(18 26 43 / 0.09); }
.tile .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; background: rgb(18 26 43 / 0.12); } .tile .bar i { position: absolute; inset: 0 auto 0 0; background: #2458d8; } .tile .bar u { position: absolute; top: -5px; bottom: 0; width: 5px; margin-left: -2.500px; background: var(--ink); }
.tile[data-feel='under'] { background: #2458d8; color: #fff; } .tile[data-feel='over'] { background: #c43f10; color: #fff; } .tile[data-feel='under'] .bar i, .tile[data-feel='over'] .bar i { background: #fff; } .tile[data-feel='under'] .bar u, .tile[data-feel='over'] .bar u { background: #fff; }
.tile .pm { position: absolute; right: 8px; top: 8px; bottom: 8px; display: grid; gap: 8px; align-content: center; } .tile .pm button { width: 52px; height: min(52px, 40cqh); border-radius: 14px; background: rgb(255 255 255 / 0.75); display: grid; place-items: center; font-size: 15px; font-weight: 650; } .tile .pm button:active { background: #fff; }
.tile:has(.pm) b { margin-right: 52px; font-size: min(calc((140cqw - 90px) / var(--n)), 58cqh); }
.tile canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.bar8 { background: #121a2b; color: #fff; display: grid; grid-template-columns: 1fr 1.6fr 1fr; padding-bottom: env(safe-area-inset-bottom); }
.bar8 button { min-height: 76px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 19px; font-weight: 650; } .bar8 button:active { background: #26314a; } .bar8 button:disabled { opacity: 0.4; } .bar8 button:focus-visible { outline-color: #fff; outline-offset: -6px; }
.bar8 .main { background: #fff; color: #121a2b; font-size: 21px; } .bar8 .main:active { background: #dfe4ee; }
@media (min-width: 900px) { .tile .l { left: 24px; top: 18px; font-size: 23px; } .tile .pm { right: 16px; } .tile .pm button { width: 64px; height: min(64px, 38cqh); font-size: 17px; } .bar8 button { min-height: 84px; font-size: 22px; } }
@media (max-height: 480px) { .bar8 button { min-height: 54px; } .tile .l { font-size: 15px; top: 6px; } }
::view-transition-group(*) { animation-duration: 0.28s; animation-timing-function: cubic-bezier(0.3, 0.8, 0.2, 1); }
.start8 { height: 100%; display: grid; grid-template: 1.5fr 1fr auto / 1fr 1fr; }
.start8 button { display: flex; flex-direction: column; align-items: flex-start; position: relative; container-type: size; text-align: left; padding: 16px 18px; background: var(--c); overflow: hidden; }
.start8 button:first-child { grid-column: 1 / -1; }
.start8 button:active { filter: brightness(0.96); } .start8 button:focus-visible { outline-offset: -6px; }
.start8 b { position: relative; display: block; font-size: 30px; line-height: 1.05; font-weight: 750; letter-spacing: -0.03em; } .start8 span { position: relative; font-size: 17px; line-height: 1.35; font-weight: 500; }
.start8 em { position: absolute; left: 14px; bottom: 12px; font-style: normal; font-size: min(62cqw, 46cqh); line-height: 0.85; font-weight: 750; letter-spacing: -0.06em; } .start8 em small { font-size: 0.3em; letter-spacing: -0.02em; margin-left: 0.1em; }
.start8 .i { position: absolute; right: 16px; bottom: 16px; }
.start8 button:not(:first-child) b { font-size: 24px; }
.start8 button:not(:first-child) em { font-size: min(44cqw, 40cqh); }
.start8 .setup { grid-column: 1 / -1; container-type: normal; background: #121a2b; color: #fff; flex-direction: row; align-items: center; gap: 10px; min-height: 60px; padding: 0 18px; } .start8 .setup .i { position: static; }
@media (min-width: 900px) { .start8 { grid-template: 1fr 1fr auto / 1.5fr 1fr; } .start8 button:first-child { grid-column: 1; grid-row: 1 / 3; } .start8 button { padding: 36px 40px; } .start8 b { font-size: 60px; } .start8 button:not(:first-child) b { font-size: 40px; } .start8 span { font-size: 22px; } .start8 em { left: 34px; bottom: 32px; } .start8 .i { right: 36px; bottom: 36px; width: 56px; height: 56px; } .start8 .setup { min-height: 72px; padding: 0 40px; font-size: 19px; } .start8 .setup .i { width: 24px; height: 24px; } .start8 .setup span { font-size: 19px; } }
@media (max-height: 480px) { .start8 { grid-template: 1fr auto / 1.4fr 1fr 1fr; } .start8 button:first-child { grid-column: 1; } .start8 .setup { grid-column: 1 / -1; min-height: 48px; padding: 0 18px; } }
.fin { --panel: #fff; } .f-art { --art: #cfdfff; } .fin .go, .fin .quiet { border-radius: 0; }
`,
		start(root) {
			const C = { workout: '#cfdfff', climb: '#ffd3a8', outside: '#bfebd5' };
			root.innerHTML = `<div class="start8">${R.menu.map((m) => `<button style="--c:${C[m.id]}" data-do="begin-${m.id}" aria-label="Start ${m.name}, ${m.short}"><b>${m.name}</b><span>${m.line}</span><em>${m.big}<small>${m.unit}</small></em>${K.icon('play', 40)}</button>`).join('')}${K.setupButton()}</div>`;
			return {};
		},
		ride(root) {
			const { kind } = R.v;
			const list = (order[kind] ??= [...SETS[kind]]);
			root.innerHTML = `<div class="ride8"><div class="tiles"></div><div class="bar8"><button data-do="fewer">${K.icon('minus')}Fewer</button><button class="main" data-do="pause">${K.icon('pause')}Pause</button><button data-do="more">${K.icon('plus')}More</button></div></div>`;
			const box = K.$('.tiles', root);
			const wide = () => box.clientWidth > box.clientHeight * 1.1;
			const areas = () => {
				const n = STEPS[zoom];
				const L = wide();
				return {
					1: ['"a"', '1fr', '1fr'],
					2: L ? ['"a b"', '1fr', '1fr 1fr'] : ['"a" "b"', '1fr 1fr', '1fr'],
					4: L
						? ['"a a b b" "c c d d"', '1.35fr 1fr', '1fr 1fr 1fr 1fr']
						: ['"a a" "b b" "c d"', '1.3fr 1.15fr 1fr', '1fr 1fr'],
					6: L
						? ['"a a b b" "c d e f"', '1.35fr 1fr', '1fr 1fr 1fr 1fr']
						: ['"a a" "b b" "c d" "e f"', '1.35fr 1.2fr 1fr 1fr', '1fr 1fr'],
					8: L
						? ['"a a b b" "a a b b" "c d e f" "c d g h"', '1fr 1fr 1fr 1fr', '1fr 1fr 1fr 1fr']
						: ['"a a" "b c" "d e" "f g" "h h"', '1.500fr 1fr 1fr 1fr 0.8fr', '1fr 1fr']
				}[n];
			};
			const extra = {
				target: `<div class="pm"><button data-do="harder" aria-label="Harder">${K.icon('plus')}</button><button data-do="easier" aria-label="Easier">${K.icon('minus')}</button></div>`,
				next: `<div class="pm"><button data-do="skip" aria-label="Skip to the next step">${K.icon('skip')}</button></div>`,
				gear: `<div class="pm"><button data-do="gear-up" aria-label="Harder gear">${K.icon('plus')}</button><button data-do="gear-down" aria-label="Easier gear">${K.icon('minus')}</button></div>`
			};
			let shape = '';
			function build() {
				const [a, rows, cols] = areas();
				box.style.gridTemplate = `none / none`;
				box.style.gridTemplateAreas = a;
				box.style.gridTemplateRows = rows;
				box.style.gridTemplateColumns = cols;
				box.innerHTML = list
					.slice(0, STEPS[zoom])
					.map((id, i) => {
						const [label, color] = TILES[id];
						return `<div class="tile" data-id="${id}" style="grid-area:${'abcdefgh'[i]};--c:${color};view-transition-name:t-${id}">${id === 'left' || id === 'top' ? '<div class="fill"></div>' : ''}${id === 'map' ? '<canvas aria-hidden="true"></canvas>' : ''}<button class="hit" data-tile="${id}" aria-label="${id === 'map' ? 'Make the map large' : `Make ${label.toLowerCase()} large`}"><span class="l">${label}</span><b></b></button>${extra[id] && zoom > 1 ? extra[id] : ''}${id === 'power' && R.v.target !== null ? '<div class="bar"><i></i><u></u></div>' : ''}</div>`;
					})
					.join('');
				shape = `${zoom}|${wide()}`;
				K.$('[data-do="fewer"]', root).disabled = zoom === 0;
				K.$('[data-do="more"]', root).disabled = zoom === STEPS.length - 1;
				write();
			}
			function write() {
				const x = K.values();
				for (const el of box.children) {
					const { id } = el.dataset;
					const text = String(TILES[id][2](x));
					const b = K.$('b', el);
					K.set(b, text);
					const thin = (text.match(/[:.,−%]/g) ?? []).length;
					el.style.setProperty('--n', Math.max(2.2, text.length - thin * 0.45).toFixed(2));
					let label = TILES[id][0];
					const unit = id === 'top' ? x.leftUnit : TILES[id][3];
					if (unit) label += `, ${unit}`;
					if (id === 'power' && R.v.feel) {
						el.dataset.feel = R.v.feel;
						if (R.v.feel !== 'on') label = `${Math.abs(R.v.off)} W ${R.v.feel}`;
					}
					if (id === 'next' && x.nextLen) label = `Next, ${x.nextLen}`;
					if (id === 'target' && R.s.bias !== 100) label = `Target at ${x.bias}`;
					K.set(K.$('.l', el), id === 'map' ? '' : label);
				}
			}
			const morph = (fn) => {
				if (!document.startViewTransition || K.calm()) return fn();
				document.startViewTransition(fn);
			};
			const to = (z) => {
				if (z < 0 || z >= STEPS.length || z === zoom) return true;
				zoom = z;
				morph(build);
				return true;
			};
			box.addEventListener('click', (event) => {
				const id = event.target.closest('[data-tile]')?.dataset.tile;
				if (!id || list[0] === id) return;
				const i = list.indexOf(id);
				[list[0], list[i]] = [list[i], list[0]];
				morph(build);
			});
			let turned = 0;
			box.addEventListener(
				'wheel',
				(event) => {
					event.preventDefault();
					if (performance.now() - turned < 350 || Math.abs(event.deltaY) < 4) return;
					turned = performance.now();
					to(zoom + (event.deltaY > 0 ? 1 : -1));
				},
				{ passive: false }
			);
			const fingers = new Map();
			let gap = 0;
			const spread = () => {
				const [a, b] = [...fingers.values()];
				return Math.hypot(a.x - b.x, a.y - b.y);
			};
			box.addEventListener('pointerdown', (e) => {
				fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
				if (fingers.size === 2) gap = spread();
			});
			box.addEventListener('pointermove', (e) => {
				if (!fingers.has(e.pointerId)) return;
				fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
				if (fingers.size !== 2) return;
				const now = spread();
				if (Math.abs(now - gap) > 70) {
					to(zoom + (now > gap ? -1 : 1));
					gap = now;
				}
			});
			for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
				box.addEventListener(type, (e) => fingers.delete(e.pointerId));
			box.style.touchAction = 'none';
			build();
			return {
				do: (what) => (what === 'fewer' ? to(zoom - 1) : what === 'more' ? to(zoom + 1) : false),
				key: (k) =>
					k === 'z'
						? to(Math.max(0, zoom - 1))
						: k === 'x'
							? to(Math.min(STEPS.length - 1, zoom + 1))
							: false,
				tick: write,
				frame() {
					if (shape !== `${zoom}|${wide()}`) build();
					const { v, e } = R;
					const fill = K.$('.fill', box);
					if (fill)
						fill.style.width = `${(kind === 'workout' ? R.clamp((e.x - v.part.from) / (v.part.to - v.part.from), 0, 1) : v.done) * 100}%`;
					const bar = K.$('.bar', box);
					if (bar) {
						bar.firstChild.style.width = `${R.clamp(e.power / 400, 0, 1) * 100}%`;
						bar.lastChild.style.left = `${R.clamp(e.target / 400, 0, 1) * 100}%`;
					}
					const map = K.$('[data-id="map"] canvas', box);
					if (map) K.map(map, { zoom: 110, line: 7 });
				}
			};
		},
		done: (root) => K.finish(root, { strip: { top: 40 } })
	});
})();
