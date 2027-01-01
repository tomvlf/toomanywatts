// SPDX-License-Identifier: Apache-2.0
// The words of a swim or a row on the copied pages of the app. Runs before the drawings of the page,
// because those measure the words. All numbers are examples. Loaded by home/app/art.js.
(() => {
	const { one, all, water: sport, page } = A;
	if (A.now) return;
	const swim = sport === 'swim';
	const query = new URLSearchParams(location.search);
	/** Writes other words in the places that hold exactly these words. */
	const say = (words, from = document.body) => {
		const walk = document.createTreeWalker(from, NodeFilter.SHOW_TEXT);
		while (walk.nextNode()) {
			const now = words[walk.currentNode.data.trim()];
			if (now !== undefined) walk.currentNode.data = now;
		}
	};
	/** A workout as the app draws it: each step as wide as it is long and as high as it is hard. */
	const shape = (steps, w, h) => {
		const total = steps.reduce((sum, [m]) => sum + m, 0);
		const gap = w > 120 ? 1.4 : 0.6;
		let x = 0;
		return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">${steps
			.map(([m, p]) => {
				const wide = (m / total) * w;
				const high = Math.min(1, p / 1.25) * h;
				const color =
					p < 0.56
						? '#7486a5'
						: p < 0.76
							? '#2f86d6'
							: p < 0.9
								? '#379760'
								: p < 1.04
									? '#dba72f'
									: '#d2432f';
				const art = `<rect x="${(x + gap / 2).toFixed(1)}" y="${(h - high).toFixed(1)}" width="${Math.max(0.8, wide - gap).toFixed(1)}" height="${high.toFixed(1)}" fill="${color}"/>`;
				x += wide;
				return art;
			})
			.join('')}</svg>`;
	};
	/** A warm-up, `count` hard parts with rest between them, and the way out. */
	const sets = (count, hard, p, rest, warm = 10, out = 6) => [
		[warm, 0.6],
		...Array.from({ length: count * 2 - 1 }, (_, i) => (i % 2 ? [rest, 0.45] : [hard, p])),
		[out, 0.5]
	];
	const STEADY = [
		[6, 0.55],
		[32, 0.66],
		[5, 0.5]
	];
	/** Draws a workout in the place of another one. */
	const redraw = (old, steps) => {
		if (!old) return;
		const r = old.getBoundingClientRect();
		const el = document.createElement('div');
		el.innerHTML = shape(
			steps,
			Math.max(40, Math.round(r.width)),
			Math.max(20, Math.round(r.height))
		);
		el.firstChild.setAttribute('class', old.getAttribute('class') ?? '');
		old.replaceWith(el.firstChild);
	};
	/** The sign of a sport, as the app draws its other signs. */
	const icon = (name, size) =>
		`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
	const ICONS = {
		swim: '<circle cx="17.5" cy="10" r="2"/><path d="M3.500 14 12.200 10 8.800 5.800 14.500 4.500M2.500 18.800c1.600-1.400 3.200-1.400 4.750 0s3.200 1.400 4.750 0 3.200-1.400 4.750 0 3.200 1.400 4.750 0"/>',
		row: '<circle cx="13.500" cy="4.500" r="1.800"/><path d="M14 8.500 15.500 14.500 9.500 12 6 14.500M14 9 7.500 10.500M7.500 10.500 17.500 21M2.500 17.500H21.500"/>'
	};

	/* ---- Athlete: the page of a run, with the numbers of this sport ---- */
	if (/^athlete.*run$/.test(page)) {
		const other = one('[name="athlete-sport"][value="run"]');
		other.setAttribute('aria-label', swim ? 'Swim' : 'Row');
		one('span', other.parentElement).innerHTML = icon(sport, 22);
		say({
			'4:52 /km': swim ? '1:45 /100 m' : '215 W',
			'Threshold pace': swim ? 'Threshold pace' : 'FTP',
			'Min/km': swim ? 'Min/100 m' : 'Watts',
			'Run zones': swim ? 'Swim zones' : 'Row zones'
		});
		// There is no source for the zones of these sports yet, so there are no numbers.
		for (const cell of all('.panel tbody td')) cell.textContent = '--';
	}

	/* ---- Library ---- */
	if (page.startsWith('library')) {
		// This person rides and does this sport, so the switch has those two.
		const [, other] = all('.sport button');
		const [ride] = all('.sport button');
		other.innerHTML = icon(sport, 20);
		other.setAttribute('aria-label', swim ? 'Swim' : 'Row');
		ride.setAttribute('aria-pressed', 'false');
		other.setAttribute('aria-pressed', 'true');
		const kind = page.slice(8);
		const LIST = {
			swim: {
				easy: [
					['Steady', 'Endurance', '1,800 m', '34 load', STEADY],
					['6 × 200 m', 'Technique', '1,700 m', '', sets(6, 4.2, 0.7, 0.6)],
					['Steady', 'Recovery', '1,500 m', '', [[34, 0.52]]]
				],
				medium: [
					['5 × 300 m', 'Tempo', '2,300 m', '48 load', sets(5, 6, 0.84, 0.8)],
					['3 × 500 m', 'Tempo', '2,200 m', '', sets(3, 10, 0.82, 1)],
					['10 × 150 m', 'Tempo', '2,400 m', '', sets(10, 3, 0.86, 0.6)]
				],
				hard: [
					['4 × 400 m', 'Threshold', '2,400 m', '62 load', sets(4, 7, 0.96, 1.4)],
					['10 × 100 m', 'Threshold', '2,000 m', '', sets(10, 1.8, 1, 0.5)],
					['6 × 250 m', 'Threshold', '2,300 m', '', sets(6, 4.4, 0.97, 1)]
				],
				'all-out': [
					['16 × 50 m', 'VO₂max', '1,900 m', '66 load', sets(16, 0.9, 1.16, 0.8, 12, 9)],
					['12 × 75 m', 'VO₂max', '1,800 m', '', sets(12, 1.3, 1.12, 1, 12, 7)],
					['20 × 25 m', 'Sprint', '1,500 m', '', sets(20, 0.4, 1.25, 0.8, 12, 7)]
				]
			},
			row: {
				easy: [
					['Steady', 'Endurance', '1 h', '38 load', STEADY],
					['3 × 15 min', 'Endurance', '55 min', '', sets(3, 15, 0.7, 2, 5, 4)],
					['Steady', 'Recovery', '40 min', '', [[40, 0.52]]]
				],
				medium: [
					['3 × 12 min', 'Tempo', '1 h', '52 load', sets(3, 12, 0.84, 3)],
					['2 × 20 min', 'Tempo', '1 h', '', sets(2, 20, 0.82, 4)],
					['6 × 6 min', 'Tempo', '58 min', '', sets(6, 6, 0.86, 2)]
				],
				hard: [
					['3 × 10 min', 'Threshold', '1 h', '68 load', sets(3, 10, 0.96, 5)],
					['4 × 2,000 m', 'Threshold', '1 h 05', '', sets(4, 8, 0.97, 4)],
					['5 × 6 min', 'Threshold', '55 min', '', sets(5, 6, 1, 2.5)]
				],
				'all-out': [
					['8 × 500 m', 'VO₂max', '58 min', '71 load', sets(8, 1.9, 1.16, 2.4, 12, 8)],
					['6 × 750 m', 'VO₂max', '1 h', '', sets(6, 2.9, 1.1, 3, 12, 8)],
					['10 × 1 min', 'Anaerobic', '48 min', '', sets(10, 1, 1.25, 1.6, 12, 8)]
				]
			}
		}[sport][kind];
		const [name, far, type, load] = [one('.hero b'), one('.hero em'), ...all('.hero small')];
		[name.textContent, type.textContent, far.textContent, load.textContent] = LIST[0];
		redraw(one('.hero .shape svg'), LIST[0][4]);
		all('.rows.more li').forEach((li, i) => {
			const words = LIST[i + 1];
			if (!words) return li.remove();
			const leaves = [...li.querySelectorAll('*')].filter(
				(el) => !el.closest('svg') && !el.children.length && el.textContent.trim()
			);
			leaves.slice(0, 3).forEach((el, j) => (el.textContent = words[j]));
			redraw(one('svg', li), words[4]);
		});
		// The length of a swim is a distance.
		if (swim) {
			one('.big span').textContent = {
				easy: '1,800',
				medium: '2,300',
				hard: '2,400',
				'all-out': '1,900'
			}[kind];
			one('.big small').textContent = 'm';
			one('.act .go').textContent = 'At the pool';
		}
		const floor = WATERLIB.FLOOR[sport][kind];
		one('.ask').style.setProperty('--scene-foot', floor);
		all('.feel button').forEach((b, i) => {
			const own = WATERLIB.FLOOR[sport][['easy', 'medium', 'hard', 'all-out'][i]];
			b.style.setProperty('--scene-foot', own);
			b.style.background = own;
		});
	}

	/* ---- Coach ---- */
	if (page === 'coach') {
		const name = query.get('goal') ?? (swim ? 'open3' : 'row2000');
		const look = WATERGOALS[name];
		say({
			'Hard ride': swim ? 'Hard swim' : 'Hard row',
			'Today: hard ride': swim ? 'Today: hard swim' : 'Today: hard row',
			'1 h 15': swim ? '2,400 m' : '1 h',
			'1:15': swim ? '0:55' : '1:00',
			'Sweet spot 2 × 20 min': swim ? 'Threshold 4 × 400 m' : 'Threshold 3 × 10 min',
			Time: swim ? 'Distance' : 'Time',
			77: swim ? '62' : '68',
			...(swim ? { Start: 'At the pool' } : {})
		});
		if (swim) for (const el of all('.start svg')) el.remove();
		for (const el of all('.more .shape svg'))
			redraw(el, swim ? sets(4, 7, 0.96, 1.4) : sets(3, 10, 0.96, 5));
		const style = one('.coach').style;
		for (const [key, value] of [
			['--on-sky', look.ink],
			['--g1', look.ground[0]],
			['--g2', look.ground[1]],
			['--g3', look.ground[2]]
		])
			style.setProperty(key, value);
	}

	/* ---- the Time machine ---- */
	if (/^(time|race)/.test(page)) {
		// The switch, and the two small signs on the line of the year, show this sport.
		const switched = one('input[name="time-sport"][value="run"] + span');
		if (switched) switched.innerHTML = icon(sport, 20);
		one('input[name="time-sport"][value="run"]')?.setAttribute('aria-label', swim ? 'Swim' : 'Row');
		for (const old of all('.badge svg, .who svg')) {
			const inner = old.matches('.who svg') && one('svg', old) ? one('svg svg', old) : old;
			inner.setAttribute('viewBox', '0 0 24 24');
			for (const [key, value] of [
				['fill', 'none'],
				['stroke', 'currentColor'],
				['stroke-width', '2.2'],
				['stroke-linecap', 'round'],
				['stroke-linejoin', 'round']
			])
				inner.setAttribute(key, value);
			inner.innerHTML = ICONS[sport];
		}
		const nth = Number(page.slice(-1)) - 1;
		say(
			swim
				? {
						'Hours a week': 'Km a week',
						4.7: '4.2',
						7.1: '6.8',
						'5:12': '2:14',
						'4:52': '2:03',
						'1 min': page === 'time-run-numbers' ? '100 m' : '1 min',
						'5 min': page === 'time-run-numbers' ? '400 m' : '5 min',
						'20 min': page === 'time-run-numbers' ? '1,500 m' : '20 min',
						'3:48': '1:48',
						'3:37': '1:41',
						'4:25': '7:52',
						'4:13': '7:18',
						'4:53': '31:10',
						'4:40': '29:05',
						'13 s/km faster': '7 s faster',
						'4:40 /km, was 4:53 /km': '1:58 /100 m, was 2:05 /100 m',
						'4:53 /km': '2:05 /100 m',
						'4:40 /km': '1:58 /100 m'
					}
				: {
						Pace: page === 'time-run-numbers' ? 'FTP' : 'Power',
						'5:12': '171',
						'4:52': '188',
						'1 min': page === 'time-run-numbers' ? '500 m' : '1 min',
						'5 min': page === 'time-run-numbers' ? '2,000 m' : '5 min',
						'20 min': page === 'time-run-numbers' ? '6 km' : '20 min',
						'3:48': '1:47',
						'3:37': '1:42',
						'4:25': '7:46',
						'4:13': '7:31',
						'4:53': '25:12',
						'4:40': '24:05',
						'Pace for 20 min': 'Power for 20 min',
						'13 s/km faster': '+18 W',
						'4:40 /km, was 4:53 /km': '204 W, was 186 W',
						'4:53 /km': '186 W',
						'4:40 /km': '204 W'
					}
		);
		if (!swim) one('#time-tab-power').textContent = 'Power';
		if (/^race/.test(page)) {
			const races = WATERTIME.RACES[sport];
			const race = races[nth];
			one('.says .line').textContent = race[1];
			one('.says h1').lastChild.data = race[3];
			all('.spots button').forEach((button, i) => {
				if (!races[i]) return button.remove();
				[one('span', button).textContent, one('b', button).textContent] = races[i].slice(1);
			});
			const look = WATERGOALS[race[0]];
			one('.art').style.color = look.ink;
			one('.art').style.background = look.road.top[0];
		} else if (swim) one('.art').style.setProperty('--time-ink', '#0b2f45');
	}

	/* ---- Train: a swim is not recorded on a phone, so only a row comes here ---- */
	if (page === 'train') {
		const [, other] = all('.sports label');
		one('span', other).textContent = 'Row';
		one('input', other).checked = true;
		say({ 'Free ride': 'Free row' });
	}

	/* ---- the wall of goals, and an opened goal ---- */
	if (/^goal/.test(page)) {
		const asked = query.get('goal');
		const TILES = [
			['swim1500', '1,500 m', 'In the pool'],
			['open3', '3 km', 'Open water'],
			['open5', '5 km', 'Open water'],
			['row2000', '2,000 m', 'Row race'],
			['head', 'Head race', '6 km river'],
			['rowhalf', 'Half marathon', 'Rowing, 21 km']
		];
		for (const wall of all('.wall')) {
			const last = wall.lastElementChild;
			for (const tile of all('.poster', wall)) tile.setAttribute('aria-pressed', 'false');
			for (const [id, name, more] of TILES) {
				const tile = last.cloneNode(true);
				tile.dataset.water = id;
				tile.setAttribute('aria-pressed', String(id === asked));
				tile.style.setProperty('--own-ink', WATERPOSTERS.INK[id]);
				one('b', tile).textContent = name;
				one('small', tile).textContent = more;
				last.before(tile);
			}
		}
		// Fifteen goals do not fit in one row: on a computer they stand in two.
		if (page === 'goals' && !A.phone)
			A.css(
				'.wall{display:grid!important;height:auto!important;gap:.75rem!important;grid-template-rows:none!important;grid-auto-rows:20rem!important;grid-template-columns:repeat(8,minmax(0,1fr))!important;grid-auto-flow:row!important}.wall .poster{height:20rem!important;min-height:0!important}'
			);
	}
})();
