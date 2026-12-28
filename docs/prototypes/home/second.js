// SPDX-License-Identifier: Apache-2.0
// Shared by home prototypes 11 to 15: the chosen color scheme, today's menu and the parts that all
// five need. Load after core.js.
globalThis.S = (() => {
	const { $, hm, icon, line } = H;
	const wanted = new URLSearchParams(location.search).get('scheme');
	const night = matchMedia('(prefers-color-scheme: dark)');
	const dress = () =>
		(document.documentElement.dataset.colorScheme = wanted ?? (night.matches ? 'slate' : 'sage'));
	dress();
	night.addEventListener('change', dress);

	const path = (d) => line(`<path d="${d}"/>`, 22, 1.8);
	const NAV = [
		['Home', 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5', 'tab'],
		['Coach', 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', 'tab'],
		['Calendar', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', 'wide'],
		['Train', 'M13 2L4 14h7l-1 8 9-12h-7z', 'tab train'],
		['Library', 'M4 5h4v15H4zM10 5h4v15h-4zM16.5 5.5l3.8-1 3.2 14-3.8 1z', 'wide'],
		['Activities', 'M3 12h4l3-7 4 14 3-7h4', 'tab'],
		['Climbs', 'M2 20l7-12 4 6 3-4 6 10z', 'wide'],
		['Heatmap', 'M3 7h18M3 12h18M3 17h18M7 3v18M12 3v18M17 3v18', 'wide'],
		['Athlete', 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM4 21a8 8 0 0 1 16 0', 'tab'],
		['Time machine', 'M4.4 13.5a8 8 0 1 0 1.2-6L4 9.5M4 4.5v5h5M12.5 8v5l3.2 2', 'wide']
	];
	$('.app-nav').innerHTML = NAV.map(
		([name, d, kind]) =>
			`<span class="${kind}"${name === 'Home' ? ' data-here' : ''}>${kind.includes('train') ? `<i>${path(d)}</i><em class="wide">Train</em>` : `${path(d)}${name}`}</span>`
	).join('');

	// ?as=easy|long|medium|run shows another kind of day.
	const kinds = {
		hard: ['ride', 'hard', 75],
		easy: ['ride', 'easy', 60],
		long: ['ride', 'easy', 150],
		medium: ['ride', 'medium', 75],
		run: ['run', 'easy', 45]
	};
	const as = kinds[new URLSearchParams(location.search).get('as')];
	if (as) H.use(H.build(...as), true);

	const { goal, form, last, known } = H;
	const next = () => H.next();
	/** Lower case at the start only: the W of watts stays. */
	const low = (text) => text[0].toLowerCase() + text.slice(1);
	/** Title, line and buttons of today, the same words as the app's own Home. */
	const today = () => {
		const s = H.session();
		const go = (attr, text, start) =>
			`<button type="button" class="go" ${attr}>${start ? icon.play() : ''}${text}</button>`;
		const quiet = (attr, text) => `<button type="button" class="go quiet" ${attr}>${text}</button>`;
		return {
			train: () => ({
				title: s.title,
				line: `${hm(s.min)}, ${low(s.detail)}`,
				act: go('data-start', 'Start', true) + quiet('data-change', 'Change')
			}),
			done: () => ({
				title: 'Done',
				line: `${hm(last.min)}, ${low(last.line)}`,
				act: go('data-last', 'See the ride')
			}),
			rest: () => ({
				title: 'Rest day',
				line: next() ? `${H.when(next())}: ${low(next().s.title)}, ${hm(next().s.min)}` : '',
				act: quiet('data-change', 'Ride anyway')
			}),
			new: () => ({
				title: 'Your first ride',
				line: 'No plan needed',
				act: go('data-start', 'Start', true) + quiet('data-change', 'Pick one')
			})
		}[H.phase()]();
	};
	const short = (min) =>
		min < 60 ? String(min) : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
	/** The seven days of this week as rings. */
	const week = () =>
		H.days
			.slice(0, 7)
			.map((d) => {
				const min = d.did?.min ?? d.s?.min;
				const kind = `${d.did ? 'did' : ''} ${min ? '' : 'off'} ${d.i === H.T ? 'now' : ''}`;
				const said = `${d.name}: ${d.did ? 'done, ' : ''}${d.s ? `${d.s.title}, ${hm(min)}` : 'rest'}`;
				return `<button type="button" ${d.did && d.did === last ? 'data-last' : `data-day="${d.i}"`} class="${kind}" aria-label="${said}"><i>${d.did ? icon.check(18) : min ? short(min) : ''}</i>${d.short}</button>`;
			})
			.join('');
	/** This week, form, last ride and goal, each [id, attribute, name, value, small]. */
	const facts = () => {
		const w = H.week();
		return known
			? [
					['week', 'data-go="Calendar"', 'This week', hm(w.done), `of ${hm(w.plan)}`],
					['form', 'data-form', 'Form', form.word, H.minus(form.form)],
					['last', 'data-last', last.word, `${last.km} km`, last.title],
					...(goal ? [['goal', 'data-go="Coach"', goal.name, `${goal.days} days`, goal.date]] : [])
				]
			: [
					['goal', 'data-go="Coach"', 'Goal', 'Make a plan', ''],
					['last', 'data-go="Import"', 'Old rides', 'Add them', '']
				];
	};
	/** The same as rows, for the panel on wide screens. */
	const rows = (leave = []) =>
		`<div class="rows${known ? '' : ' first'}">${facts()
			.filter(([id]) => !leave.includes(id))
			.map(
				([, attr, name, value, small]) =>
					`<button type="button" ${attr}><span>${name}</span><b>${value}${name === 'This week' ? ` ${small}` : ''}</b></button>`
			)
			.join('')}</div>`;
	/** Repaints when the element changes size. */
	const fit = (el, paint) => new ResizeObserver(paint).observe(el);
	return { low, today, week, facts, rows, fit, short };
})();
