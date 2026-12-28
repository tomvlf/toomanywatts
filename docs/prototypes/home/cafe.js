// SPDX-License-Identifier: Apache-2.0
// Prototype 15: lays today's paper, the coffee, the last ride, the ticket and the stamp card on the table.
{
	const { $, hm, n1 } = H;
	const { fill, line } = D;
	const INK = '#35172b';
	const PRINT = '#d43d5c';
	/** The rider in the two inks of the paper. */
	const NEWS = {
		...D.KIT,
		skin: '#fde3e0',
		skinShade: '#f0a3ab',
		skinLine: PRINT,
		kit: PRINT,
		kitDark: INK,
		kitDeep: '#220d1b',
		ink: INK,
		vent: '#f9c3c6',
		white: '#fff4f2',
		red: '#fff4f2',
		redDark: '#e78a96',
		yellow: PRINT,
		hair: INK,
		tire: INK,
		rim: '#7a4a62',
		frame: '#fff4f2',
		frameDark: '#e9b9bd'
	};
	const rect = (x, y, w, h, color, more = '') =>
		`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${color}" ${more}/>`;

	/** The front page picture: the rider, and behind them today's effort as blocks. */
	const photo = () => {
		const svg = $('.photo');
		const [w, h] = [svg.clientWidth, svg.clientHeight];
		if (!w || h < 40) return;
		const phase = H.phase();
		const s = H.session() ?? H.days[3].s;
		let art = `<pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><circle cx="3" cy="3" r="1.500" fill="${PRINT}" opacity=".5"/></pattern>`;
		art += rect(0, 0, w, h, '#f4a7ae') + rect(0, 0, w, h, 'url(#dots)');
		art += `<circle cx="${n1(w * 0.72)}" cy="${n1(h * 0.42)}" r="${n1(h * 0.34)}" fill="#fde3e0"/>`;
		const base = h * 0.86;
		if (s && phase !== 'rest') {
			let x = 0;
			for (const [m, p] of s.steps) {
				const wide = (m / s.min) * w;
				const tall = ((p - 0.2) / 0.75) * h * 0.72;
				art += rect(x, base - tall, wide - 1.5, tall + 2, p > 0.76 ? PRINT : '#e8808d');
				x += wide;
			}
		}
		art += rect(0, base, w, h - base, INK);
		// The helmet just breaks out of the frame.
		const k = (h * 0.9) / { done: 205, rest: 215 }[phase] || (h * 0.9) / 192;
		const who =
			phase === 'rest'
				? D.hammock('#e8808d', NEWS, { trunk: INK, cloth: [PRINT, '#fff4f2'] })
				: s?.sport === 'run' && phase === 'train'
					? D.runner(NEWS)
					: D.rider(
							{ done: 'won', new: 'easy' }[phase] ?? (s?.effort === 'hard' ? 'climb' : 'steady'),
							NEWS
						);
		art += `<g transform="translate(${n1(w * 0.5 - 50 * k)} ${n1(base + 3 - 34 * k)}) scale(${n1(k * 1000) / 1000})">${who}</g>`;
		svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
		svg.innerHTML = art;
	};
	/** Cup and saucer from above. The fresher you are, the fuller the cup. */
	const coffee = () => {
		const full = H.clamp(0.78 + H.form.form / 60, 0.5, 0.9);
		return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="98" fill="#fdfdfb"/><circle cx="100" cy="100" r="90" fill="none" stroke="#d8352a" stroke-width="3"/><circle cx="100" cy="100" r="66" fill="#ecebe6"/><g transform="rotate(38 100 100)">${rect(150, 92, 34, 17, '#fdfdfb', 'rx="8.500"')}${rect(158, 97, 18, 7, '#ecebe6', 'rx="3.500"')}</g><circle cx="106" cy="109" r="58" fill="#083026" opacity=".18"/><circle cx="100" cy="100" r="58" fill="#fdfdfb"/><circle cx="100" cy="100" r="51" fill="#d9d5cc"/><circle cx="${n1(100 - (0.9 - full) * 8)}" cy="${n1(100 - (0.9 - full) * 8)}" r="${n1(55 * full)}" fill="#5b3221"/><circle cx="${n1(100 - (0.9 - full) * 8)}" cy="${n1(100 - (0.9 - full) * 8)}" r="${n1(55 * full - 4)}" fill="#8a4f2e"/><path d="M100 128C86 116 78 106 80 94C82 84 94 84 100 93C106 84 118 84 120 94C122 106 114 116 100 128z" fill="#f3d9b8"/></svg>`;
	};
	/** The last ride on a scrap of map. */
	const map = () =>
		`<svg viewBox="0 0 200 160" aria-hidden="true">${rect(-90, -120, 380, 400, '#cfe6b4')}${fill('M-90 122C-10 96 34 132 84 118S170 128 290 88V300H-90z', '#b5d998')}${line('M-90 20C0 60 40 18 92 40S190 26 290 66', '#8fcbdc', 9)}${line('M22 -130L58 60L10 290M156 -130L136 70L184 290M-90 90L290 72', '#fff', 5)}<svg x="22" y="24" width="156" height="112" viewBox="20 14 316 160"><path d="M40 150C70 140 62 108 92 104S120 128 146 112 150 66 182 58s44 26 66 14 26-42 54-36 18 40 2 58-42 14-52 34-32 30-60 22-34-20-62-10-40 22-66 16-28-8-24-10z" fill="none" stroke="#d8352a" stroke-width="11" stroke-linejoin="round"/><circle cx="40" cy="150" r="16" fill="#d8352a"/></svg></svg>`;
	/** Lays everything out for the room there is. */
	const lay = () => {
		const pic = $('.pic');
		const [w, h] = [pic.clientWidth, pic.clientHeight];
		const wide = innerWidth >= 900;
		const low = wide ? h : $('.card').offsetTop;
		const set = (sel, css) => $(sel) && Object.assign($(sel).style, css);
		const px = (v) => `${n1(v)}px`;
		const known = H.known;
		const week = $('.stamps')?.offsetHeight ?? 0;
		if (wide) {
			// Paper on the left; beside it the photo, coffee and ticket, then the week and the buttons.
			const paper = Math.min(w * 0.45, 560);
			const x = paper + 104;
			const room = w - x - 56;
			const card = $('.card').offsetHeight;
			const top = h - 44 - card - week - 26;
			set('.paper', { width: px(paper), height: px(h - 76) });
			set('.stamps', { left: px(x), width: px(room), top: px(top) });
			set('.coffee', { top: px(34), left: px(x + room - 246) });
			set('.photo-last', { top: px(48), left: px(x + 2), width: px(room - 282) });
			set('.photo-last i', { height: px(Math.min(300, top - 180)) });
			set('.ticket', { top: px(Math.max(318, top - 170)), left: px(x + room - 262) });
			set('.card', { left: px(x), width: px(room) });
		} else {
			const small = low < 560;
			const top = low - week - 14;
			for (const sel of ['.paper', '.stamps', '.card', '.photo-last'])
				set(sel, { width: '', left: '' });
			set('.photo-last i', { height: '' });
			set('.columns', { display: small ? 'none' : '' });
			set('.stamps', { top: px(top) });
			set('.photo-last', { top: px(top - 122), display: small ? 'none' : '' });
			set('.ticket', { top: px(top - (small ? 80 : 88)), left: small ? '1rem' : '' });
			set('.coffee', { top: px(top - (small ? 186 : 206)), left: '' });
			set('.paper', { height: px(known ? top - (small ? 62 : 122) : Math.min(low - 40, 460)) });
		}
		// Light from the window lies across the table.
		$('.pic > svg').setAttribute('viewBox', `0 0 ${w} ${h}`);
		const lean = h * 0.55;
		const beam = (from, wide) =>
			fill(`M${n1(from)} 0h${n1(wide)}l${n1(-lean)} ${h}h${n1(-wide)}z`, '#2b7d63');
		const pane = wide ? 300 : 150;
		$('.pic > svg').innerHTML = Array.from({ length: 6 }, (_, i) =>
			beam(pane * 0.7 + i * pane * 1.45, pane * (i % 2 ? 0.5 : 1))
		).join('');
		photo();
	};
	H.draw(() => {
		const t = S.today();
		const w = H.week();
		const d = H.days[H.T];
		$('#main').innerHTML =
			`<section class="pic"><svg aria-hidden="true"></svg><article class="paper"><p class="mast" aria-hidden="true">Too Many Watts</p><p class="date">${d.name} ${d.date} ${d.month}</p><h1>${t.title}</h1><p class="sub">${t.line}</p><svg class="photo" aria-hidden="true"></svg><div class="columns"></div></article>${
				H.known
					? `<button type="button" class="photo-last" data-last aria-label="${H.last.word}: ${H.last.title}, ${H.last.km} km"><i>${map()}</i>${H.last.km} km</button><button type="button" class="ticket" data-go="Coach"><b>${H.goal.days} days</b>${H.goal.name}</button><button type="button" class="coffee" data-form>${coffee()}<span>${H.form.word}</span></button><div class="stamps"><button type="button" class="head" data-go="Calendar"><b>This week</b><span>${hm(w.done)} of ${hm(w.plan)}</span></button><div class="week">${S.week()}</div></div>`
					: ''
			}</section><section class="card"><div class="act">${t.act}</div>${H.known ? '' : S.rows()}</section>`;
		lay();
	});
	S.fit($('#main'), lay);
}
