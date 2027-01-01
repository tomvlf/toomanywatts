// SPDX-License-Identifier: Apache-2.0
// The page around the pictures of swimming and rowing: draws every picture from the same code as the
// prototype, and opens Home with the day that you tap.
{
	const $ = (selector) => document.querySelector(selector);
	const svg = (w, h, art, more = '') =>
		`<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" ${more}>${art}</svg>`;
	const HARD = [
		[12, 0.55],
		[10, 0.92],
		[5, 0.5],
		[10, 0.92],
		[5, 0.5],
		[10, 0.92],
		[8, 0.48]
	];
	const SWIM = [
		[11, 0.55],
		[7, 0.92],
		[3, 0.5],
		[7, 0.92],
		[3, 0.5],
		[7, 0.92],
		[3, 0.5],
		[7, 0.92],
		[7, 0.48]
	];
	const EASY = [
		[6, 0.52],
		[31, 0.66],
		[5, 0.48]
	];

	const TEMPO = [
		[9, 0.55],
		...[1, 2, 3, 4, 5].flatMap((i) => [[5.8, 0.82], ...(i < 5 ? [[1.6, 0.5]] : [])]),
		[6, 0.48]
	];
	const TEMPOROW = [
		[10, 0.55],
		[12, 0.82],
		[4, 0.5],
		[12, 0.82],
		[4, 0.5],
		[12, 0.82],
		[6, 0.48]
	];

	/* ---- Home: the days to choose from ---- */
	const DAYS = [
		{ name: 'Easy swim', kind: 'swim', steps: EASY, stage: '#8fdfe0' },
		{ name: 'Medium swim', kind: 'swimmedium', steps: TEMPO, stage: '#d3ec9c' },
		{ name: 'Hard swim', kind: 'swimhard', steps: SWIM, stage: '#ffb391' },
		{ name: 'Easy row', kind: 'row', steps: EASY, stage: '#c5e6bd' },
		{ name: 'Medium row', kind: 'rowmedium', steps: TEMPOROW, stage: '#d3ec9c' },
		{ name: 'Hard row', kind: 'rowhard', steps: HARD, stage: '#a9c0fa' },
		{ name: 'Swim done', kind: 'swimhard', steps: SWIM, stage: '#ffb391', done: true },
		{ name: 'Row done', kind: 'rowhard', steps: HARD, stage: '#a9c0fa', done: true },
		{ name: 'Not today, a swim', kind: 'swimhard', steps: SWIM, stage: '#ffb391', held: true },
		{ name: 'Not today, a row', kind: 'rowhard', steps: HARD, stage: '#a9c0fa', held: true },
		{ name: 'Swim after dark', kind: 'swim', steps: EASY, stage: '#8d93cf', dark: true },
		{ name: 'Row after dark', kind: 'row', steps: EASY, stage: '#8d93cf', dark: true }
	];
	let [day, page, size, who] = [2, '', 'phone', 'man'];
	const SCREENS = { phone: [390, 844], desk: [1392, 850] };
	const days = () => {
		const [w, h] = [300, 450];
		$('#days').innerHTML = DAYS.map((d, i) => {
			const a = WATER.picture(
				{ kind: d.kind, steps: d.steps, done: d.done, held: d.held, dark: d.dark, who, water: 0.5 },
				{ w, h, wide: false, card: h - 6, words: 10, sign: false, balloon: 0 }
			);
			return `<li><button type="button" class="day" data-day="${i}" aria-current="${!page && i === day}"><span>${svg(w, h, a.land)}${svg(w, h, a.rider)}${svg(w, h, a.front)}</span><b>${d.name}</b></button></li>`;
		}).join('');
	};
	/* ---- the other pages, each with a piece of its own picture ---- */
	const [TW, TH] = [300, 190];
	/** The Library: you on the long swell of a hard day. */
	const library = (sport) => {
		const s = 0.9;
		const f = { w: TW, h: TH, s, foot: 176, small: false };
		const y = (x) => 158 - 66 * P.clamp((x - 60) / 230, 0, 1) ** 1.25;
		const full = { ...f, y };
		return (
			WATERLIB.scene(sport, 'hard', full) +
			`<g transform="${WATERLIB.stand(sport, 'hard', full, 108).move}">${WATERLIB.rider(sport, 'hard', who)}</g>` +
			WATERLIB.over(sport, 'hard', full)
		);
	};
	/** The Time machine: today as the crest of a wave. */
	const time = (sport) =>
		WATERTIME.power(sport, {
			w: TW,
			h: TH,
			foot: 172,
			now: [
				[10, 62],
				[90, 92],
				[180, 124],
				[290, 138]
			],
			then: [
				[10, 74],
				[90, 107],
				[180, 137],
				[290, 150]
			]
		});
	/** The pool from above, with you in the middle lane. */
	const pool = () =>
		`<rect width="${TW}" height="${TH}" fill="#5cc4d0"/><rect y="50" width="${TW}" height="92" fill="#8ce5e7"/>` +
		[20, 96, 168]
			.map((y) => `<rect y="${y - 4}" width="${TW}" height="8" fill="#0d5a6c" opacity=".25"/>`)
			.join('') +
		[50, 142]
			.map((y) =>
				P.range(
					21,
					(i) =>
						`<rect x="${i * 15 - 4}" y="${y - 4}" width="12.500" height="8" rx="3" fill="${Math.floor(i / 4) % 2 ? '#f0533f' : '#fffaf0'}"/>`
				).join('')
			)
			.join('') +
		P.group(200, 96, 0.92, WATERPOSTERS.above(F.WHO[who]));
	/** The record of Train, with the lake on its label. */
	const record = () =>
		`<rect width="${TW}" height="${TH}" fill="#2a1634"/><g transform="translate(150 104)">${F.dot([0, 0], 150, '#170a1e')}${F.ring([0, 0], 118, 1, '#fff', 'opacity=".12"')}${F.ring([0, 0], 132, 1, '#fff', 'opacity=".12"')}${F.dot([0, 0], 88, '#fff6e8')}${WATERTRAIN.lake(44, 84, 1.24)}${F.dot([0, 0], 38, '#fff')}<path d="M-9 -14L16 0L-9 14z" fill="#2a1634"/></g>`;
	const PAGES = [
		['At the pool', 'pool', pool, '#8ce5e7'],
		['Library', 'swim/library-hard', () => library('swim'), '#ffd88c'],
		['Coach', 'swim/coach/open3', () => WATERTIME.thumb('open3', TW, TH), '#a9d4f0'],
		['Goals', 'swim/goal-fondo/open5', () => WATERTIME.thumb('open5', TW, TH), '#ffbf88'],
		['Time machine', 'swim/time-run-numbers', () => time('swim'), '#b5e6ee'],
		['Train', 'row/train', record, '#4a2a5a'],
		['Library', 'row/library-hard', () => library('row'), '#ffd88c'],
		['Coach', 'row/coach/row2000', () => WATERTIME.thumb('row2000', TW, TH), '#a7cdf3'],
		['Goals', 'row/goal-fondo/head', () => WATERTIME.thumb('head', TW, TH), '#ffdda0'],
		['Time machine', 'row/time-run-numbers', () => time('row'), '#ffd490']
	];
	const pages = () => {
		$('#pages').innerHTML = PAGES.map(
			([name, to, draw]) =>
				`<li><button type="button" class="day" data-page="${to}" aria-current="${page === to}"><span>${svg(TW, TH, draw())}</span><b>${name}</b></button></li>`
		).join('');
	};
	const open = () => {
		const d = DAYS[day];
		const q = new URLSearchParams({ as: d.kind, who, scheme: 'sage' });
		if (d.done) q.set('state', 'done');
		if (d.held) q.set('state', 'held');
		if (d.dark) q.set('hour', '19');
		const [sport, file, goal] = page.split('/');
		const to = new URLSearchParams({ sport, as: `${sport}hard`, who, ...(goal ? { goal } : {}) });
		const own = PAGES.find(([, name]) => name === page);
		$('#frame').src = !page
			? `home/18-on-the-water.html?${q}`
			: page === 'pool'
				? `home/19-at-the-pool.html?as=swimhard&set=2&who=${who}`
				: `home/app/${size}-${file}.html?${to}`;
		$('#frame').title = own ? own[0] : `Home: ${d.name}`;
		$('#try').style.background = own ? own[3] : d.stage;
		$('#two').classList.toggle('desk', size === 'desk');
		fit();
	};
	/** Makes the frame as large as its place allows. */
	const fit = () => {
		const [w, h] = SCREENS[size];
		const room = $('#fit').clientWidth - 20;
		const k = Math.min(1, room / w, size === 'phone' ? Math.max(0.55, (innerHeight - 130) / h) : 1);
		const frame = $('#frame');
		frame.style.cssText = `width:${w}px;height:${h}px;border-radius:${size === 'phone' ? 44 : 18}px;transform:scale(${k}) translateX(-50%);margin-top:${10 * k}px`;
		$('#fit').style.height = `${(h + 20) * k}px`;
	};

	/* ---- goals ---- */
	const GOALS = [
		['swim1500', '1,500 m', 'In the pool'],
		['open3', '3 km', 'Open water'],
		['open5', '5 km', 'Open water'],
		['row2000', '2,000 m', 'Race'],
		['head', 'Head race', '6 km'],
		['rowhalf', 'Half marathon', '21 km']
	];
	const goal = (w, h) =>
		GOALS.map(
			([name, title, line]) =>
				`<li class="goal" style="color:${WATERPOSTERS.INK[name]}">${svg(w, h, WATERPOSTERS.draw(name, w, h))}<div><b>${title}</b>${line}</div></li>`
		).join('');

	/* ---- you ---- */
	const rooms = () => {
		const labels = {
			hr: { x: 262, y: 262, w: 112, h: 58 },
			main: { x: 22, y: 342, w: 132, h: 58 },
			kg: { x: 262, y: 436, w: 112, h: 58 }
		};
		const words = {
			swim: ['1:45', 'per 100 m'],
			row: ['215 W', 'Threshold']
		};
		/** A box of the page as a part of the picture. */
		const box = ({ x, y, w }, [value, text]) =>
			`<div style="left:${(x / 390) * 100}%;top:${(y / 544) * 100}%;width:${(w / 390) * 100}%"><b>${value}</b>${text}</div>`;
		$('#rooms').innerHTML = ['swim', 'row']
			.flatMap((sport) => ['man', 'woman'].map((one) => [sport, one]))
			.map(
				([sport, one]) =>
					`<li class="room">${svg(390, 544, FRONTS.room(sport, { w: 390, h: 544, floor: 510, pane: { x: 195, y: 288, r: 188 }, who: one, kg: one === 'man' ? 72.6 : 61.4, full: 0.5, labels }))}${box(labels.hr, ['168', 'Threshold'])}${box(labels.main, words[sport])}${box(labels.kg, [one === 'man' ? '72.6 kg' : '61.4 kg', 'Weight'])}</li>`
			)
			.join('');
	};

	/* ---- the people ---- */
	const people = () => {
		const surface = '<path d="M-130 0H140" stroke="#2fb4c4" stroke-width="1.200"/>';
		const list = [
			...['easy', 'steady', 'fast'].map((p) => [
				{ easy: 'Gliding', steady: 'Pulling', fast: 'Sprinting' }[p],
				'-116 -50 240 116',
				(w) => surface + W.swimmer(p, w)
			]),
			[
				'Waiting',
				'-96 -62 240 190',
				(w) => '<path d="M-130 -18H150" stroke="#2fb4c4" stroke-width="1.200"/>' + W.swimWait(w)
			],
			...['catch', 'drive', 'finish', 'wait', 'won'].map((p) => [
				{
					wait: 'Waiting',
					catch: 'Blades in',
					drive: 'Legs push',
					finish: 'Hands at the ribs',
					won: 'Over the line'
				}[p],
				'-130 -142 300 212',
				(w) => W.rower(p, w)
			]),
			['Away from you', '-76 -40 152 84', (w) => AFT.swimmer(w)],
			['Away from you', '-150 -116 300 166', (w) => AFT.rower(w, 'catch')],
			['On the machine', '-104 -146 280 198', (w) => W.machine('drive', w)]
		];
		$('#people').innerHTML = list
			.flatMap(([name, view, draw], i) => {
				const one = i % 2 ? 'woman' : 'man';
				return `<li><svg viewBox="${view}" aria-hidden="true">${draw(one)}</svg><b>${name}</b></li>`;
			})
			.join('');
	};

	/* ---- small signs ---- */
	const signs = () => {
		$('#tiles').innerHTML = DAYS.slice(0, 6)
			.map(
				(d) =>
					`<li><span class="tile">${svg(48, 44, WATER.tile(d.kind, d.steps, 48, 44))}</span>${d.name}</li>`
			)
			.join('');
		$('#icons').innerHTML = ['swim', 'row']
			.map(
				(s) =>
					`<li class="sign"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${WATER.ICONS[s]}</svg>${{ swim: 'Swim', row: 'Row' }[s]}</li>`
			)
			.join('');
	};

	days();
	pages();
	$('#goals').innerHTML = goal(174, 140);
	$('#strips').innerHTML = goal(150, 480);
	rooms();
	people();
	signs();
	open();
	addEventListener('resize', fit);
	document.addEventListener('click', (e) => {
		const button = e.target.closest('button');
		if (!button) return;
		const { day: to, page: other, size: screen, who: person } = button.dataset;
		if (to) [day, page] = [Number(to), ''];
		if (other) page = other;
		if (screen) size = screen;
		if (person) who = person;
		for (const b of document.querySelectorAll('[data-size]'))
			b.setAttribute('aria-pressed', b.dataset.size === size);
		for (const b of document.querySelectorAll('[data-who]'))
			b.setAttribute('aria-pressed', b.dataset.who === who);
		if (person) {
			days();
			pages();
		}
		for (const b of document.querySelectorAll('[data-day]'))
			b.setAttribute('aria-current', !page && Number(b.dataset.day) === day);
		for (const b of document.querySelectorAll('[data-page]'))
			b.setAttribute('aria-current', b.dataset.page === page);
		open();
		if ((to || other) && innerWidth < 900) $('#try').scrollIntoView({ behavior: 'smooth' });
	});
}
