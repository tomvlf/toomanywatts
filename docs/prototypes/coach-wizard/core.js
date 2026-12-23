// SPDX-License-Identifier: Apache-2.0
// Shared by the ten coach wizard prototypes: goals, a sample rider, a small illustrative planner
// and the pieces every variant needs (calendar, options sheet, end screen).
// Goal numbers are the approved ones from coaching/domain/services/goal-templates.ts. The rider
// and the week-by-week plan are samples: this is not the app's planner and nothing is saved.
window.TMW = (() => {
	const DAY = 864e5;
	const WEEK = [1, 2, 3, 4, 5, 6, 0];
	const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const today = new Date();
	today.setHours(12, 0, 0, 0);
	const add = (date, days) => {
		const next = new Date(date);
		next.setDate(next.getDate() + days);
		return next;
	};
	const iso = (d) =>
		`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	const parse = (text) => {
		const [y, m, d] = text.split('-').map(Number);
		return new Date(y, m - 1, d, 12);
	};
	const date = (d, options) => d.toLocaleDateString('en-GB', options);
	const short = (d) => date(d, { weekday: 'short', day: 'numeric', month: 'short' });
	const long = (d) => date(d, { weekday: 'long', day: 'numeric', month: 'long' });
	// Non-breaking spaces: a time never splits over two lines.
	const hm = (min) =>
		min < 60
			? `${min}\u00a0min`
			: `${Math.floor(min / 60)}\u00a0h${min % 60 ? `\u00a0${String(min % 60).padStart(2, '0')}` : ''}`;
	const list = (items) =>
		items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

	const GOALS = [
		{
			id: 'gran-fondo',
			name: 'Gran fondo',
			size: '120 km',
			sport: 'ride',
			week: 540,
			long: 240,
			fast: { week: 660, long: 300 }
		},
		{ id: 'century', name: '100 km ride', size: 'One day', sport: 'ride', week: 540, long: 240 },
		{
			id: 'holiday-rides',
			name: 'Holiday rides',
			size: '60 km a day',
			sport: 'ride',
			week: 180,
			long: 120
		},
		{
			id: 'mountain-stage-5',
			name: 'Mountain stage race',
			size: '5 days',
			sport: 'ride',
			week: 720,
			long: 300,
			stages: 5
		},
		{
			id: 'half-marathon',
			name: 'Half marathon',
			size: '21 km',
			sport: 'run',
			week: 240,
			long: 110
		},
		{ id: 'marathon', name: 'Marathon', size: '42 km', sport: 'run', week: 360, long: 180 },
		{
			id: 'trail-stage-5',
			name: 'Trail stage race',
			size: '5 days',
			sport: 'run',
			week: 360,
			long: 150,
			stages: 5
		},
		{ id: 'fitness', name: 'Get fitter', size: 'No event', sport: 'ride', fitness: true }
	];
	// The sample rider's last eight weeks.
	const HISTORY = {
		ride: { week: 340, long: 170, days: [2, 4, 6, 0] },
		run: { week: 110, long: 60, days: [2, 4, 6] }
	};

	const fresh = (over = {}) => ({
		goal: null,
		fast: false,
		date: null,
		start: today,
		days: [...HISTORY.ride.days],
		minutes: { 1: 60, 2: 60, 3: 60, 4: 75, 5: 60, 6: 180, 0: 120 },
		sports: {},
		priority: 'B',
		shape: 'Linear',
		...over
	});
	const goalOf = (s) => {
		const goal = GOALS.find((g) => g.id === s.goal);
		return goal && s.fast && goal.fast ? { ...goal, ...goal.fast } : goal;
	};
	const ordered = (days) => WEEK.filter((d) => days.includes(d));
	const weeksUntil = (s) => (s.date ? Math.ceil((s.date - s.start) / DAY / 7) : 0);
	const round5 = (n) => Math.round(n / 5) * 5;

	/** Which session each chosen day gets: one long day, up to two hard days, the rest easy. */
	function roles(days, stages) {
		const chosen = ordered(days);
		const longDay = [6, 0].find((d) => chosen.includes(d)) ?? chosen.at(-1);
		const wanted = stages ? 3 : chosen.length >= 4 ? 2 : chosen.length >= 2 ? 1 : 0;
		const at = (d) => WEEK.indexOf(d);
		const hard = [];
		for (const d of chosen)
			if (d !== longDay && hard.length < wanted)
				if (stages || [...hard, longDay].every((h) => Math.abs(at(h) - at(d)) > 1)) hard.push(d);
		return chosen.map((day) => ({
			day,
			role: day === longDay ? 'long' : hard.includes(day) ? 'hard' : 'easy'
		}));
	}

	/** An illustrative season: volume climbs about 7% a week, eases every fourth, then tapers. */
	function plan(s) {
		const goal = goalOf(s);
		const count = weeksUntil(s);
		if (!goal || !s.date || count < 1 || !s.days.length) return null;
		const past = HISTORY[goal.sport];
		const slots = roles(s.days, goal.stages);
		const limit = (d) => (goal.fitness ? s.minutes[d] : Infinity);
		const longCap = goal.fitness ? limit(slots.find((x) => x.role === 'long').day) : goal.long;
		const need = goal.fitness ? s.days.reduce((sum, d) => sum + s.minutes[d], 0) : goal.week;
		const taper = Math.min({ A: 2, B: 1, C: 0 }[s.priority], Math.floor(count / 4));
		let level = Math.min(past.week, need);
		let far = Math.min(past.long, longCap);
		const weeks = [];
		for (let i = 0; i < count; i++) {
			const left = count - i;
			const tapering = left <= taper;
			const easier = !tapering && i % 4 === 3 && left > 1;
			const share = tapering ? (left === 1 ? 0.5 : 0.7) : easier ? 0.7 : 1;
			const target = level * share;
			const longest = Math.min(
				longCap,
				slots.length === 1 ? target : Math.min(far * share, target * 0.6)
			);
			const rest = Math.max(0, target - longest);
			const weight = slots.reduce((sum, x) => sum + { long: 0, hard: 1, easy: 1.15 }[x.role], 0);
			const sessions = slots.map((x) => {
				const raw = x.role === 'long' ? longest : (rest * { hard: 1, easy: 1.15 }[x.role]) / weight;
				const cap = x.role === 'hard' ? 105 : goal.sport === 'run' ? 80 : 165;
				return {
					...x,
					minutes: Math.max(
						25,
						round5(Math.min(raw, x.role === 'long' ? longCap : cap, limit(x.day)))
					)
				};
			});
			const done = i / Math.max(1, count - taper);
			weeks.push({
				n: i + 1,
				start: add(s.start, i * 7),
				phase: tapering ? 'Taper' : done < 0.45 ? 'Base' : done < 0.8 ? 'Build' : 'Peak',
				easier,
				sessions,
				minutes: sessions.reduce((sum, x) => sum + x.minutes, 0)
			});
			if (!easier && !tapering) {
				level = Math.min(need, level * 1.07);
				far = Math.min(longCap, far * 1.07);
			}
		}
		const peak = weeks.reduce((a, b) => (b.minutes > a.minutes ? b : a));
		const longest = Math.max(...weeks.flatMap((w) => w.sessions.map((x) => x.minutes)));
		const enough = goal.fitness || (peak.minutes >= need * 0.9 && longest >= goal.long * 0.9);
		return {
			goal,
			weeks,
			count,
			peak,
			longest,
			need,
			past,
			slots,
			enough,
			total: weeks.reduce((sum, w) => sum + w.minutes, 0)
		};
	}

	/** The smallest change that closes the gap: one more day, else a later date. */
	function advice(s) {
		const now = plan(s);
		if (!now || now.enough) return null;
		for (const d of [3, 0, 6, 5, 1, 2, 4])
			if (!s.days.includes(d) && plan({ ...s, days: [...s.days, d] }).enough)
				return { text: `Add ${NAMES[d]}`, apply: () => s.days.push(d) };
		return null;
	}

	/** One plain sentence on what the plan reaches; a gap is stated, never hidden. */
	function verdict(s) {
		const p = plan(s);
		if (!p) return null;
		const reach = `Builds to ${hm(p.peak.minutes)} a week, longest ${verb(p.goal)} ${hm(p.longest)}.`;
		if (p.enough) return { ok: true, text: reach };
		const short = p.peak.minutes < p.need * 0.9;
		return {
			ok: false,
			text: short
				? `Builds to ${hm(p.peak.minutes)} a week. This goal asks for ${hm(p.need)}.`
				: `Longest ${verb(p.goal)} reaches ${hm(p.longest)}. This goal asks for ${hm(p.goal.long)}.`,
			fix: advice(s)
		};
	}

	const firstSession = (s, p) => {
		for (let i = 1; i < 9; i++) {
			const day = add(s.start, i);
			const session = p.weeks[0].sessions.find((x) => x.day === day.getDay());
			if (session) return { ...session, date: day };
		}
		return null;
	};
	const ROLE = { long: 'Long', hard: 'Hard', easy: 'Easy' };
	const verb = (goal) => (goal.sport === 'run' ? 'run' : 'ride');

	const svg = (body, box = 24) =>
		`<svg viewBox="0 0 ${box} ${box}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
	const ICON = {
		ride: svg(
			'<circle cx="5.5" cy="16.5" r="3.7"/><circle cx="18.5" cy="16.5" r="3.7"/><path d="M5.5 16.5 9 9.5h6l3.5 7M9 9.500l3.5 7L15 9.500M8 7.500h2.500M15 9.5 14.2 6.500h2.3"/>'
		),
		run: svg(
			'<circle cx="14.5" cy="4.5" r="1.9"/><path d="M8 10.5 11.5 8l3.5 1.5 1 3 3 .5M12.5 9.5 11 14l3.5 2.5.5 5M11 14l-2 3.500H4.5"/>'
		),
		fitness: svg('<path d="M3 17.5 8.5 12l4 3.500L21 7M15.5 7H21v5.5"/>'),
		mountain: svg('<path d="M2.5 19 9 7.500l4 6.5 2.5-3.500L21.5 19z"/>'),
		sun: svg(
			'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.400M18.4 5.6 17 7M7 17l-1.4 1.4"/>'
		),
		flag: svg('<path d="M6 21V4h11l-2.5 4L17 12H6"/>'),
		check: svg('<path d="m5 12.5 4.5 4.500L19 7.5"/>'),
		back: svg('<path d="M15 5l-7 7 7 7"/>'),
		next: svg('<path d="m9 5 7 7-7 7"/>'),
		down: svg('<path d="m5 9 7 7 7-7"/>'),
		plus: svg('<path d="M12 5v14M5 12h14"/>'),
		minus: svg('<path d="M5 12h14"/>'),
		close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
		tune: svg(
			'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
		)
	};
	const goalIcon = (g) =>
		ICON[
			g.fitness ? 'fitness' : g.stages ? 'mountain' : g.id === 'holiday-rides' ? 'sun' : g.sport
		];

	/** A month grid. `value` may be null; `marks(date)` returns extra HTML for a day. */
	function calendar(host, { value, min = add(today, 7), pick }) {
		let view = new Date((value ?? add(today, 112)).getTime());
		view.setDate(1);
		const draw = (focus) => {
			const pad = (view.getDay() + 6) % 7;
			const size = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
			const first = view.getFullYear() === min.getFullYear() && view.getMonth() === min.getMonth();
			host.innerHTML = `<div class="cal"><div class="cal-top">
				<button type="button" data-go="-1" aria-label="Previous month" ${first ? 'disabled' : ''}>${ICON.back}</button>
				<strong aria-live="polite">${date(view, { month: 'long', year: 'numeric' })}</strong>
				<button type="button" data-go="1" aria-label="Next month">${ICON.next}</button></div>
				<div class="cal-grid">${WEEK.map((d) => `<span class="cal-dow">${NAMES[d].slice(0, 2)}</span>`).join('')}
				${'<span></span>'.repeat(pad)}${Array.from({ length: size }, (_, i) => {
					const d = new Date(view.getFullYear(), view.getMonth(), i + 1, 12);
					const on = value && iso(d) === iso(value);
					return `<button type="button" data-date="${iso(d)}" aria-label="${long(d)}" aria-pressed="${!!on}" ${d < min ? 'disabled' : ''}>${i + 1}</button>`;
				}).join('')}</div></div>`;
			if (focus) host.querySelector(focus)?.focus();
		};
		host.onclick = (event) => {
			const go = event.target.closest('[data-go]');
			const day = event.target.closest('[data-date]');
			if (go) {
				view.setMonth(view.getMonth() + Number(go.dataset.go));
				draw(`[data-go="${go.dataset.go}"]`);
			} else if (day) {
				value = parse(day.dataset.date);
				draw(`[data-date="${day.dataset.date}"]`);
				pick(value);
			}
		};
		draw();
		return {
			show: (d) => {
				value = d;
				view = new Date(d.getTime());
				view.setDate(1);
				draw();
			}
		};
	}

	/** Seven day toggles; `fitness` goals also set the most minutes for each chosen day. */
	function dayPicker(host, s, change) {
		const draw = (focus) => {
			const goal = goalOf(s);
			host.innerHTML = `<div class="days" role="group" aria-label="Training days">${WEEK.map(
				(d) =>
					`<button type="button" data-day="${d}" aria-pressed="${s.days.includes(d)}" aria-label="${NAMES[d]}">${NAMES[d].slice(0, 3)}</button>`
			).join('')}</div>${goal?.fitness ? minuteRows(s) : ''}`;
			if (focus) host.querySelector(focus)?.focus();
		};
		host.onclick = (event) => {
			const day = event.target.closest('[data-day]');
			const step = event.target.closest('[data-step]');
			if (day) {
				const d = Number(day.dataset.day);
				s.days = s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d];
				draw(`[data-day="${d}"]`);
			} else if (step) {
				const d = Number(step.dataset.for);
				s.minutes[d] = Math.min(360, Math.max(30, s.minutes[d] + Number(step.dataset.step)));
				draw(`[data-for="${d}"][data-step="${step.dataset.step}"]`);
			} else return;
			change();
		};
		draw();
		return draw;
	}
	const minuteRows = (s) =>
		`<ul class="mins" aria-label="Most time per day">${ordered(s.days)
			.map(
				(d) =>
					`<li><span>${NAMES[d]}</span><span class="stepper"><button type="button" data-step="-15" data-for="${d}" aria-label="${NAMES[d]}, 15 minutes less">${ICON.minus}</button><output>${hm(s.minutes[d])}</output><button type="button" data-step="15" data-for="${d}" aria-label="${NAMES[d]}, 15 minutes more">${ICON.plus}</button></span></li>`
			)
			.join('')}</ul>`;

	/** A bottom sheet on phones, a centred dialog on wide screens. */
	function sheet(title, fill, closed = () => {}) {
		const box = document.createElement('dialog');
		box.className = 'sheet';
		box.innerHTML = `<div class="sheet-top"><h2>${title}</h2><button type="button" class="icon" data-close aria-label="Close">${ICON.close}</button></div><div class="sheet-body"></div>`;
		document.body.append(box);
		fill(box.querySelector('.sheet-body'), () => box.close());
		box.addEventListener('click', (event) => {
			if (event.target === box || event.target.closest('[data-close]')) box.close();
		});
		box.addEventListener('close', () => {
			box.remove();
			closed();
		});
		box.showModal();
	}
	const goalButtons = (s) =>
		GOALS.map(
			(g) =>
				`<button type="button" data-goal="${g.id}" aria-pressed="${s.goal === g.id}"><i>${goalIcon(g)}</i><b>${g.name}</b><small>${g.size}</small></button>`
		).join('');
	const pickGoal = (s, change) =>
		sheet('What are you training for?', (body, close) => {
			body.innerHTML = `<div class="goals">${goalButtons(s)}</div>`;
			body.onclick = (event) => {
				const b = event.target.closest('[data-goal]');
				if (!b) return;
				s.goal = b.dataset.goal;
				close();
				change();
			};
		});
	const SPANS = [8, 12, 16, 24];
	const pickDate = (s, change) =>
		sheet(goalOf(s)?.fitness ? 'Train until' : 'When is it?', (body, close) => {
			body.innerHTML = `<div class="chips">${SPANS.map((w) => `<button type="button" data-weeks="${w}">${w} weeks</button>`).join('')}</div><div data-cal></div>`;
			const done = (d) => {
				s.date = d;
				close();
				change();
			};
			calendar(body.querySelector('[data-cal]'), { value: s.date, pick: done });
			body.addEventListener('click', (event) => {
				const b = event.target.closest('[data-weeks]');
				if (b) done(add(s.start, b.dataset.weeks * 7));
			});
		});
	const pickDays = (s, change) =>
		sheet('Which days can you train?', (body, close) => {
			body.innerHTML =
				'<div data-days></div><button type="button" class="primary" data-done>Done</button>';
			const button = body.querySelector('[data-done]');
			dayPicker(body.querySelector('[data-days]'), s, () => {
				button.disabled = !s.days.length;
				change();
			});
			button.onclick = close;
		});

	/** Everything today's form asks that has a sound default: it stays one tap away. */
	const options = (s, change) =>
		sheet('More options', (body) => {
			const goal = goalOf(s);
			const radio = (key, title, items) =>
				`<fieldset><legend>${title}</legend><div class="chips">${items.map(([value, label]) => `<button type="button" data-key="${key}" data-value="${value}" aria-pressed="${String(s[key]) === String(value)}">${label}</button>`).join('')}</div></fieldset>`;
			const draw = () => {
				body.innerHTML =
					(goal?.fast
						? radio('fast', 'Aim', [
								[false, 'Finish'],
								[true, 'Go for a time']
							])
						: '') +
					`<label class="field">Start on<input type="date" id="start" min="${iso(today)}" value="${iso(s.start)}"></label>` +
					(goal?.fitness
						? radio('priority', 'How important is it?', [
								['A', 'Biggest goal'],
								['B', 'Important'],
								['C', 'Just a training day']
							]) +
							radio(
								'shape',
								'Season shape',
								['Linear', 'Block', 'Reverse-linear', 'Polarized', 'Pyramidal'].map((x) => [x, x])
							) +
							`<fieldset><legend>Sport per day</legend><div class="sports">${ordered(s.days)
								.map(
									(d) =>
										`<button type="button" data-sport="${d}">${NAMES[d]} <i>${ICON[s.sports[d] ?? 'ride']}</i>${s.sports[d] === 'run' ? 'Run' : 'Ride'}</button>`
								)
								.join('')}</div></fieldset>`
						: '');
				body.querySelector('#start').onchange = (event) => {
					if (event.target.value) s.start = parse(event.target.value);
					change();
				};
			};
			body.onclick = (event) => {
				const b = event.target.closest('[data-key]');
				const sport = event.target.closest('[data-sport]');
				if (b)
					s[b.dataset.key] =
						b.dataset.key === 'fast' ? b.dataset.value === 'true' : b.dataset.value;
				else if (sport)
					s.sports[sport.dataset.sport] = s.sports[sport.dataset.sport] === 'run' ? 'ride' : 'run';
				else return;
				const again = b
					? `[data-key="${b.dataset.key}"][data-value="${b.dataset.value}"]`
					: `[data-sport="${sport.dataset.sport}"]`;
				draw();
				body.querySelector(again)?.focus();
				change();
			};
			draw();
		});

	/** The end of every flow: what happens next, not a celebration. */
	function finish(s, title = 'Plan created') {
		const p = plan(s);
		if (!p) return;
		const next = firstSession(s, p);
		const box = document.createElement('dialog');
		box.className = 'finish';
		box.innerHTML = `<div><span class="tick">${ICON.check}</span><h2>${title}</h2>
			<p>${p.goal.name}, ${short(s.date)}</p>
			<div class="next"><small>First session</small><b>${long(next.date)}</b><span>${hm(next.minutes)}, ${ROLE[next.role].toLowerCase()} ${verb(p.goal)}</span></div>
			<button type="button" class="primary" data-again>Try again</button><small class="note">Prototype with sample data. Nothing was saved.</small></div>`;
		document.body.append(box);
		box.querySelector('[data-again]').onclick = () => location.reload();
		box.showModal();
	}

	/** Bars for the season; each week's height is its minutes. */
	const bars = (p, at = -1) => {
		const top = Math.max(...p.weeks.map((w) => w.minutes));
		return `<div class="bars" role="img" aria-label="${p.count} weeks, building to ${hm(p.peak.minutes)} in week ${p.peak.n}">${p.weeks
			.map(
				(w) =>
					`<i data-phase="${w.phase}" ${w.easier ? 'data-easier' : ''} ${w.n - 1 === at ? 'data-at' : ''} style="height:${Math.round((w.minutes / top) * 100)}%"></i>`
			)
			.join('')}</div>`;
	};
	const phases = (p) =>
		['Base', 'Build', 'Peak', 'Taper']
			.map((name) => ({ name, weeks: p.weeks.filter((w) => w.phase === name).length }))
			.filter((x) => x.weeks);

	return {
		DAY,
		WEEK,
		NAMES,
		GOALS,
		HISTORY,
		SPANS,
		ICON,
		ROLE,
		today,
		add,
		iso,
		parse,
		date,
		short,
		long,
		hm,
		list,
		fresh,
		goalOf,
		ordered,
		weeksUntil,
		plan,
		advice,
		verdict,
		firstSession,
		verb,
		goalIcon,
		goalButtons,
		calendar,
		dayPicker,
		sheet,
		pickGoal,
		pickDate,
		pickDays,
		options,
		finish,
		bars,
		phases
	};
})();
