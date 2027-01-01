// SPDX-License-Identifier: Apache-2.0
// Puts a swimmer's or a rower's week into the Home prototype. ?as=swim, swimhard, row or rowhard is
// the workout of today. Load after ../home/core.js and water/picture.js, before rider.js.
{
	const SESSIONS = {
		swim: {
			sport: 'swim',
			effort: 'easy',
			min: 42,
			far: '1,800 m',
			title: 'Easy swim',
			kind: 'Steady',
			sets: '',
			target: '2:10 /100 m',
			load: 34,
			steps: [
				[6, 0.52],
				[31, 0.66],
				[5, 0.48]
			]
		},
		swimmedium: {
			sport: 'swim',
			effort: 'medium',
			min: 50,
			far: '2,300 m',
			title: 'Medium swim',
			kind: 'Tempo',
			sets: '5 × 300 m',
			target: '1:55 /100 m',
			load: 48,
			steps: [
				[9, 0.55],
				...[1, 2, 3, 4, 5].flatMap((i) => [[5.8, 0.82, '300 m'], ...(i < 5 ? [[1.6, 0.5]] : [])]),
				[6, 0.48]
			]
		},
		swimhard: {
			sport: 'swim',
			effort: 'hard',
			min: 55,
			far: '2,400 m',
			title: 'Hard swim',
			kind: 'Threshold',
			sets: '4 × 400 m',
			target: '1:45 /100 m',
			load: 62,
			steps: [
				[11, 0.55],
				[7, 0.92, '400 m'],
				[3, 0.5],
				[7, 0.92, '400 m'],
				[3, 0.5],
				[7, 0.92, '400 m'],
				[3, 0.5],
				[7, 0.92, '400 m'],
				[7, 0.48]
			]
		},
		row: {
			sport: 'row',
			effort: 'easy',
			min: 45,
			title: 'Easy row',
			kind: 'Steady',
			sets: '',
			target: '130 W',
			load: 38,
			steps: [
				[5, 0.52],
				[35, 0.65],
				[5, 0.48]
			]
		},
		rowmedium: {
			sport: 'row',
			effort: 'medium',
			min: 60,
			title: 'Medium row',
			kind: 'Tempo',
			sets: '3 × 12 min',
			target: '165 W',
			load: 52,
			steps: [
				[10, 0.55],
				[12, 0.82],
				[4, 0.5],
				[12, 0.82],
				[4, 0.5],
				[12, 0.82],
				[6, 0.48]
			]
		},
		rowhard: {
			sport: 'row',
			effort: 'hard',
			min: 60,
			title: 'Hard row',
			kind: 'Threshold',
			sets: '3 × 10 min',
			target: '190 W',
			load: 68,
			steps: [
				[12, 0.55],
				[10, 0.92],
				[5, 0.5],
				[10, 0.92],
				[5, 0.5],
				[10, 0.92],
				[8, 0.48]
			]
		}
	};
	for (const s of Object.values(SESSIONS)) s.detail = `${s.kind}, ${s.sets || s.target}`;
	const as = new URLSearchParams(location.search).get('as');
	const today = SESSIONS[as];
	if (today && H.known) {
		const easy = SESSIONS[today.sport];
		const other = SESSIONS[today.sport === 'swim' ? 'row' : 'swim'];
		H.easy = easy;
		const far = today.sport === 'swim' ? 1.8 : 9.2;
		H.days[H.T].s = today;
		if (H.goal) H.goal.name = today.sport === 'swim' ? '3 km open water' : '2,000 m race';
		H.days[1].s = easy;
		if (H.days[1].did)
			Object.assign(H.days[1].did, {
				title: easy.title,
				min: easy.min + 1,
				km: far,
				up: null,
				load: easy.load
			});
		H.days[6].s = other;
		if (H.today().did)
			Object.assign(H.today().did, {
				title: today.title,
				min: today.min + 1,
				km: today.sport === 'swim' ? 2.4 : 12.1,
				up: null,
				load: today.load,
				line: `${today.sets || 'Easy'}, all held`
			});
	}
	// The other pages open with the drawings of this sport.
	const PAGES = {
		Coach: 'coach',
		Train: today?.sport === 'swim' ? '' : 'train',
		Library: 'library-hard',
		Athlete: 'athlete',
		'Time machine': 'time-run-numbers'
	};
	document.addEventListener(
		'click',
		(e) => {
			const name = e.target.closest?.('[data-go]')?.dataset.go;
			if (!name || !today) return;
			e.stopImmediatePropagation();
			if (!PAGES[name]) return H.toast('Not in this prototype');
			const q = new URLSearchParams(location.search);
			q.set('sport', today.sport);
			location.href = `app/${matchMedia('(min-width: 900px)').matches ? 'desk' : 'phone'}-${PAGES[name]}.html?${q}`;
		},
		true
	);
	H.icon.swim = (size = 24) => H.line(WATER.ICONS.swim, size);
	H.icon.row = (size = 24) => H.line(WATER.ICONS.row, size);
	HOME.picture = WATER.picture;
	HOME.tile = WATER.tile;
}
