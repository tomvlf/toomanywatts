// SPDX-License-Identifier: Apache-2.0
// Shared by the five AI prototypes: one invented rider and week, the answers, what each answer
// looked at, one way to change the week and take it back, and the moments when AI is not there.
// Nothing here calls a model: the answers are written by hand and picked by keywords.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- global A is used by the pages
const A = (() => {
	const query = new URLSearchParams(location.search);
	let state = query.get('state') ?? 'normal';
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
	const TODAY = 3;
	const FTP = 255;
	const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
	const time = (min) =>
		min < 60
			? `${min} min`
			: `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`;
	const wait = (ms) => new Promise((r) => setTimeout(r, still ? Math.min(ms, 30) : ms));

	/* ---------- The week ---------- */
	const sets = (n, total) => {
		const side = total - n * 12 - (n - 1) * 5;
		const bars = [[Math.ceil(side / 2), 3]];
		for (let i = 0; i < n; i++) bars.push([12, 8], ...(i < n - 1 ? [[5, 2]] : []));
		return [...bars, [Math.floor(side / 2), 2]];
	};
	const WEEK = [
		{
			id: 'easy',
			day: 1,
			name: 'Easy ride',
			kind: 'easy',
			min: 60,
			done: true,
			bars: [
				[8, 2],
				[44, 4],
				[8, 2]
			]
		},
		{
			id: 'hard',
			day: 3,
			name: 'Hard ride',
			kind: 'hard',
			min: 75,
			detail: 'Sweet spot, 3 × 12 min',
			bars: sets(3, 75)
		},
		{
			id: 'long',
			day: 5,
			name: 'Long ride',
			kind: 'long',
			min: 150,
			detail: 'Steady, with hills',
			bars: [
				[15, 3],
				[40, 4],
				[10, 6],
				[30, 4],
				[10, 6],
				[35, 4],
				[10, 3]
			]
		},
		{
			id: 'run',
			day: 6,
			name: 'Easy run',
			kind: 'run',
			min: 60,
			detail: 'Steady',
			bars: [
				[8, 3],
				[44, 4],
				[8, 3]
			]
		}
	];
	const LONG = [90, 105, 120, 90, 120, 135, 150, 105, 150, 165, 180, 110, 195, 210, 210, 120];
	let week = WEEK.map((w) => ({ ...w }));
	const log = [];
	/** Small first letter inside a sentence, but not for days or FTP. */
	const low = (s) =>
		/^(FTP|Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
	const total = (list) => list.reduce((sum, w) => sum + (w.gone ? 0 : w.min), 0);
	/** The week after a change; `was` keeps what an entry replaced. */
	const after = (change, from = week) =>
		from.map((w) => {
			const op = change?.[w.id];
			const differs = op && !w.done && Object.keys(op).some((k) => k !== 'bars' && op[k] !== w[k]);
			return differs ? { ...w, ...op, was: w } : { ...w, was: undefined };
		});
	/** The change in words, one line per workout. */
	const lines = (change, from = week) =>
		after(change, from)
			.filter((w) => w.was)
			.map((w) => {
				if (w.gone) return `No ${w.was.name.toLowerCase()}`;
				const parts = [];
				if (w.name !== w.was.name) parts.push(`${w.name} instead of ${w.was.name.toLowerCase()}`);
				else if (w.day !== w.was.day) parts.push(`${w.name} on ${DAYS[w.day]}`);
				else parts.push(w.name);
				return parts.join('') + (w.min !== w.was.min ? ` (${time(w.min)})` : '');
			});
	const keep = (answer) => {
		log.unshift({ ask: answer.ask, lines: lines(answer.change), before: week });
		week = after(answer.change)
			.filter((w) => !w.gone)
			.map((w) => ({ ...w, was: undefined }));
	};
	const undo = () => {
		const last = log.shift();
		if (last) week = last.before;
		return last;
	};

	/* ---------- Changes that depend on what you say ---------- */
	const list = (words) =>
		words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
	function away(days) {
		const free = (d) => d >= TODAY && !days.includes(d);
		const at = { hard: 3, long: 5, run: 6 };
		const to = {};
		to.hard = free(at.hard) ? 3 : free(4) ? 4 : null;
		to.long = free(5) ? 5 : free(6) ? 6 : null;
		if (to.long === null && free(4) && to.hard !== 4) to.long = 4;
		// Right after the hard ride the long one gets shorter, as the check below says.
		const short = to.long !== null && to.long - to.hard === 1;
		const open = (d) => free(d) && to.hard !== d && to.long !== d;
		to.run = open(6) ? 6 : open(4) ? 4 : null;
		const change = {};
		for (const id of ['hard', 'long', 'run']) {
			const now = week.find((w) => w.id === id);
			if (!now) continue;
			if (to[id] === null) change[id] = { gone: true };
			else if (to[id] !== now.day) change[id] = { day: to[id] };
		}
		if (short && week.some((w) => w.id === 'long')) change.long = { ...change.long, min: 105 };
		const names = list(days.map((d) => (d === TODAY ? 'today' : DAYS[d])));
		const some = Object.keys(change).length;
		const said = lines(change);
		return {
			id: 'away',
			ask: `I can’t train ${names}`,
			word: some ? 'Moved' : 'Fine',
			short: some
				? `${list(said.map((s, i) => (i ? low(s) : s)))}.`
				: `Nothing is planned ${names}.`,
			text: some
				? Object.values(change).some((c) => c.gone)
					? 'There is no good day left for the rest. One week with less does no harm.'
					: `You still do ${time(total(after(change)))} this week.`
				: 'Your week stays as it is.',
			check: short ? 'Shorter long ride, right after the hard one' : 'No two hard days in a row',
			change: some ? change : null,
			used: [
				['This week', '4 workouts'],
				['Coach rules', '']
			],
			next: ['eat', 'ready']
		};
	}
	function minutes(n) {
		const count = n >= 65 ? 3 : n >= 40 ? 2 : 1;
		const easy = n < 30;
		const now = week.find((w) => w.id === 'hard');
		const same = n >= (now?.min ?? 75);
		const bars = easy
			? [
					[5, 2],
					[n - 10, 4],
					[5, 2]
				]
			: sets(count, n);
		return {
			id: 'minutes',
			ask: `I only have ${n} minutes today`,
			word: `${n} min`,
			short: same
				? 'Then today’s ride fits.'
				: easy
					? 'Ride easy today.'
					: count === 1
						? 'Do one hard block of 12 minutes.'
						: 'Do two hard blocks, not three.',
			text: same
				? 'Do it as planned.'
				: easy
					? 'Too short to warm up for hard work. Easy still counts.'
					: 'You skip some repeats, not the warm-up. The hard part stays just as hard.',
			check: 'Less than planned is always fine',
			change: same
				? null
				: {
						hard: {
							min: n,
							bars,
							...(easy
								? { name: 'Easy ride', kind: 'easy', detail: 'Steady' }
								: { detail: `Sweet spot, ${count} × 12 min` })
						}
					},
			used: [['Today’s workout', 'Sweet spot, 3 × 12 min']],
			next: ['today', 'tired']
		};
	}

	/* ---------- The answers ---------- */
	const RIDE = ['Saturday’s ride', '2 h 15'];
	const PLAN = ['Your plan', 'week 7 of 17'];
	const ANSWERS = {
		tired: {
			ask: 'My legs are tired',
			word: 'Go easy',
			short: 'Ride 45 minutes easy today.',
			text: 'Your form is −8, so tired legs are no surprise. Next week is a lighter week, and you skip one hard ride, not your progress.',
			check: 'Less than planned is always fine',
			change: {
				hard: {
					name: 'Easy ride',
					kind: 'easy',
					detail: 'Steady',
					min: 45,
					bars: [
						[8, 2],
						[29, 4],
						[8, 2]
					]
				}
			},
			used: [PLAN, ['Form', '−8'], ['Last 14 days', '7 workouts']],
			next: ['form', 'ready']
		},
		ill: {
			ask: 'I’m ill',
			word: 'Rest',
			short: 'No training until you feel well again.',
			text: 'Everything this week is off. On Tuesday there is an easy ride of 45 minutes; do it only if you are better. Fever, or trouble breathing? Call a doctor.',
			check: 'Less than planned is always fine',
			change: { hard: { gone: true }, long: { gone: true }, run: { gone: true } },
			used: [
				['This week', '4 workouts'],
				['Next week', '3 h 55']
			],
			next: ['ready']
		},
		hurts: {
			ask: 'Something hurts',
			word: 'Stop',
			short: 'Skip today, and have it looked at.',
			text: 'I can’t judge pain. If it still hurts tomorrow, or gets worse when you ride, see a doctor or physiotherapist.',
			check: 'Less than planned is always fine',
			change: { hard: { gone: true } },
			used: [['Today’s workout', '1 h 15']],
			next: ['ready']
		},
		great: {
			ask: 'I feel great, can I do more?',
			word: 'A little',
			short: 'Add 15 minutes on Saturday.',
			text: 'Keep today as it is: the hard part is hard enough. More than this in one week is a bigger jump than the coach allows.',
			check: 'Within the weekly limit',
			change: { long: { min: 165 } },
			used: [PLAN, ['Last 4 weeks', '19 h 50']],
			next: ['fitter', 'eat']
		},
		fade: {
			ask: 'Why did I fade on Saturday?',
			word: 'Too fast',
			short: 'You started too fast.',
			text: 'Your first hour was 205 W. The plan asked for 145 to 190. The last half hour was 158 W, with the same heart rate.',
			unsure: 'I don’t know what you ate. That can do it too.',
			pic: 'fade',
			used: [RIDE, ['Power and heart rate', 'averages'], ['The planned ride', '145 to 190 W']],
			next: ['next', 'eat']
		},
		next: {
			ask: 'What do I do differently next time?',
			word: '165 W',
			short: 'Hold 165 W for the first hour.',
			text: 'It will feel too slow. That is right. Then see what is left after two hours.',
			pic: 'next',
			used: [RIDE, ['Your FTP', '255 W']],
			next: ['eat', 'ready']
		},
		toohard: {
			ask: 'Was this ride too hard?',
			word: 'A bit',
			short: 'One hour was harder than planned.',
			text: 'The ride was meant to be steady. The first hour was not. It cost you extra rest, not fitness.',
			pic: 'fade',
			used: [RIDE, ['The planned ride', '145 to 190 W']],
			next: ['next', 'form']
		},
		climb: {
			ask: 'Could I ride this climb faster?',
			word: '40 s',
			short: 'About 40 seconds faster, if you start it fresh.',
			text: 'You rode it in 11:40 at 238 W. At your FTP of 255 W it is about 11 minutes.',
			unsure: 'This is an estimate. Wind is not in it.',
			pic: 'climb',
			used: [
				['The climb', '3.2 km at 5%'],
				['Your time', '11:40'],
				['Your FTP', '255 W']
			],
			next: ['ftp', 'next']
		},
		ready: {
			ask: 'Will I be ready for the gran fondo?',
			word: 'On track',
			short: 'You are on track.',
			text: 'Your longest ride so far is 2 h 15. The plan builds that to 3 h 30 in February, then you rest up. Don’t miss the long rides; the others matter less.',
			pic: 'ready',
			used: [PLAN, ['Your long rides', '6 so far'], ['The gran fondo', '7 March']],
			next: ['fitter', 'eat']
		},
		fitter: {
			ask: 'Am I getting fitter?',
			word: 'Yes',
			short: 'Yes, and steadily.',
			text: 'Your fitness went from 38 to 50 since the plan began on 9 November.',
			pic: 'fitter',
			used: [
				['Fitness', '9 November to today'],
				['Best 20 minutes', '277 W']
			],
			next: ['ftp', 'ready']
		},
		ftp: {
			ask: 'Is my FTP still right?',
			word: '263 W?',
			short: 'It is probably a bit higher: 263 W.',
			text: 'Your best 20 minutes were 277 W, and 95% of that is 263. You train at 255 now.',
			unsure: 'A test tells you for sure.',
			pic: 'ftp',
			used: [
				['Best 20 minutes', '277 W'],
				['Your FTP', '255 W']
			],
			next: ['fitter', 'today']
		},
		form: {
			ask: 'Am I too tired?',
			word: 'No',
			short: 'No, this is normal for a building week.',
			text: 'Your form is −8. Monday starts a lighter week of 3 h 55, and then it goes up again.',
			unsure: 'I only see your training. Bad sleep or stress is not in it.',
			pic: 'form',
			used: [
				['Form', '−8'],
				['Next week', '3 h 55']
			],
			next: ['tired', 'ready']
		},
		eat: {
			ask: 'What do I eat on the long ride?',
			word: '150 g',
			short: 'About 60 g of carbs an hour, so 150 g.',
			text: 'For example two bottles, two gels and a banana. Start in the first half hour, before you feel hungry.',
			unsure: 'This is general advice, not from your data.',
			pic: 'eat',
			used: [['The long ride', '2 h 30']],
			next: ['next', 'ready']
		},
		today: {
			ask: 'Why a hard ride today?',
			word: 'Climbs',
			short: 'It teaches you to hold a long climb.',
			text: 'Three times 12 minutes at 224 to 237 W: hard, but you can keep it up. You have had two easier days, and Friday is free.',
			pic: 'today',
			used: [
				['Today’s workout', 'Sweet spot, 3 × 12 min'],
				['Your FTP', '255 W']
			],
			next: ['tired', 'short']
		},
		sleep: {
			ask: 'Did I sleep enough?',
			word: '--',
			short: 'I can’t see your sleep.',
			text: 'There is no sleep in your data. How your legs feel is a good second best.',
			used: [['Sleep', '--']],
			next: ['tired', 'form']
		},
		unknown: {
			ask: '',
			word: '?',
			short: 'This demo doesn’t know that one.',
			text: 'The answers are written by hand. In the app, the model would answer.',
			used: [],
			next: ['fade', 'ready', 'away']
		}
	};
	const get = (id, days) => {
		if (id === 'away') return away(days ?? [5]);
		if (id === 'short') return minutes(45);
		if (id.startsWith('min')) return minutes(+id.slice(3));
		const a = { id, ...ANSWERS[id] };
		return a.change && !lines(a.change).length
			? {
					...a,
					change: null,
					word: 'Done',
					short: 'Your week already fits that.',
					text: 'Nothing more to change.'
				}
			: a;
	};
	const label = (id) => get(id).ask;
	/** Free text to an answer. First match wins. */
	function understand(raw) {
		const q = ` ${raw.toLowerCase().replace(/[’']/g, '')} `;
		const days = DAYS.flatMap((d, i) =>
			q.includes(d.toLowerCase()) || q.includes(` ${d.slice(0, 3).toLowerCase()} `) ? [i] : []
		);
		if (q.includes('weekend')) days.push(5, 6);
		if (q.includes('tomorrow')) days.push(4);
		const has = (...w) => w.some((x) => q.includes(x));
		const n = q.match(/(\d{2,3})\s*m/);
		const pick = () => {
			if (has(' ill', ' sick', 'fever', 'flu ', ' cold ')) return 'ill';
			if (has('hurt', 'pain', 'knee', 'injur')) return 'hurts';
			if (has('sleep', 'slept')) return 'sleep';
			if (n || has('short', 'less time', 'no time', 'half an hour', 'only have'))
				return n ? `min${Math.max(15, Math.min(90, +n[1]))}` : 'short';
			if (has('fade', 'slow down', 'blew up', 'died', 'so heavy')) return 'fade';
			if (has('next time', 'different')) return 'next';
			if (has(' eat', 'food', 'carb', 'drink', 'fuel', ' gel')) return 'eat';
			if (has('ftp', 'threshold')) return 'ftp';
			if (has('climb', 'faster')) return 'climb';
			if (has('ready', 'fondo', 'goal', 'finish')) return 'ready';
			if (has('fitter', 'fitness', 'progress', 'improv')) return 'fitter';
			if (has('great', 'more', 'extra', 'longer')) return 'great';
			if (has('too tired', ' form')) return 'form';
			if (has('tired', 'legs', 'easier', 'lighter')) return 'tired';
			if (days.length || has('cant', 'cannot', 'away', 'move', 'busy')) {
				if (!days.length) days.push(has('today') ? 3 : 5);
				return 'away';
			}
			if (has('today', 'why')) return 'today';
			return 'unknown';
		};
		const id = pick();
		return {
			...get(
				id,
				[...new Set(days)].filter((d) => d >= TODAY)
			),
			ask: raw.trim()
		};
	}

	/* ---------- Pictures: --p1 is the line, --p2 the quiet part, --p3 the point ---------- */
	const svg = (h, body, name) =>
		`<svg class="pic" viewBox="0 0 340 ${h}" role="img" aria-label="${name}">${body}</svg>`;
	const t = (x, y, s, o = '') => `<text x="${x}" y="${y}" ${o}>${s}</text>`;
	const path = (pts) =>
		pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
	const POWER = [
		182, 204, 211, 206, 208, 203, 209, 205, 200, 207, 204, 203, 196, 190, 194, 186, 188, 180, 183,
		176, 174, 161, 160, 154, 158, 155, 160
	];
	const PICS = {
		fade() {
			const y = (w) => 160 - (w - 120) * 1.35;
			const pts = POWER.map((w, i) => [4 + i * 12.77, y(w)]);
			return svg(
				166,
				`<rect x="0" y="${y(190)}" width="340" height="${y(145) - y(190)}" fill="var(--p2)"/>` +
					t(8, y(149), 'Planned') +
					`<path d="${path(pts)}" fill="none" stroke="var(--p1)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` +
					`<path d="${path(pts.slice(20))}" fill="none" stroke="var(--p3)" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>` +
					t(60, 26, '205 W', 'class="b"') +
					t(332, y(158) - 40, '158 W', 'text-anchor="end" class="b"') +
					t(4, 158, 'Start') +
					t(156, 158, '1 h', 'text-anchor="middle"') +
					t(336, 158, '2 h 15', 'text-anchor="end"'),
				'Power over the ride: 205 watts in the first hour, 158 in the last half hour, 145 to 190 planned'
			);
		},
		next: () =>
			svg(
				160,
				`<path d="M4 34 L150 34 C190 36 210 92 336 104" fill="none" stroke="var(--p2)" stroke-width="5" stroke-linecap="round"/>` +
					t(8, 22, 'Last Saturday', 'class="q"') +
					`<path d="M4 88 H190 C240 88 280 76 336 62" fill="none" stroke="var(--p3)" stroke-width="7" stroke-linecap="round"/>` +
					t(8, 116, '165 W', 'class="b"') +
					t(4, 152, 'Start') +
					t(336, 152, '2 h 30', 'text-anchor="end"'),
				'Start at 165 watts and finish stronger, instead of starting fast and fading'
			),
		climb: () =>
			svg(
				170,
				`<path d="M0 140 C90 132 120 96 190 74 S300 36 340 30 V150 H0Z" fill="var(--p2)"/><path d="M0 140 C90 132 120 96 190 74 S300 36 340 30" fill="none" stroke="var(--p1)" stroke-width="4"/>` +
					`<circle cx="262" cy="49" r="9" fill="var(--p1)"/><circle cx="318" cy="33" r="10" fill="var(--p3)"/>` +
					t(262, 26, '11:40', 'text-anchor="middle"') +
					t(330, 16, '11:00', 'text-anchor="end" class="b"') +
					t(4, 166, '3.2 km') +
					t(336, 166, '5%', 'text-anchor="end"'),
				'Your 11:40 against about 11:00 at 255 watts'
			),
		ready: () =>
			svg(
				180,
				LONG.map((m, i) => {
					const h = m * 0.56;
					const fill = i < 6 ? 'var(--p1)' : i === 6 ? 'var(--p3)' : 'var(--p2)';
					return `<rect x="${i * 19.4}" y="${150 - h}" width="14" height="${h}" rx="4" fill="${fill}"/>`;
				}).join('') +
					`<path d="M322 150 V96" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M322 96 l18 7 -18 8z" fill="var(--p3)"/>` +
					t(102, 60, '2 h 15', 'text-anchor="middle" class="b"') +
					t(262, 24, '3 h 30', 'text-anchor="middle" class="b"') +
					t(0, 174, 'November') +
					t(123, 174, 'Now', 'text-anchor="middle"') +
					t(340, 174, '7 March', 'text-anchor="end"'),
				'Longest ride per week: 2 hours 15 so far, 3 hours 30 in February'
			),
		fitter() {
			const v = [38, 38.6, 40, 39.6, 41.5, 43, 42.6, 44.8, 46, 45.4, 47.3, 48.8, 48.4, 50];
			const pts = v.map((f, i) => [6 + i * 24.6, 140 - (f - 36) * 7]);
			return svg(
				180,
				`<path d="${path(pts)} L326 150 L6 150Z" fill="var(--p2)"/><path d="${path(pts)}" fill="none" stroke="var(--p1)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>` +
					`<circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="9" fill="var(--p3)"/>` +
					t(6, 104, '38', 'class="b"') +
					t(300, 34, '50', 'text-anchor="end" class="b"') +
					t(4, 174, '9 November') +
					t(336, 174, 'Today', 'text-anchor="end"'),
				'Fitness from 38 on 9 November to 50 today'
			);
		},
		ftp: () =>
			svg(
				130,
				[
					['Now', 255, 'var(--p2)', 235],
					['Maybe', 263, 'var(--p3)', 270]
				]
					.map(
						([n, w, f, len], i) =>
							`<rect x="0" y="${8 + i * 62}" width="${len}" height="46" rx="12" fill="${f}"/>` +
							t(14, 37 + i * 62, n, i ? 'class="on"' : '') +
							t(len + 10, 38 + i * 62, `${w} W`, 'class="b"')
					)
					.join(''),
				'255 watts now, maybe 263'
			),
		form: () =>
			svg(
				120,
				[
					['Too much', 0, 84, 'var(--p2)'],
					['Building', 88, 164, 'var(--p1)'],
					['Fresh', 256, 84, 'var(--p2)']
				]
					.map(
						([n, x, w, f]) =>
							`<rect x="${x}" y="46" width="${w}" height="26" rx="8" fill="${f}"/>` +
							t(x + w / 2, 98, n, 'text-anchor="middle"')
					)
					.join('') +
					`<path d="M206 40 l-9 -14 h18z" fill="var(--p3)"/>` +
					t(206, 20, '−8', 'text-anchor="middle" class="b"'),
				'Form of minus 8 sits in the building part'
			),
		eat: () => {
			const bottle = (x) =>
				`<g transform="translate(${x} 14)"><rect x="14" y="0" width="14" height="12" rx="3" fill="var(--p1)"/><rect x="7" y="12" width="28" height="12" rx="4" fill="var(--p1)"/><rect x="2" y="24" width="38" height="84" rx="10" fill="var(--p2)"/><path d="M2 48 H40 V98 a10 10 0 0 1 -10 10 H12 a10 10 0 0 1 -10 -10Z" fill="var(--p3)"/></g>`;
			const gel = (x) =>
				`<g transform="translate(${x} 50)"><path d="M10 0 H22 V10 L30 18 V72 H2 V18 L10 10Z" fill="var(--p1)"/><rect x="2" y="34" width="28" height="18" fill="var(--p3)"/></g>`;
			return svg(
				160,
				bottle(6) +
					bottle(56) +
					gel(128) +
					gel(168) +
					`<path d="M232 62 C236 112 286 130 326 104 C330 100 327 95 321 96 C290 100 262 86 249 56 C246 49 231 52 232 62Z" fill="var(--p3)"/><path d="M234 60 l4 -14 9 2 0 10z" fill="var(--p1)"/>` +
					t(52, 150, '2 × 40 g', 'text-anchor="middle"') +
					t(164, 150, '2 × 25 g', 'text-anchor="middle"') +
					t(284, 150, '25 g', 'text-anchor="middle"'),
				'Two bottles of 40 grams, two gels of 25 grams and a banana of 25 grams'
			);
		},
		today: () => {
			let x = 0;
			return svg(
				160,
				WEEK[1].bars
					.map(([m, h]) => {
						const w = (m / 75) * 340;
						const out = `<rect x="${x.toFixed(1)}" y="${126 - h * 11}" width="${(w - 3).toFixed(1)}" height="${h * 11}" rx="5" fill="${h > 5 ? 'var(--p3)' : 'var(--p2)'}"/>`;
						x += w;
						return out;
					})
					.join('') +
					t(170, 24, '224 to 237 W', 'text-anchor="middle" class="b"') +
					t(0, 152, 'Start') +
					t(340, 152, '1 h 15', 'text-anchor="end"'),
				'Three hard blocks of 12 minutes at 224 to 237 watts'
			);
		}
	};
	const pic = (name) => (PICS[name] ? PICS[name]() : '');

	/** Seven days with a block per workout. What moved leaves a dashed outline behind. */
	function strip(list, { ghosts = true, tag = 'div' } = {}) {
		const cell = (d) => {
			const here = list.filter((w) => w.day === d && !w.gone);
			const left =
				ghosts && !here.length
					? list.filter((w) => w.was && (w.gone || w.day !== w.was.day) && w.was.day === d)
					: [];
			const block = (w, cls) => `<i class="blk k-${w.kind} ${cls}" style="--h:${w.min / 150}"></i>`;
			return `<${tag} class="day${d === TODAY ? ' now' : ''}" data-day="${d}"><span class="col">${left.map((w) => block(w.was, 'ghost')).join('')}${here.map((w) => block(w, `${w.was ? 'new' : ''} ${w.done ? 'done' : ''}`)).join('')}</span><b>${DAYS[d].slice(0, 3)}</b><small>${here.length ? time(here[0].min).replace(' h ', ':').replace(' h', ':00').replace(' min', '′') : ''}</small></${tag}>`;
		};
		return `<div class="strip" role="img" aria-label="${esc(
			list
				.filter((w) => !w.gone)
				.map((w) => `${DAYS[w.day]} ${w.name.toLowerCase()} ${time(w.min)}`)
				.join(', ')
		)}">${DAYS.map((_, d) => cell(d)).join('')}</div>`;
	}
	const profile = (bars) => {
		const sum = bars.reduce((s, b) => s + b[0], 0);
		return `<span class="profile" aria-hidden="true">${bars.map(([m, h]) => `<i class="${h > 5 ? 'up' : ''}" style="width:${(m / sum) * 100}%;height:${h * 11}%"></i>`).join('')}</span>`;
	};

	/* ---------- Icons ---------- */
	const ICONS = {
		home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
		coach: '<path d="m3 19 6.5-11 4 6.5 2-3L21 19z"/>',
		train: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
		rides: '<path d="M3 13h4l3-8 4 14 3-6h4"/>',
		me: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1-4 4-6 7.5-6s6.500 2 7.500 6"/>',
		send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
		stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
		plus: '<path d="M12 5v14M5 12h14"/>',
		close: '<path d="m6 6 12 12M18 6 6 18"/>',
		back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
		right: '<path d="m9 6 6 6-6 6"/>',
		down: '<path d="m6 9 6 6 6-6"/>',
		check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
		clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
		pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
		ask: '<path d="M4.500 5h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H12l-5 4v-4H4.500a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
		calendar:
			'<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>',
		legs: '<rect x="3" y="8" width="16" height="9" rx="2.500"/><path d="M21.500 11v3M6.500 11v3"/>',
		ill: '<path d="M10 14.500V5a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>',
		up: '<path d="M4 17 10 11l4 4 6-8M15 7h5v5"/>',
		flag: '<path d="M6 21V4l12 4-12 5"/>',
		food: '<path d="M10 3h4v3h-4zM8 6h8v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1zM8 12h8"/>',
		hurt: '<path d="M12 4 2.800 19.500h18.400zM12 10v4.500M12 17v.2"/>',
		sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
		bag: '<rect x="4" y="8" width="16" height="12" rx="2.500"/><path d="M9 8V5.500A1.500 1.500 0 0 1 10.500 4h3A1.500 1.500 0 0 1 15 5.500V8"/>',
		undo: '<path d="M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>',
		off: '<path d="M3 3l18 18M8.500 15.500a5 5 0 0 1 6 -.5M5 11.500a10 10 0 0 1 4-2.300M13 8.700a10 10 0 0 1 6 2.800"/>'
	};
	const FOR = {
		away: 'calendar',
		tired: 'legs',
		ill: 'ill',
		hurts: 'hurt',
		great: 'sun',
		short: 'clock',
		fade: 'rides',
		next: 'rides',
		toohard: 'rides',
		climb: 'coach',
		ready: 'flag',
		fitter: 'up',
		ftp: 'up',
		form: 'legs',
		eat: 'food',
		today: 'train',
		sleep: 'clock'
	};
	const icon = (name, size = 24, line = 2.2) =>
		`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ICONS[FOR[name]]}</svg>`;

	/* ---------- What every page needs ---------- */
	const $ = (s, root = document) => root.querySelector(s);
	const html = (s) => {
		const box = document.createElement('template');
		box.innerHTML = s.trim();
		return box.content.firstElementChild;
	};
	function nav(here = 'coach', go) {
		const tabs = [
			['home', 'Home'],
			['coach', 'Coach'],
			['train', 'Train'],
			['rides', 'Activities'],
			['me', 'Athlete']
		];
		$('.app-nav')?.remove();
		const el = html(
			`<nav class="app-nav" aria-label="Main">${tabs
				.map(([id, name]) => {
					const can = go?.[id];
					const tag = can ? 'button type="button"' : 'span';
					return `<${tag} data-tab="${id}" ${id === here ? 'data-here aria-current="page"' : ''}>${icon(id)}${name}</${can ? 'button' : 'span'}>`;
				})
				.join('')}</nav>`
		);
		el.onclick = (e) => go?.[e.target.closest('button')?.dataset.tab]?.();
		document.body.append(el);
	}
	function sheet(title, body, wire) {
		const d = html(
			`<dialog class="sheet" aria-labelledby="sheet-t"><div class="sheet-top"><h2 id="sheet-t" tabindex="-1">${title}</h2><button type="button" class="round" data-close aria-label="Close">${icon('close')}</button></div><div class="sheet-body">${body}</div></dialog>`
		);
		document.body.append(d);
		d.addEventListener('close', () => d.remove());
		d.addEventListener('click', (e) => {
			if (e.target === d || e.target.closest('[data-close]')) d.close();
		});
		wire?.(d);
		d.showModal();
		$('h2', d).focus();
		return d;
	}
	let timer;
	function toast(text, action, run) {
		$('.toast')?.remove();
		const el = html(
			`<div class="toast" role="status"><span>${esc(text)}</span>${action ? `<button type="button" data-undo>${action}</button>` : ''}</div>`
		);
		if (action)
			$('button', el).onclick = () => {
				el.remove();
				run();
			};
		document.body.append(el);
		clearTimeout(timer);
		timer = setTimeout(() => el.remove(), 6000);
	}
	/** What went along with a question: opens from the line under every answer. */
	const usedSheet = (a) =>
		sheet(
			'What was sent',
			`<ul class="used"><li><b>Your question</b><span>${esc(a.ask)}</span></li>${a.used.map(([n, v]) => `<li><b>${n}</b><span>${v}</span></li>`).join('')}</ul><p class="fine">To api.mistral.ai, with your own key. No routes, no name, no other rides. Not medical advice.</p>`
		);
	const usedLine = (a) =>
		a.used.length
			? `<button type="button" class="usedline" data-used>Used ${esc(low(a.used[0][0]))}${a.used.length > 1 ? ` and ${a.used.length - 1} more` : ''}</button>`
			: '';

	/* ---------- When there is no AI ---------- */
	const WHY = {
		new: ['ask', 'Connect Mistral to ask', 'Connect'],
		offline: ['off', 'No connection', 'Try again'],
		ride: ['train', 'AI is off while you ride', '']
	};
	/** The strip that takes the place of the question box, or null when AI is there. */
	function blocked(done) {
		const why = WHY[state];
		if (!why) return null;
		const el = html(
			`<div class="blocked">${icon(why[0], 22)}<b>${why[1]}</b>${why[2] ? `<button type="button" class="go" data-fix>${why[2]}</button>` : ''}</div>`
		);
		el.onclick = (e) => {
			if (!e.target.closest('[data-fix]')) return;
			if (state === 'new') connect(done);
			else {
				state = 'normal';
				done?.();
			}
		};
		return el;
	}
	const connect = (done) =>
		sheet(
			'Connect Mistral',
			`<ul class="used"><li><b>Goes to Mistral</b><span>Your question, and the parts of your training it is about</span></li><li><b>Stays here</b><span>Your key, routes, name and everything else</span></li><li><b>Costs</b><span>Mistral bills your own account</span></li></ul><label class="key" for="key">Your key<input id="key" value="demo key" readonly /></label><button type="button" class="go wide" data-connect>Connect</button><p class="fine">Not medical advice. Off during a ride.</p>`,
			(d) => {
				$('[data-connect]', d).onclick = async (e) => {
					e.target.textContent = 'Checking…';
					await wait(700);
					state = 'normal';
					d.close();
					toast('Connected');
					done?.();
				};
			}
		);
	/** True when a question may go out; otherwise says why, and runs `then` once it can. */
	function ready(then) {
		if (state === 'new') connect(then);
		else if (state === 'offline')
			toast('No connection', 'Try again', () => ((state = 'normal'), then?.()));
		else if (state === 'ride') toast('AI is off while you ride');
		else return true;
		return false;
	}
	/** Ask: reports each thing it reads, then answers. In state "fail" the first try breaks off. */
	async function ask(answer, onRead) {
		$('.toast')?.remove();
		for (const [name] of answer.used.length ? answer.used : [['']]) {
			onRead?.(name);
			await wait(420);
		}
		await wait(250);
		if (state === 'fail') {
			state = 'normal';
			throw new Error('Mistral did not answer');
		}
		return answer;
	}
	/** Write text word by word, as it would stream in. */
	async function type(el, text) {
		if (still) {
			el.textContent = text;
			return;
		}
		el.textContent = '';
		for (const word of text.split(' ')) {
			if (!el.isConnected) return;
			el.append(`${el.textContent ? ' ' : ''}${word}`);
			await wait(28);
		}
	}
	return {
		$,
		html,
		esc,
		time,
		wait,
		still,
		DAYS,
		TODAY,
		FTP,
		WEEK,
		log,
		total,
		after,
		lines,
		list,
		keep,
		undo,
		away,
		minutes,
		get,
		label,
		low,
		understand,
		pic,
		POWER,
		strip,
		profile,
		icon,
		nav,
		sheet,
		toast,
		usedSheet,
		usedLine,
		blocked,
		ready,
		ask,
		type,
		connect,
		get week() {
			return week;
		},
		get state() {
			return state;
		}
	};
})();
