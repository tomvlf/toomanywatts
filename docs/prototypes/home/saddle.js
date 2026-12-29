// SPDX-License-Identifier: Apache-2.0
// Prototype 13: the road straight below you, the handlebar with your hands, and the computer on it.
// The bars are drawn in millimetres around the middle of the bar; y points at the rider.
{
	const { $, hm, n1 } = H;
	const { fill, line, limb, blob } = D;
	const K = D.KIT;
	const rect = (x, y, w, h, color, more = '') =>
		`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${color}" ${more}/>`;

	const kindOf = () => {
		const phase = H.phase();
		const s = H.session();
		if (phase === 'rest') return 'rest';
		if (phase === 'done' || !s) return phase === 'new' ? 'long' : 'hard';
		return s.sport === 'run' ? 'run' : s.effort === 'easy' && s.min >= 120 ? 'long' : s.effort;
	};
	/** The surface under the wheel, and where paint sticks: { art, mask }. */
	const surface = (kind, w, h, wide) => {
		const roll = D.dice(3);
		let art = '';
		let mask = '';
		if (kind === 'hard' || kind === 'medium') {
			// Cobbles in rows, each a little different.
			art += rect(0, 0, w, h, '#353a43');
			const high = wide ? 40 : 30;
			for (let y = -8, row = 0; y < h; y += high, row++)
				for (let x = -roll() * 40 - 6; x < w;) {
					const wideness = (wide ? 58 : 42) + roll() * (wide ? 24 : 18);
					const tone = ['#545b67', '#5b626e', '#4e5561', '#626975', '#59575c'][
						Math.floor(roll() * 5)
					];
					const [a, b] = [y + 1.5 + roll() * 2, high - 3.5 - roll() * 2];
					const shape = `x="${n1(x + 1.5)}" y="${n1(a)}" width="${n1(wideness - 3)}" height="${n1(b)}" rx="${wide ? 11 : 8.5}"`;
					art += `<rect ${shape} fill="${tone}"/><path d="M${n1(x + 11)} ${n1(a + 3.2)}h${n1(wideness - 24)}" stroke="#fff" stroke-opacity=".12" stroke-width="2.4" stroke-linecap="round"/>`;
					mask += `<rect ${shape} fill="#fff" opacity="${n1(0.92 + roll() * 0.1)}"/>`;
					x += wideness;
				}
		} else {
			const color = { easy: '#a8473a', long: '#555b66', run: '#b6523f', rest: '#47853a' }[kind];
			art += rect(0, 0, w, h, color);
			mask += rect(0, 0, w, h, '#fff');
			for (let i = 0; i < (wide ? 900 : 420); i++) {
				const [x, y, r] = [roll() * w, roll() * h, 0.8 + roll() * 1.7];
				art += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${roll() > 0.5 ? '#fff' : '#000'}" opacity=".13"/>`;
				if (i % 2)
					mask += `<circle cx="${n1(roll() * w)}" cy="${n1(roll() * h)}" r="${n1(r * 1.1)}" fill="#000" opacity=".75"/>`;
			}
			if (kind === 'run') for (const x of [0.06, 0.94]) art += rect(w * x - 3, 0, 6, h, '#fff');
			if (kind === 'rest')
				for (let i = 0; i < (wide ? 90 : 46); i++) {
					const [x, y] = [roll() * w, roll() * h];
					art +=
						[0, 72, 144, 216, 288]
							.map(
								(a) =>
									`<circle cx="${n1(x + 4.4 * Math.cos((a * Math.PI) / 180))}" cy="${n1(y + 4.4 * Math.sin((a * Math.PI) / 180))}" r="2.900" fill="#fff"/>`
							)
							.join('') + `<circle cx="${n1(x)}" cy="${n1(y)}" r="2.700" fill="#fbb13c"/>`;
				}
		}
		return { art, mask };
	};
	/** Grass beside the road on wide screens and on calm days. */
	const verge = (w, h, side, wideness) => {
		const roll = D.dice(side > 0 ? 21 : 22);
		const edge = side > 0 ? w - wideness : wideness;
		let d = `M${side > 0 ? w : 0} 0H${n1(edge)}`;
		for (let y = 0; y <= h; y += 14) d += `L${n1(edge + (roll() - 0.5) * 9)} ${y}`;
		let art = fill(`${d}V${h}H${side > 0 ? w : 0}z`, '#5e9f4a');
		for (let i = 0; i < h / 13; i++) {
			const x = side > 0 ? edge + 10 + roll() * (wideness - 12) : roll() * (wideness - 12);
			const y = roll() * h;
			art +=
				i % 3
					? line(`M${n1(x)} ${n1(y)}l-3 -9M${n1(x)} ${n1(y)}l3 -10`, '#4a8439', 2)
					: `<circle cx="${n1(x)}" cy="${n1(y)}" r="4.500" fill="#e2453a"/><circle cx="${n1(x)}" cy="${n1(y)}" r="1.600" fill="#2a1a1c"/>`;
		}
		return art;
	};
	/** Words painted on the road: tall letters, every word as wide as the others. */
	const painted = (title, x, y, w, h) => {
		const list = title.toUpperCase().split(' ');
		const gap = h * 0.05;
		const each = Math.min((h - gap * (list.length - 1)) / list.length, w * 0.5);
		const lane = Math.min(w, each * 2.75);
		const from = y + (h - each * list.length - gap * (list.length - 1)) / 2;
		// Capitals of Figtree are 0.7 of the type size high.
		const up = each / 70;
		return list
			.map(
				(word, i) =>
					`<text transform="translate(${n1(x + (w - lane) / 2)} ${n1(from + each * (i + 1) + gap * i)}) scale(1 ${n1(up * 100) / 100})" font-family="Figtree" font-weight="900" font-size="100" textLength="${n1(lane)}" lengthAdjust="spacingAndGlyphs">${word}</text>`
			)
			.join('');
	};

	/** A left hand on its hood; mirrored for the right one. */
	const hand = () => {
		const glove = K.kitDark;
		return (
			// Hood and lever.
			fill(
				'M-18 40C-22 -20 -24 -70 -16 -112C-13 -128 14 -130 18 -114C25 -78 20 -20 18 40z',
				'#191d25'
			) +
			line('M-9 -120C-20 -132 -40 -112 -46 -76', '#8b93a1', 11) +
			line('M-9 -120C-20 -132 -40 -112 -46 -76', '#c9ced6', 4) +
			// Arm.
			fill(limb([4, 70], [-34, 470], 31, 52, 3, 5, 0.45), K.skin) +
			fill('M16 84C40 200 34 330 20 470L-2 470C14 330 18 200 0 90z', K.skinShade) +
			// Fingers around the outside, one on the lever.
			[
				[[-24, -44], [-42, -96], 12],
				[[-33, -24], [-52, -58], 12.5],
				[[-36, 0], [-52, -26], 12]
			]
				.map(
					([a, b, r]) =>
						fill(limb(a, b, r + 1, r - 1.5), K.skin) +
						fill(limb(a, D.mix(a, b, 0.42), r + 2, r + 1), glove)
				)
				.join('') +
			// Thumb on the inside.
			fill(limb([26, 18], [27, -44], 15, 11), K.skin) +
			fill(limb([24, 26], [28, -12], 18, 13.5), glove) +
			// Back of the hand, with a light panel.
			fill(
				blob([
					[-40, -18],
					[-30, -50],
					[-4, -60],
					[20, -46],
					[34, 4],
					[30, 54],
					[6, 76],
					[-22, 66],
					[-38, 24]
				]),
				glove
			) +
			fill(
				blob([
					[-26, -20],
					[-16, -38],
					[2, -42],
					[14, -26],
					[18, 14],
					[4, 34],
					[-16, 24]
				]),
				K.kit
			) +
			line('M-22 -14Q-6 -26 12 -14M-22 2Q-6 -10 15 2', K.vent, 4.5) +
			// Cuff.
			line('M-26 72Q4 86 34 66', K.white, 14) +
			line('M-26 72Q4 86 34 66', '#d6e2e0', 3)
		);
	};
	/** Half the bar's width, and how far the tyre reaches ahead of it. */
	const bars = (half, reach) =>
		// Tyre, bar, stem and top tube.
		`${rect(-15, -reach, 30, reach, '#1a1e26', 'rx="15"')}${line(`M0 ${14 - reach}V-40`, '#3a414d', 7, 'stroke-dasharray="3 9" style="stroke-linecap:butt"')}${line(`M-9 ${12 - reach}V-40M9 ${12 - reach}V-40`, '#0d1016', 2)}${rect(-26, 96, 52, 420, K.red, 'rx="12"')}${rect(9, 96, 17, 420, K.redDark, 'rx="8"')}${line(`M${-half} -78C${-half - 2} -24 ${14 - half} 0 ${54 - half} 0H${half - 54}C${half - 14} 0 ${half + 2} -24 ${half} -78`, K.white, 34)}${line(`M${8 - half} -20C${16 - half} 4 ${32 - half} 11 ${54 - half} 11H${half - 54}C${half - 32} 11 ${half - 16} 4 ${half - 8} -20`, '#cfd8d8', 11)}${[
			-1, 1
		]
			.flatMap((v) => [72, 94, 116, 138].filter((x) => x < half - 40).map((x) => x * v))
			.map((x) => line(`M${x} -15l-10 30`, '#d3dbdb', 2.4))
			.join(
				''
			)}${rect(-58, -17, 116, 34, '#191d25', 'rx="6"')}${fill('M-24 -22H24L20 104H-20z', '#191d25')}${fill('M4 -22H24L20 104H6z', '#0d1016')}${[
			[-14, -8],
			[14, -8],
			[-14, 10],
			[14, 10]
		]
			.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.800" fill="#5b6472"/>`)
			.join(
				''
			)}<circle cx="0" cy="104" r="27" fill="#191d25"/><circle cx="0" cy="104" r="21" fill="${K.red}"/><circle cx="0" cy="104" r="7" fill="#191d25"/>`;
	const shoes = (half) =>
		// Two running shoes from above, one ahead of the other.
		[-1, 1]
			.map(
				(s) =>
					`<g transform="translate(${s * half} ${s < 0 ? -190 : -40}) scale(${s} 1)">${fill('M-40 130C-46 60 -58 10 -46 -70C-38 -118 -8 -136 14 -128C44 -116 52 -60 46 -10C40 40 40 90 36 130C28 150 -30 150 -40 130z', '#fff')}${fill('M-34 126C-40 60 -50 10 -39 -66C-32 -108 -8 -126 12 -118C38 -106 44 -56 39 -8C34 40 34 88 30 126C22 142 -26 142 -34 126z', K.red)}${fill('M-22 126C-26 80 -24 40 -20 20C-8 6 10 6 20 20C24 40 24 88 20 126C10 140 -14 140 -22 126z', K.redDark)}${line('M-22 -40L22 -30M-24 -20L22 -10M-22 0L20 8', '#fff', 7)}${fill('M-14 120C-18 90 -16 60 -12 40C-4 32 8 32 14 40C18 60 18 90 14 120z', '#fff')}</g>`
			)
			.join('');
	const slippers = (half) =>
		[-1, 1]
			.map(
				(s) =>
					`<g transform="translate(${s * half} -150) rotate(${s * 5}) scale(${s} 1)">${fill('M-44 130C-52 40 -56 -20 -44 -84C-34 -126 26 -132 42 -88C56 -30 48 50 42 130C30 160 -34 160 -44 130z', '#f3d9b8')}${fill('M-27 40C-32 170 -66 240 -74 620H52C46 240 32 170 27 40z', K.skin)}${fill('M27 40C32 170 46 240 52 620H22C22 300 12 190 6 60z', K.skinShade)}${fill(
						blob([
							[-34, 60],
							[-38, -20],
							[-30, -72],
							[0, -92],
							[28, -78],
							[38, -20],
							[32, 60],
							[0, 84]
						]),
						K.skin
					)}${fill('M-52 -8C-54 -40 -50 -66 -44 -84C-34 -126 26 -132 42 -88C48 -66 50 -40 49 -8C24 -26 -26 -26 -52 -8z', '#5b49b4')}${fill('M-52 -8C-26 -26 24 -26 49 -8L49 6C24 -12 -26 -12 -52 6z', '#fff')}</g>`
			)
			.join('');

	const paint = () => {
		const pic = $('.pic');
		const [w, h] = [pic.clientWidth, pic.clientHeight];
		const wide = innerWidth >= 900;
		const low = wide ? h : $('.card').offsetTop;
		const unit = $('.unit');
		const kind = kindOf();
		const phase = H.phase();
		const scale = wide ? 1.12 : Math.min(0.82, w / 480);
		const small = low < 500;
		unit.classList.toggle('small', small);
		const bar = low - (wide ? 150 : small ? 26 : 62);
		const top = bar - unit.offsetHeight - (wide ? 34 : 24);
		unit.style.left = `${w / 2}px`;
		unit.style.top = `${n1(top)}px`;
		const soft = kind === 'easy' || kind === 'long' || wide;
		const grass = kind === 'rest' ? 0 : wide ? 92 : soft ? 30 : 0;
		const edge = kind === 'run' ? w * 0.06 + 14 : grass + (wide ? 44 : grass ? 18 : 20);
		const lane = [edge, w - edge];
		const { art, mask } = surface(kind, w, h, wide);
		const words = painted(
			S.today().title,
			lane[0],
			wide ? 40 : 18,
			lane[1] - lane[0],
			top - (wide ? 90 : 42) - (kind === 'run' ? (wide ? 20 : 14) : 0)
		);
		const roll = D.dice(9);
		const confetti =
			phase === 'done'
				? Array.from({ length: wide ? 120 : 60 }, () => {
						const [x, y] = [roll() * w, roll() * h];
						return `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(6 + roll() * 6)}" height="${n1(5 + roll() * 7)}" rx="1.500" transform="rotate(${Math.round(roll() * 180)} ${n1(x)} ${n1(y)})" fill="${['#fbb13c', '#f0533f', '#fff', '#2ba39b'][Math.floor(roll() * 4)]}"/>`;
					}).join('')
				: '';
		// The hands stay on the page; the tyre stops where the words begin.
		const half = Math.min(204, (w / 2 - 47) / scale);
		const end = top - (wide ? 34 : 14);
		const what =
			kind === 'rest'
				? slippers(half)
				: kind === 'run'
					? shoes(half)
					: bars(half, (bar - end) / scale);
		const body =
			kind === 'rest' || kind === 'run'
				? ''
				: `<g transform="translate(${-half} -96)">${hand()}</g><g transform="translate(${half} -96) scale(-1 1)">${hand()}</g>`;
		const mid = bar;
		// On a run the computer is a watch with its strap.
		const strap =
			kind === 'run'
				? rect(
						w / 2 - unit.offsetWidth * 0.34,
						top - (wide ? 46 : 26),
						unit.offsetWidth * 0.68,
						h,
						'#191d25',
						`rx="${wide ? 30 : 20}"`
					) +
					[0, 1, 2, 3]
						.map(
							(i) =>
								`<circle cx="${n1(w / 2)}" cy="${n1(top + unit.offsetHeight + (wide ? 30 : 16) + i * (wide ? 34 : 22))}" r="${wide ? 7 : 4.5}" fill="#3a414d"/>`
						)
						.join('')
				: '';
		$('.pic > svg').setAttribute('viewBox', `0 0 ${w} ${h}`);
		$('.pic > svg').innerHTML =
			`<mask id="stones">${mask}</mask>${art}${grass ? verge(w, h, -1, grass) + verge(w, h, 1, grass) : ''}${kind === 'long' ? rect(grass + 8, 0, 5, h, '#fff', 'opacity=".9"') + rect(w - grass - 13, 0, 5, h, '#fff', 'opacity=".9"') : ''}${kind === 'hard' || kind === 'medium' ? `<g fill="#d6d5cc" opacity=".72">${words}</g>` : ''}<g fill="#fffbee" mask="url(#stones)">${words}</g>${confetti}<g style="filter:drop-shadow(${wide ? '12px 18px' : '8px 13px'} 0 rgb(10 14 20 / .34))">${strap}<g transform="translate(${w / 2} ${n1(mid)}) scale(${n1(scale * 1000) / 1000})">${what}${body}</g></g>`;
	};
	/** The computer's screen. */
	const screen = () => {
		const s = H.session();
		const phase = H.phase();
		const next = H.next();
		const row = (attr, name, value) =>
			`<button type="button" class="row" ${attr}><span>${name}</span><b>${value}</b></button>`;
		const big = {
			train: () => [hm(s.min), s.sets || s.kind, H.bars(s, 34, 1.5, () => '#10201d')],
			done: () => [
				hm(H.last.min),
				H.last.line.split(', ')[1] ?? H.last.line,
				H.bars(H.days[H.T].s, 34, 1.5, () => '#10201d')
			],
			rest: () => [
				H.when(next),
				`${next.s.title}, ${hm(next.s.min)}`,
				H.bars(next.s, 34, 1.5, () => '#10201d')
			],
			new: () => ['0:00', S.today().line, '']
		}[phase]();
		return `<div class="unit"><button type="button" class="big" ${phase === 'done' ? 'data-last' : phase === 'rest' ? `data-day="${next.i}"` : 'data-change'}><b${big[0].length > 7 ? ' class="long"' : ''}>${big[0]}</b><span>${big[1][0].toUpperCase()}${big[1].slice(1)}</span>${big[2]}</button>${
			H.known
				? row('data-form', 'Form', H.form.word) +
					row('data-last', H.last.word, `${H.last.km} km`) +
					row('data-go="Coach"', H.goal.name, `${H.goal.days} days`)
				: row('data-go="Coach"', 'Goal', 'Make a plan') +
					row('data-go="Import"', 'Old rides', 'Add them')
		}</div>`;
	};
	H.draw(() => {
		const t = S.today();
		const w = H.week();
		$('#main').innerHTML =
			`<h1 class="sr">${t.title}</h1><section class="pic"><svg aria-hidden="true"></svg>${screen()}</section><section class="card">${
				H.known
					? `<button type="button" class="head" data-go="Calendar"><b>This week</b><span>${hm(w.done)} of ${hm(w.plan)}</span></button>${innerWidth >= 900 ? `<div class="week">${S.week()}</div>` : ''}`
					: ''
			}<div class="act">${t.act}</div></section>`;
		paint();
	});
	S.fit($('#main'), paint);
}
