// SPDX-License-Identifier: Apache-2.0
// Shared by the ten calendar prototypes: an invented year of training, a 17-week plan to a gran
// fondo, the day card, and one way to move a workout that every page uses (drag it, or tap Move).
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- global C is used by the prototype HTML pages
const C = (() => {
	const state = new URLSearchParams(location.search).get('state') ?? 'normal';
	const TODAY = state === 'rest' ? '2026-12-25' : '2026-12-24';
	const GOAL = '2027-03-07';
	const planned = state !== 'noplan' && state !== 'new';
	const ms = (d) => Date.parse(d + 'T00:00:00Z');
	const iso = (t) => new Date(t).toISOString().slice(0, 10);
	const add = (d, n) => iso(ms(d) + n * 864e5);
	const gap = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
	const dow = (d) => (new Date(ms(d)).getUTCDay() + 6) % 7;
	const monday = (d) => add(d, -dow(d));
	const say = (d, o) => new Date(ms(d)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
	const range = (from, n) => Array.from({ length: n }, (_, i) => add(from, i));
	const rng = (seed) => () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

	/* ---------- Sample data ---------- */
	// [minutes, height] blocks of each kind of workout.
	const HARD = [
		[
			'Sweet spot, 3 × 12 min',
			[
				[12, 3],
				[12, 7],
				[5, 2],
				[12, 7],
				[5, 2],
				[12, 7],
				[10, 2]
			]
		],
		[
			'Threshold, 4 × 8 min',
			[
				[12, 3],
				[8, 8],
				[4, 2],
				[8, 8],
				[4, 2],
				[8, 8],
				[4, 2],
				[8, 8],
				[10, 2]
			]
		],
		[
			'Climbing, 5 × 5 min',
			[
				[14, 3],
				[5, 9],
				[5, 2],
				[5, 9],
				[5, 2],
				[5, 9],
				[5, 2],
				[5, 9],
				[5, 2],
				[5, 9],
				[10, 2]
			]
		]
	];
	const KINDS = {
		easy: [
			'Easy ride',
			'ride',
			'easy',
			'Steady',
			[
				[8, 2],
				[44, 4],
				[8, 2]
			]
		],
		hard: ['Hard ride', 'ride', 'hard'],
		long: [
			'Long ride',
			'ride',
			'long',
			'Steady, with hills',
			[
				[15, 3],
				[35, 4],
				[10, 6],
				[30, 4],
				[10, 6],
				[35, 4],
				[15, 3]
			]
		],
		run: [
			'Easy run',
			'run',
			'easy',
			'Steady',
			[
				[6, 3],
				[30, 4],
				[6, 3]
			]
		],
		strength: ['Strength', 'strength', 'other', 'Legs and core', null],
		swim: ['Swim', 'swim', 'other', 'Pool', null]
	};
	const items = [];
	const put = (date, kind, min, done, detail) => {
		const [name, sport, effort, text, bars] = KINDS[kind];
		const set = kind === 'hard' ? HARD[detail % 3] : [text, bars];
		items.push({
			id: 'w' + items.length,
			date,
			kind,
			name,
			sport,
			effort,
			detail: set[0],
			bars: set[1],
			min,
			done,
			status: done != null ? 'done' : date < TODAY ? 'missed' : 'planned'
		});
	};
	// Minutes a week: easy ride Tuesday, hard Thursday, long Saturday, run Sunday, strength Wednesday.
	const PLAN = [
		[45, 60, 90, 40, 0],
		[60, 60, 105, 45, 30],
		[60, 70, 120, 45, 30],
		[45, 45, 90, 30, 0],
		[60, 70, 120, 50, 30],
		[60, 75, 135, 50, 30],
		[60, 75, 150, 60, 0],
		[45, 45, 105, 40, 0],
		[75, 80, 150, 65, 30],
		[75, 80, 165, 60, 30],
		[75, 90, 180, 60, 30],
		[45, 50, 110, 40, 0],
		[75, 90, 195, 60, 30],
		[75, 90, 210, 60, 30],
		[60, 90, 210, 50, 0],
		[60, 60, 120, 40, 0],
		[45, 30, 0, 0, 0]
	];
	const START = '2026-11-09';
	{
		const r = rng(77);
		const about = (m) => Math.round(m * (0.93 + r() * 0.15));
		if (state !== 'new') {
			// The year before the plan, without one: whatever got done.
			for (let d = '2026-01-01'; d < (planned ? START : TODAY); d = add(d, 1)) {
				const day = dow(d);
				const grow = d > '2026-08-09' && d < '2026-08-20' ? 0 : 0.8 + +d.slice(5, 7) * 0.012;
				const yes = (p) => r() < p * grow;
				if (day === 1 && yes(0.8)) put(d, 'easy', null, about(55));
				if (day === 2 && yes(0.35)) put(d, 'strength', null, about(32));
				if (day === 3 && yes(0.75)) put(d, 'hard', null, about(66), +d.slice(8));
				if (day === 4 && yes(0.2)) put(d, 'swim', null, about(40));
				if (day === 5 && yes(0.9)) put(d, 'long', null, about(d === '2026-06-13' ? 290 : 135));
				if (day === 6 && yes(0.6)) put(d, 'run', null, about(48));
			}
			if (planned)
				PLAN.forEach((mins, week) => {
					const mon = add(START, week * 7);
					[
						['easy', 1],
						['hard', 3],
						['long', 5],
						['run', 6],
						['strength', 2]
					].forEach(([kind, on], i) => {
						const date = add(mon, on);
						if (!mins[i]) return;
						const missed = date === '2026-11-29' || date === '2026-12-03';
						const past = date < TODAY && !(date === '2026-12-24' && state === 'rest');
						const done = missed || !past ? null : date === '2026-12-22' ? 62 : about(mins[i]);
						put(date, kind, mins[i], done, week);
					});
					if (week === 5) put(add(mon, 4), 'swim', null, 41);
				});
			if (state === 'rest' || state === 'done') {
				const today = items.find((i) => i.date === '2026-12-24');
				if (today) Object.assign(today, { done: 77, status: 'done' });
			}
			if (state === 'done' && planned) items.find((i) => i.date === '2026-12-24').status = 'done';
		}
	}

	/* ---------- Reading ---------- */
	const on = (date) => items.filter((i) => i.date === date);
	const minutes = (i) => i.done ?? i.min;
	const time = (m) =>
		m == null
			? '--'
			: m < 60
				? `${Math.round(m)} min`
				: `${Math.floor(m / 60)} h${Math.round(m % 60) ? ' ' + String(Math.round(m % 60)).padStart(2, '0') : ''}`;
	const clock = (m) =>
		m == null ? '--' : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
	const total = (list) => ({
		done: list.reduce((s, i) => s + (i.done ?? 0), 0),
		plan: list.reduce((s, i) => s + (i.min ?? 0), 0),
		/** What the span adds up to: done where it is done, planned where it is still to come. */
		all: list.reduce((s, i) => s + (i.status === 'missed' ? 0 : minutes(i)), 0)
	});
	const between = (from, to) => items.filter((i) => i.date >= from && i.date <= to);
	const week = (mon) => {
		const days = range(mon, 7);
		return {
			from: mon,
			to: days[6],
			days,
			now: days.includes(TODAY),
			...total(between(mon, days[6]))
		};
	};
	/** "1 h 02 of 5 h 45" now, "5 h 21" once it is over, "3 h 55" before it starts. */
	const weekText = (w) =>
		w.now
			? w.plan
				? `${time(w.done)} of ${time(w.plan)}`
				: time(w.done)
			: time(w.to < TODAY ? w.done : w.all);
	/** One number for a week: the plan now, what got done before, what is planned after. */
	const weekSum = (w) => time(w.now ? w.plan || w.done : w.to < TODAY ? w.done : w.all);
	/** The Mondays of the weeks that hold a month, YYYY-MM. */
	const weeksOf = (month) => {
		const out = [];
		for (let d = monday(month + '-01'); d.slice(0, 7) <= month; d = add(d, 7)) out.push(d);
		return out;
	};
	const shiftMonth = (month, n) =>
		iso(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 + n, 1)).slice(0, 7);
	const monthName = (month) =>
		say(month + '-01', {
			month: 'long',
			...(month.slice(0, 4) !== TODAY.slice(0, 4) && { year: 'numeric' })
		});
	const weekName = (mon, short) => {
		const k = gap(monday(TODAY), mon) / 7;
		return k === 0
			? 'This week'
			: k === 1
				? 'Next week'
				: k === -1
					? 'Last week'
					: `${short ? '' : 'Week of '}${say(mon, { day: 'numeric', month: 'short' })}`;
	};
	const dayName = (d) => {
		const k = gap(TODAY, d);
		return k === 0
			? 'Today'
			: k === 1
				? 'Tomorrow'
				: k === -1
					? 'Yesterday'
					: say(d, {
							weekday: 'short',
							day: 'numeric',
							month: 'short',
							...(Math.abs(k) > 200 && { year: 'numeric' })
						});
	};
	const goal = planned ? { date: GOAL, name: 'Gran fondo' } : null;
	const daysLeft = gap(TODAY, GOAL);
	const isGoal = (d) => planned && d === GOAL;
	const STATUS = { done: 'done', planned: 'planned', missed: 'not done' };
	/** What a day holds, for a screen reader and for the check script. */
	const spoken = (d) =>
		`${say(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${
			[
				...on(d).map((i) => `${i.name}, ${time(minutes(i))}, ${STATUS[i.status]}`),
				...(isGoal(d) ? [goal.name] : [])
			].join('; ') || 'rest'
		}`;

	/* ---------- Drawings ---------- */
	const ICONS = {
		ride: '<circle cx="5.5" cy="16.5" r="3.7"/><circle cx="18.5" cy="16.5" r="3.7"/><path d="M5.5 16.5 9.5 9h6l3 7.5M9.5 9l3 7.5 3-7.5-.8-3H17M8 6.500h3"/>',
		run: '<circle cx="15" cy="4.5" r="1.8"/><path d="M7 9.500l4-2 3.500 2-2.500 5 3.500 2.500V22M12 14.500 10 18l-5 .5M14.500 9.500l2 2.500H20"/>',
		swim: '<circle cx="17" cy="8.500" r="2"/><path d="M3 13.500l6-5 5 4.500M2 17.500c2 0 2 1.500 4 1.500s2-1.500 4-1.500 2 1.500 4 1.500 2-1.500 4-1.500 2 1.500 4 1.500"/>',
		strength: '<path d="M7 7v10M17 7v10M4 9.500v5M20 9.500v5M7 12h10"/>',
		flag: '<path d="M6 21V4M6 4.500h12l-3 4 3 4H6"/>',
		left: '<path d="M14.500 5.500 8 12l6.500 6.500"/>',
		right: '<path d="M9.500 5.500 16 12l-6.500 6.500"/>',
		up: '<path d="M5.500 14.500 12 8l6.500 6.500"/>',
		close: '<path d="M6 6l12 12M18 6 6 18"/>',
		check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
		plus: '<path d="M12 5v14M5 12h14"/>',
		move: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
		calendar:
			'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>',
		train: '<circle cx="12" cy="12" r="9"/><path d="M10 8.500v7l5.500-3.500z"/>',
		library: '<path d="M5 4v16M10 4v16M14.500 4.500 19 19.500"/>',
		coach: '<path d="M3 19 9 8l4 6 3-4 5 9z"/>',
		more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>'
	};
	const icon = (name, size = 24, line = 2) =>
		`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
	const play =
		'<svg width="14" height="16" viewBox="0 0 14 16" fill="currentColor" aria-hidden="true"><path d="M1 1.500v13L13 8z"/></svg>';
	const profile = (i) =>
		i.bars
			? `<div class="profile" aria-hidden="true">${i.bars.map(([w, h]) => `<i class="${h < 4 ? 'rest' : ''}" style="flex:${w} 1 0;height:${h * 11}%"></i>`).join('')}</div>`
			: '';
	const steps = (what) =>
		`<div class="steps"><button class="round" data-step="-1" aria-label="Previous ${what}">${icon('left')}</button><button class="now" data-step="0">Today</button><button class="round" data-step="1" aria-label="Next ${what}">${icon('right')}</button></div>`;
	/** Days left, as a button that goes there. */
	const flag = (text) =>
		planned
			? `<button class="flag" data-goal>${icon('flag', 20, 2.4)}${text ?? `${daysLeft} days`}</button>`
			: '';
	const tick = `<span class="tick">${icon('check', 24, 3.4)}</span>`;

	/** The day card's inside. `when: false` leaves the day's name to the page. */
	const card = (d, { when = true, bars = true } = {}) => {
		const list = on(d);
		const name = when ? `<p class="when">${dayName(d)}</p>` : '';
		const body = list.map(
			(i) =>
				`<div class="item k-${i.effort}"><div class="line"><h2>${i.status === 'done' ? tick : ''}${i.name}</h2><b>${time(minutes(i))}</b></div><p>${
					i.status === 'missed'
						? 'Not done'
						: i.status === 'done' && i.min
							? `${i.detail}. Planned ${time(i.min)}`
							: i.detail
				}</p>${bars ? profile(i) : ''}</div>`
		);
		if (isGoal(d))
			body.push(
				`<div class="item"><div class="line"><h2>${goal.name}</h2><b>${daysLeft} days</b></div></div>`
			);
		if (!body.length)
			body.push(
				`<div class="item"><h2>${d < TODAY || planned ? 'Rest' : 'Nothing planned'}</h2></div>`
			);
		const open = list.find((i) => i.status === 'planned');
		const acts = [];
		if (open && d === TODAY) acts.push(`<button class="go" data-start>${play}Start</button>`);
		if (open)
			acts.push(
				`<button class="go ${acts.length ? 'quiet' : ''}" data-move="${open.id}">Move</button><button class="go quiet" data-skip="${open.id}">Skip</button>`
			);
		else if (!list.length && d >= TODAY && !isGoal(d))
			acts.push(`<button class="go quiet" data-add="${d}">${icon('plus', 20, 2.6)}Add</button>`);
		return `${name}${body.join('')}${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}`;
	};
	const empty = () =>
		`<section class="empty"><h1>Nothing here yet</h1><button class="go">Make a plan</button><button class="go quiet">Import rides</button><button class="go quiet">Connect Intervals.icu</button></section>`;

	/* ---------- Changing the plan ---------- */
	let changed = () => {};
	let last = null;
	const smooth = (fn) => {
		if (still || !document.startViewTransition) return fn();
		const run = document.startViewTransition(fn);
		// A second change may cut the first animation short; the page itself is already right.
		for (const p of [run.ready, run.finished]) p.catch(() => {});
	};
	const toast = document.createElement('div');
	toast.className = 'toast';
	toast.setAttribute('role', 'status');
	toast.hidden = true;
	let timer;
	const tell = (text, undo) => {
		toast.innerHTML = `<span>${text}</span>${undo ? '<button data-undo>Undo</button>' : ''}`;
		toast.hidden = false;
		clearTimeout(timer);
		timer = setTimeout(() => (toast.hidden = true), 6000);
	};
	const keep = () => (last = items.map((i) => ({ ...i })));
	const tough = (i) => i && (i.effort === 'hard' || i.effort === 'long') && i.status !== 'missed';
	/** What moving a workout to a day would do: who it swaps with, and whether two hard days touch. */
	const fit = (id, to) => {
		const it = items.find((i) => i.id === id);
		const other = on(to).find((i) => i.status === 'planned' && i !== it);
		const at = (d) =>
			d === to
				? it
				: d === it.date
					? other
					: on(d).find((i) => i !== it && i !== other && tough(i));
		const clash = (d) => tough(at(d)) && [add(d, -1), add(d, 1)].some((n) => tough(at(n)));
		return { other, clash: clash(to) || (other && clash(it.date)) };
	};
	const move = (id, to) => {
		const it = items.find((i) => i.id === id);
		if (!it || it.status !== 'planned' || to < TODAY || to === it.date || isGoal(to)) return false;
		const { other } = fit(id, to);
		keep();
		smooth(() => {
			if (other) other.date = it.date;
			it.date = to;
			changed();
		});
		tell(
			other
				? `Swapped with ${other.name.toLowerCase()}`
				: `Moved to ${say(to, { weekday: 'long' })}`,
			true
		);
		return true;
	};

	/* ---------- Sheets ---------- */
	const sheet = document.createElement('dialog');
	sheet.className = 'sheet';
	const show = (title, html) => {
		sheet.setAttribute('aria-label', title);
		sheet.innerHTML = `<div class="sheet-top"><h1>${title}</h1><button class="round" data-close aria-label="Close">${icon('close')}</button></div>${html}`;
		if (!sheet.open) sheet.showModal();
		sheet.scrollTop = 0;
	};
	const openDay = (d) => show(dayName(d), `<div class="card">${card(d, { when: false })}</div>`);
	const openMove = (id) => {
		const it = items.find((i) => i.id === id);
		const from = it.date > add(TODAY, 7) ? monday(it.date) : TODAY;
		const days = range(from, 11).filter((d) => d !== it.date && !isGoal(d));
		const best = days
			.filter((d) => !on(d).length && !fit(id, d).clash)
			.sort((a, b) => Math.abs(gap(a, it.date)) - Math.abs(gap(b, it.date)))[0];
		show(
			`Move ${it.name.toLowerCase()}`,
			`<ul class="rows">${days
				.map((d) => {
					const { other, clash } = fit(id, d);
					return `<li><button data-to="${d}" data-id="${id}"><b>${gap(TODAY, d) < 2 ? dayName(d) : say(d, { weekday: 'short', day: 'numeric' })}</b><span>${other ? `Swap with ${other.name.toLowerCase()}` : on(d).length ? on(d)[0].name : 'Free'}${clash ? '<small>Two hard days in a row</small>' : ''}</span>${d === best ? '<em>Best</em>' : ''}</button></li>`;
				})
				.join('')}</ul>`
		);
	};
	const openAdd = (d) =>
		show(
			`Add to ${dayName(d).toLowerCase() === 'today' ? 'today' : say(d, { weekday: 'long' })}`,
			`<ul class="rows">${[
				['easy', 45],
				['hard', 60],
				['run', 40],
				['strength', 30],
				['swim', 40]
			]
				.map(
					([k, m]) =>
						`<li><button data-new="${k}" data-min="${m}" data-day-to="${d}"><b>${time(m)}</b><span>${KINDS[k][0]}</span>${icon(KINDS[k][1])}</button></li>`
				)
				.join('')}</ul>`
		);

	/** A page may handle a tapped day itself (select it); otherwise the day opens in a sheet. */
	let pick = null;
	let stepped = () => {};
	let toGoal = () => {};
	let swallow = false;
	document.addEventListener(
		'click',
		(e) => {
			if (!swallow) return;
			swallow = false;
			e.stopPropagation();
			e.preventDefault();
		},
		true
	);
	document.addEventListener('click', (e) => {
		const hit = (s) => e.target.closest(s);
		let el;
		if (e.target === sheet || hit('[data-close]')) sheet.close();
		else if (hit('[data-start]')) {
			sheet.close();
			tell('Opens the ride screen');
		} else if ((el = hit('[data-move]'))) openMove(el.dataset.move);
		else if ((el = hit('[data-to]'))) {
			sheet.close();
			move(el.dataset.id, el.dataset.to);
		} else if ((el = hit('[data-skip]'))) {
			sheet.close();
			const it = items.find((i) => i.id === el.dataset.skip);
			keep();
			smooth(() => {
				items.splice(items.indexOf(it), 1);
				changed();
			});
			tell(`${it.name} skipped`, true);
		} else if ((el = hit('[data-add]'))) openAdd(el.dataset.add);
		else if ((el = hit('[data-new]'))) {
			sheet.close();
			keep();
			smooth(() => {
				put(el.dataset.dayTo, el.dataset.new, +el.dataset.min, null, 0);
				items.at(-1).id = 'n' + performance.now();
				changed();
			});
			tell('Added', true);
		} else if (hit('[data-undo]')) {
			items.splice(0, items.length, ...last);
			toast.hidden = true;
			smooth(changed);
		} else if (hit('[data-goal]')) toGoal();
		else if ((el = hit('[data-step]'))) stepped(+el.dataset.step);
		else if ((el = hit('[data-day]'))) (pick ?? openDay)(el.dataset.day, el);
	});

	/* ---------- Dragging: hold on touch, pull with a mouse ---------- */
	{
		let d = null;
		const target = (x, y) => {
			const el = document
				.elementsFromPoint(x, y)
				.map((n) => n.closest('[data-day]'))
				.find(Boolean);
			return el && el.dataset.day >= TODAY && !isGoal(el.dataset.day) ? el : null;
		};
		const begin = () => {
			const box = d.el.getBoundingClientRect();
			d.live = true;
			d.ghost = d.el.cloneNode(true);
			d.ghost.classList.add('ghost');
			d.ghost.style.cssText += `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;view-transition-name:none;`;
			d.el.parentElement.append(d.ghost);
			// A transformed parent moves the origin of a fixed child: measure and correct once.
			const at = d.ghost.getBoundingClientRect();
			d.off = [box.x - at.x, box.y - at.y];
			d.el.classList.add('lifted');
			document.body.classList.add('dragging');
			navigator.vibrate?.(10);
			follow(d.x, d.y);
		};
		const follow = (x, y) => {
			d.ghost.style.translate = `${x - d.x + d.off[0]}px ${y - d.y + d.off[1]}px`;
			const over = target(x, y);
			if (over !== d.over) {
				d.over?.classList.remove('over');
				over?.classList.add('over');
				d.over = over;
			}
		};
		const end = (drop) => {
			if (!d) return;
			clearTimeout(d.timer);
			const { live, over, id, el, ghost } = d;
			d = null;
			if (!live) return;
			swallow = true;
			setTimeout(() => (swallow = false), 50);
			ghost.remove();
			el.classList.remove('lifted');
			over?.classList.remove('over');
			document.body.classList.remove('dragging');
			if (drop && over) move(id, over.dataset.day);
		};
		document.addEventListener('pointerdown', (e) => {
			const el = e.target.closest('[data-drag]');
			if (!el || e.button || sheet.open) return;
			d = { el, id: el.dataset.drag, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
			if (d.touch) d.timer = setTimeout(() => d && begin(), 260);
		});
		document.addEventListener('pointermove', (e) => {
			if (!d) return;
			const far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6;
			if (!d.live && far) {
				if (d.touch) {
					clearTimeout(d.timer);
					d = null;
					return;
				}
				begin();
			}
			if (d.live) follow(e.clientX, e.clientY);
		});
		document.addEventListener('pointerup', () => end(true));
		document.addEventListener('pointercancel', () => end(false));
		document.addEventListener('touchmove', (e) => d?.live && e.preventDefault(), {
			passive: false
		});
		document.addEventListener('contextmenu', (e) => d && e.preventDefault());
		document.addEventListener('dragstart', (e) => e.preventDefault());
	}
	/** Attributes of one workout on the page: draggable while it is still to come. */
	const drag = (i) => (i.status === 'planned' ? `data-drag="${i.id}"` : '');

	document.addEventListener('DOMContentLoaded', () => {
		document.body.append(sheet, toast);
		document.body.insertAdjacentHTML(
			'beforeend',
			`<nav class="app-nav" aria-label="Main">${[
				['Calendar', 'calendar'],
				['Train', 'train'],
				['Library', 'library'],
				['Coach', 'coach'],
				['More', 'more']
			]
				.map(([t, i], n) => `<span ${n ? '' : 'data-here'}>${icon(i)}${t}</span>`)
				.join('')}</nav>`
		);
	});
	return {
		state,
		TODAY,
		GOAL,
		START,
		goal,
		daysLeft,
		isGoal,
		items,
		on,
		minutes,
		time,
		clock,
		total,
		between,
		week,
		weekText,
		weekSum,
		weeksOf,
		shiftMonth,
		monthName,
		weekName,
		dayName,
		spoken,
		add,
		gap,
		dow,
		monday,
		say,
		range,
		rng,
		still,
		icon,
		play,
		profile,
		steps,
		flag,
		card,
		empty,
		drag,
		move,
		fit,
		openDay,
		smooth,
		weeks: planned ? range(START, 119).filter((_, i) => i % 7 === 0) : null,
		goalText: planned ? `${goal.name} in ${daysLeft} days` : '',
		/** Draw now and after every change; `pick` handles a tapped day, `step` the arrows. */
		start({ draw, pick: onPick, step, goal: onGoal }) {
			if (state === 'new') return void (document.querySelector('main').innerHTML = empty());
			changed = draw;
			pick = onPick ?? null;
			stepped = step ?? stepped;
			toGoal = onGoal ?? (() => onPick(GOAL));
			draw();
		}
	};
})();
