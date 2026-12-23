// SPDX-License-Identifier: Apache-2.0
// Shared by the ten coach page prototypes: one sample season, the four situations a day can be
// in, the hill, and the second level (sheets). The numbers are a sample; the workouts, wording
// of the checks and limits, and the artwork come from the app.
// Options in the address: ?state=ride|done|rest|held, ?goal=<poster>, ?theme=light|dark.
globalThis.Coach = (() => {
	const ask = new URLSearchParams(location.search);
	const pick = (key, options) => (options.includes(ask.get(key)) ? ask.get(key) : options[0]);
	const state = pick('state', ['ride', 'done', 'rest', 'held']);
	const art = pick('goal', ['gran-fondo', 'century', 'holiday-rides', 'mountain-stage-5']);
	if (ask.get('theme')) document.documentElement.dataset.theme = ask.get('theme');

	const paint = (role) => Art.paint(Art.tone(art, role));
	const vars = { sky: 'sky', 'on-sky': 'ink', g1: 'ground-1', g2: 'ground-2', g3: 'ground-3' };
	for (const [name, role] of Object.entries({ ...vars, glow: 'glow' }))
		document.documentElement.style.setProperty(`--${name}`, paint(role));

	/* ---- the sample season: 17 weeks to Sunday 18 April 2027 ---- */
	const DAY = 864e5;
	const at = (iso) => Date.parse(`${iso}T12:00:00Z`);
	const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
	const say = (day, options) =>
		new Date(at(day)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
	const today = state === 'rest' ? '2027-02-05' : '2027-02-04';
	const START = '2026-12-21';
	const minutes = [
		240, 255, 270, 195, 300, 320, 345, 240, 370, 390, 410, 290, 430, 450, 465, 330, 165
	];
	const phase = (n) => (n <= 8 ? 'base' : n <= 13 ? 'build' : n <= 15 ? 'peak' : 'taper');
	const lighter = [4, 8, 12];
	const five = (value) => Math.round(value / 5) * 5;
	const ramp = (from, to, m) => ({ m, from, to });
	const tail = [88, 60, 88, 60, 88, 60, 88, 60, 88, 60].map((p) => ramp(p, p, 1));
	const steps = {
		hard: [
			ramp(50, 75, 14.5),
			...[1, 2, 3].flatMap(() => [ramp(90, 90, 12), ramp(55, 55, 5)]),
			ramp(55, 45, 9.5)
		],
		long: [ramp(45, 65, 15), ramp(68, 68, 115), ...tail, ramp(60, 40, 10)],
		easy: [ramp(45, 65, 15), ramp(68, 68, 25), ...tail, ramp(60, 40, 10)]
	};
	const NAMES = { hard: 'Hard ride', long: 'Long ride', easy: 'Easy ride' };
	const DETAIL = { hard: 'Sweet spot, 3 × 12 min', long: 'Endurance', easy: 'Endurance' };
	const slots = [
		[1, 'easy', 0.174],
		[3, 'hard', 0.217],
		[5, 'long', 0.435],
		[6, 'easy', 0.174]
	];
	const weeks = minutes.map((total, i) => {
		const n = i + 1;
		const start = at(START) + i * 7 * DAY;
		const days = Array.from({ length: 7 }, (_, d) => {
			const date = iso(start + d * DAY);
			const slot = slots.find(([day]) => day === d);
			let session = null;
			if (slot && !(n === 17 && d === 6)) {
				const kind = slot[1] === 'hard' && lighter.includes(n) ? 'easy' : slot[1];
				const planned = five(total * slot[2]);
				const past = date < today;
				const missed = past && ((n === 3 && d === 3) || (state === 'held' && date > '2027-01-26'));
				const now = date === today;
				const status = missed
					? 'missed'
					: past || (now && state === 'done')
						? 'done'
						: now && state === 'held'
							? 'held'
							: 'planned';
				session = {
					kind,
					name: NAMES[kind],
					detail: DETAIL[kind],
					minutes: planned,
					done: status === 'done' ? planned + [-2, 3, -4, 0, 5][(n + d) % 5] : null,
					load: Math.round(planned * { hard: 1.02, long: 0.75, easy: 0.71 }[kind]),
					steps: steps[kind],
					status
				};
			}
			return {
				date,
				d,
				today: date === today,
				short: say(date, { weekday: 'short' }),
				long: say(date, { weekday: 'long' }),
				label: say(date, { weekday: 'long', day: 'numeric', month: 'long' }),
				goal: n === 17 && d === 6,
				session
			};
		});
		const rides = days.filter((day) => day.session);
		return {
			n,
			phase: phase(n),
			lighter: lighter.includes(n),
			minutes: rides.reduce((sum, day) => sum + day.session.minutes, 0),
			done: rides.reduce((sum, day) => sum + (day.session.done ?? 0), 0),
			from: say(days[0].date, { day: 'numeric', month: 'short' }),
			to: say(days[6].date, { day: 'numeric', month: 'short' }),
			current: n === 7,
			days
		};
	});
	const week = weeks[6];
	const day = week.days.find((item) => item.today);
	const all = weeks.flatMap((item) => item.days);
	const next = all.find((item) => item.date > today && item.session);
	const goal = {
		name: Art.POSTERS[art].name,
		size: Art.POSTERS[art].size,
		days: Math.round((at('2027-04-18') - at(today)) / DAY),
		label: 'Sunday 18 April',
		wanted: 540,
		peak: Math.max(...weeks.map((item) => item.minutes))
	};
	const form = state === 'held' ? null : { ctl: 44, atl: 57, tsb: -13, word: 'Building fitness' };

	const hm = (m) =>
		m === null || m === undefined
			? '--'
			: m < 60
				? `${Math.round(m)} min`
				: `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${String(Math.round(m % 60)).padStart(2, '0')}` : ''}`;
	const clock = (m) =>
		m < 60 ? `${m}` : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;

	/* ---- small drawings ---- */
	const line = (d, size = 24, width = 2) =>
		`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
	const BIKE =
		'<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5h-6.5M14 6h2.5L15 9"/>';
	const icon = {
		bike: (s) => line(BIKE, s),
		check: (s = 18) => line('<path d="m5 12.5 4.5 4.5L19 7.5"/>', s, 3),
		close: () => line('<path d="M6 6l12 12M18 6 6 18"/>'),
		next: (s = 20) => line('<path d="m9 5 7 7-7 7"/>', s, 2.5),
		back: (s = 20) => line('<path d="m15 5-7 7 7 7"/>', s, 2.5),
		up: (s = 20) => line('<path d="m5 15 7-7 7 7"/>', s, 2.5),
		plan: () =>
			line(
				'<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/>'
			),
		warn: (s = 22) => line('<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.1"/>', s),
		play: () =>
			'<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>'
	};
	const shapesSvg = (shapes) =>
		shapes
			.map(
				(s) =>
					`<path d="${s.d}" fill="${Art.paint(s.fill)}"${s.stroke ? ` stroke="${Art.paint(s.stroke)}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"` : ''}${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}${s.transform ? ` transform="${s.transform}"` : ''}/>`
			)
			.join('');
	/** The goal's portrait poster, as in the plan setup. */
	const poster = (fit = 'xMidYMid slice') =>
		`<svg viewBox="0 0 ${Art.POSTER_BOX.width} ${Art.POSTER_BOX.height}" preserveAspectRatio="${fit}" aria-hidden="true" data-art>${shapesSvg(Art.POSTER_ART[art])}</svg>`;

	const describe = (session) =>
		`${session.name}, ${hm(session.minutes)}, ${session.detail.toLowerCase()}`;
	/** A workout drawn as its effort: minutes across, share of FTP up. */
	const shape = (session, color = 'var(--accent)') => {
		const total = session.steps.reduce((sum, s) => sum + s.m, 0);
		let x = 0;
		const y = (p) => 56 - ((p - 25) / 75) * 54;
		const bars = session.steps
			.map((s) => {
				const from = (x / total) * 300;
				x += s.m;
				const to = (x / total) * 300 - (s.m > 2 ? 2 : 0.4);
				return `<path d="M${from.toFixed(1)} 56V${y(s.from).toFixed(1)}L${to.toFixed(1)} ${y(s.to).toFixed(1)}V56z" fill="${color}" fill-opacity="${Math.max(s.from, s.to) >= 80 && s.m > 2 ? 1 : 0.5}"/>`;
			})
			.join('');
		return `<svg class="shape" viewBox="0 0 300 56" preserveAspectRatio="none" role="img" aria-label="Effort: ${session.detail}">${bars}</svg>`;
	};

	/* ---- outlines for the hill: 160 heights in 0..1 ---- */
	const N = Art.POINTS;
	const along = (i, count) => Math.round(((i + 1) / (count + 1)) * (N - 1));
	const outline = {
		season: () =>
			Art.outline(
				weeks.map((w) => w.minutes),
				goal.wanted
			),
		week: (w = week) => {
			const top = Math.max(...w.days.map((d) => d.session?.minutes ?? 0));
			return Array.from({ length: N }, (_, i) => {
				const x = (i / (N - 1)) * 8;
				return w.days.reduce((most, item, d) => {
					const rise = item.session ? 0.2 + 0.8 * (item.session.minutes / top) : 0;
					return Math.max(most, rise * Math.exp(-(((x - d - 1) / 0.42) ** 2)));
				}, 0.09);
			});
		},
		workout: (session) => {
			const total = session.steps.reduce((sum, s) => sum + s.m, 0);
			const raw = Array.from({ length: N }, (_, i) => {
				let left = (i / (N - 1)) * total;
				for (const s of session.steps) {
					if (left <= s.m) return (s.from + (s.to - s.from) * (left / s.m) - 30) / 65;
					left -= s.m;
				}
				return 0.2;
			});
			return raw.map((_, i) => {
				const part = raw.slice(Math.max(0, i - 2), i + 3);
				return Math.min(1, part.reduce((a, b) => a + b, 0) / part.length);
			});
		},
		flat: () => Array.from({ length: N }, (_, i) => 0.12 + 0.04 * Math.sin(i / 14))
	};
	/** Where today sits along the season's outline. */
	const here = along(6 + (day.d - 3) / 7, weeks.length);
	const spans = () =>
		Art.phaseSpans(weeks).map((span) => ({
			name: span.name,
			from: along(span.from - 0.5, weeks.length),
			mid: along(span.from + span.weeks / 2 - 0.5, weeks.length),
			share: span.weeks / weeks.length
		}));

	/**
	 * The poster's landscape with a hill in front. Solid road is behind you, dotted is ahead.
	 * Options: heights, title (px the heading takes), overlap (px a sheet covers), upTo (point
	 * where the solid road ends), me (point of the rider), spans, finish, wanted, over(place),
	 * pan ({ total, at }: this scene shows part of a wider landscape), back (false: hill only,
	 * 'only': landscape only), still (no change animation).
	 */
	class Hill {
		constructor(host, options) {
			this.host = host;
			this.shape = Array(N).fill(0.08);
			host.insertAdjacentHTML('afterbegin', '<svg role="img"></svg><div class="over"></div>');
			this.svg = host.querySelector(':scope > svg');
			this.overlay = host.querySelector(':scope > .over');
			this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
			new ResizeObserver(() => this.draw()).observe(host);
			this.set(options);
		}
		set(options) {
			this.options = { title: 60, overlap: 26, finish: true, ...options };
			const to = this.options.heights;
			const from = this.shape;
			cancelAnimationFrame(this.frame);
			if (this.still || options.still) {
				this.shape = to;
				return this.draw();
			}
			const began = performance.now();
			const step = (now) => {
				const t = Math.min(1, Math.max(0, (now - began) / 560));
				this.shape = Art.between(from, to, t);
				this.draw();
				if (t < 1) this.frame = requestAnimationFrame(step);
			};
			this.frame = requestAnimationFrame(step);
		}
		draw() {
			const { clientWidth: w, clientHeight: h } = this.host;
			if (!w || !h) return;
			const o = this.options;
			const pad = o.pad ?? Math.max(22, w * 0.035);
			const place = Art.ridge(this.shape, w, h, o.title, o.overlap, pad);
			const world = Art.WORLDS[art];
			const u = Math.min(1.35, Math.max(0.8, h / 440));
			const far = Math.max(place.high + (place.low - place.high) * 0.2, o.title + 104 * u);
			const view = { w, h, u, far };
			const size = `${w}x${h}x${far}x${o.pan?.at}`;
			if (this.size !== size) {
				this.size = size;
				this.back =
					o.back === false
						? ''
						: o.pan
							? `<g transform="translate(${-o.pan.at} 0)">${shapesSvg(world.back({ ...view, w: o.pan.total }))}</g>`
							: shapesSvg(world.back(view));
			}
			if (o.back === 'only') {
				this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
				this.svg.innerHTML = this.back;
				return;
			}
			const last = N - 1;
			const upTo = o.upTo ?? last;
			const track = (from, to) => {
				let d = '';
				for (let i = from; i <= to; i++)
					d += `${i === from ? 'M' : 'L'}${place.x(i).toFixed(1)} ${place.ys[i].toFixed(1)}`;
				return d;
			};
			const stroke = Art.paint(world.road);
			const thick = world.dashes ? 11 : 7;
			const road = (d, dash) =>
				`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${thick}" stroke-linejoin="round" stroke-linecap="round"${dash ? ` stroke-dasharray="1 ${thick * 1.8}"` : ''}/>`;
			let out = this.back;
			if (world.stand && !o.bare) {
				const y = (share) =>
					place.ys[
						Math.min(last, Math.max(0, Math.round(((share * w - pad) / (w - pad * 2)) * last)))
					];
				const clear = [o.me, ...(o.keep ?? [])].filter((i) => i !== undefined);
				out += shapesSvg(
					world.stand(view, {
						y,
						free: (share) => clear.every((i) => Math.abs(share * w - place.x(i)) > 60)
					})
				);
			}
			if (o.wanted)
				out += `<path d="M0 ${place.high}H${w}" stroke="var(--on-sky)" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`;
			out += place.layers.map((d, i) => `<path d="${d}" fill="var(--g${i + 1})"/>`).join('');
			for (const span of o.spans ?? []) {
				if (span.from > 12)
					out += `<path d="M${place.x(span.from)} ${place.low}V${place.ys[span.from] + 8}" stroke="var(--paper)" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="3 5"/>`;
				if (span.share * (w - pad * 2) > span.name.length * 8 + 8)
					out += `<text x="${place.x(span.mid)}" y="${place.low - 11}" text-anchor="middle">${span.name}</text>`;
			}
			if (upTo > 0)
				out += `<path d="M0 ${place.ys[0]}H${place.x(0)}" stroke="${stroke}" stroke-width="${thick}"/>${road(track(0, upTo))}`;
			if (upTo < last) out += road(track(Math.min(last, upTo + 2), last), true);
			if (o.finish) out += shapesSvg(Art.finishShapes(world, place.x(last), place.ys[last]));
			if (o.me !== undefined) {
				const [x, y] = [place.x(o.me), place.ys[o.me]];
				out += `<g transform="translate(${x} ${y - 15})"><circle r="17" fill="var(--paper)" stroke="var(--g3)" stroke-width="3"/><g transform="translate(-11 -12) scale(.92)" fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${BIKE}</g></g>`;
			}
			this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
			this.svg.setAttribute(
				'aria-label',
				o.label ??
					`Your season as a climb: week ${week.n} of ${weeks.length}, ${goal.days} days to go`
			);
			this.svg.innerHTML = out;
			this.place = place;
			const html = o.over?.(place, w, h) ?? '';
			if (html !== this.html) this.overlay.innerHTML = this.html = html;
		}
	}

	/* ---- what the coach has to say, in one line ---- */
	let checkin = null;
	const listeners = [];
	const change = (fn) => listeners.push(fn);
	const LIMIT = 6;
	const note = () => {
		if (state === 'held')
			return { tone: 'warn', text: 'No ride recorded for 9 days, so no hard ride today.' };
		if (checkin?.soreness >= LIMIT)
			return { tone: 'warn', text: `Soreness ${checkin.soreness} of 7: keep today easy.` };
		if (checkin) return { tone: 'ok', text: 'Nothing stands in the way today.' };
		return null;
	};
	const noteHtml = () => {
		const said = note();
		return !said
			? ''
			: said.tone === 'warn'
				? `<p class="warn">${icon.warn()}<span>${said.text}</span></p>`
				: `<p class="muted">${said.text}</p>`;
	};
	const reasons = {
		ride: [
			'Week 7 has one hard ride, and this is it.',
			'Your last hard ride was 7 days ago.',
			'1 h 15 is within your longest ride of the last 30 days, 2 h 20.'
		],
		done: ['Planned 1 h 15, ridden 1 h 13.', 'The rest of the week stays as planned.'],
		rest: [
			'No ride planned on Friday.',
			'Yesterday was your hard ride. Saturday is your long one.'
		],
		held: [
			'No ride recorded since 26 January.',
			'Without recent rides the coach gives no hard ones.',
			'Your plan has not changed.'
		]
	}[state];

	/* ---- the second level: sheets ---- */
	function sheet(title, html, ready) {
		const box = document.createElement('dialog');
		box.className = 'sheet';
		box.setAttribute('aria-labelledby', 'sheet-title');
		box.innerHTML = `<div class="sheet-top"><h2 id="sheet-title" tabindex="-1">${title}</h2><button class="round" aria-label="Close">${icon.close()}</button></div>${html}`;
		document.body.append(box);
		box.addEventListener('click', (event) => event.target === box && box.close());
		box.querySelector('.sheet-top button').onclick = () => box.close();
		box.addEventListener('close', () => box.remove());
		box.showModal();
		box.querySelector('h2').focus();
		ready?.(box);
		return box;
	}
	function toast(text) {
		document.querySelector('.toast')?.remove();
		const box = document.createElement('p');
		box.className = 'toast';
		box.role = 'status';
		box.textContent = text;
		document.body.append(box);
		setTimeout(() => box.remove(), 2200);
	}
	const start = () => toast('Opens the recorder');
	const why = () =>
		sheet(
			'Why this day',
			`<ul class="rows">${reasons.map((text) => `<li class="row">${text}<span></span></li>`).join('')}</ul>`
		);
	const QUESTIONS = [
		['sleep', 'How well did you sleep?', 'Very well', 'Very badly'],
		['fatigue', 'How tired are you?', 'Not at all', 'Extremely'],
		['stress', 'How stressed are you?', 'Not at all', 'Extremely'],
		['soreness', 'How sore are your muscles?', 'Not at all', 'Extremely']
	];
	const question = ([key, label, low, high]) =>
		`<fieldset class="ask"><legend>${label}</legend><div class="dots">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<label><input type="radio" name="${key}" value="${n}" aria-label="${n} of 7${n === 1 ? `, ${low}` : n === 7 ? `, ${high}` : ''}"${checkin?.[key] === n ? ' checked' : ''}><span aria-hidden="true">${n}</span></label>`).join('')}</div><div class="ends" aria-hidden="true"><span>${low}</span><span>${high}</span></div></fieldset>`;
	const saveCheckin = (answers) => {
		checkin = answers;
		listeners.forEach((fn) => fn());
	};
	const feel = () =>
		sheet(
			'How do you feel?',
			`<form>${QUESTIONS.map(question).join('')}<button class="go">Save</button></form>`,
			(box) => {
				box.querySelector('form').onsubmit = (event) => {
					event.preventDefault();
					const data = new FormData(event.target);
					const answers = Object.fromEntries([...data].map(([key, value]) => [key, +value]));
					if (Object.keys(answers).length) saveCheckin(answers);
					box.close();
				};
			}
		);
	const formFacts = () =>
		`<dl class="facts"><div><dt>Fitness</dt><dd>${form?.ctl ?? '--'}</dd></div><div><dt>Fatigue</dt><dd>${form?.atl ?? '--'}</dd></div><div><dt>Form</dt><dd>${form ? `−${-form.tsb}` : '--'}</dd></div></dl>`;
	const shapeOfDay = (item) =>
		!item.session
			? '<p>Rest day.</p>'
			: `${shape(item.session)}<dl class="facts"><div><dt>Time</dt><dd>${hm(item.session.done ?? item.session.minutes)}</dd></div><div><dt>Load</dt><dd>${item.session.load}</dd></div><div><dt>Effort</dt><dd>${item.session.kind === 'hard' ? 'Hard' : 'Easy'}</dd></div></dl><p class="muted">${item.session.detail}</p>`;
	const dayInfo = (item) =>
		sheet(
			`${item.long}: ${item.session ? item.session.name.toLowerCase() : 'rest'}`,
			shapeOfDay(item)
		);
	const seasonFacts = () =>
		`<dl class="facts"><div><dt>Biggest week</dt><dd>${hm(goal.peak)}</dd></div><div><dt>Goal asks</dt><dd>${hm(goal.wanted)}</dd></div><div><dt>Longest ride</dt><dd>${hm(Math.max(...all.map((d) => d.session?.minutes ?? 0)))}</dd></div></dl>`;
	const plan = () =>
		sheet(
			'Your plan',
			`${formFacts()}<div class="rows">${['Change goal or days', 'All 17 weeks', 'Checks', 'Heart rate', 'Recording coverage', 'Reset plan'].map((text) => `<button class="row"><b>${text}</b>${icon.next()}</button>`).join('')}</div>`,
			(box) =>
				box
					.querySelectorAll('.row')
					.forEach((button) => (button.onclick = () => toast(`Opens: ${button.textContent}`)))
		);

	/** The week as day buttons; `tap` gets the day. */
	const weekHtml = (chosen, w = week) => {
		const top = Math.max(...w.days.map((d) => d.session?.minutes ?? 0));
		return `<div class="week" role="group" aria-label="Week ${w.n}">${w.days
			.map((item) => {
				const s = item.session;
				const word = !s
					? 'rest'
					: s.status === 'done'
						? `${s.name}, done, ${hm(s.done)}`
						: s.status === 'missed'
							? `${s.name}, not ridden`
							: `${s.name}, ${hm(s.minutes)}`;
				return `<button class="day${s ? '' : ' off'}${item.today ? ' today' : ''}" data-d="${item.d}"${s ? ` data-kind="${s.kind}" data-status="${s.status}"` : ''}${chosen === undefined ? '' : ` aria-pressed="${chosen === item.d}"`} aria-label="${item.long}${item.today ? ', today' : ''}: ${word}"><b>${item.short}</b>${s ? `<i style="height:${Math.round(12 + 34 * (s.minutes / top))}px">${s.status === 'done' ? icon.check(16) : ''}</i>` : '<span></span>'}<span class="num">${s ? clock(s.done ?? s.minutes) : 'Rest'}</span></button>`;
			})
			.join('')}</div>`;
	};

	/* ---- the app's navigation ---- */
	const NAV = [
		['Home', '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>'],
		['Train', '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'],
		['Library', '<path d="M5 4v16M9 4v16M13 5l5 15"/>'],
		['Coach', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>'],
		['Rides', '<path d="M3 12h4l3-8 4 16 3-8h4"/>'],
		['More', '<path d="M5 12v.01M12 12v.01M19 12v.01" stroke-width="3.5"/>']
	];
	document.body.insertAdjacentHTML(
		'beforeend',
		`<div class="app-nav" aria-hidden="true">${NAV.map(([name, d]) => `<span${name === 'Coach' ? ' aria-current="page"' : ''}>${line(d, 22)}${name}</span>`).join('')}</div>`
	);

	const $ = (selector, root = document) => root.querySelector(selector);
	/** Give every `data-do` button its action. */
	const wire = (root = document) =>
		root.querySelectorAll('[data-do]').forEach((button) => {
			button.onclick = {
				start,
				why,
				feel,
				plan,
				ride: () => toast('Opens the ride'),
				open: () => toast('Opens the workout')
			}[button.dataset.do];
		});
	/** The main button for today's situation; nothing on a rest day. */
	const mainButton = () =>
		({
			ride: `<button class="go" data-do="start">${icon.play()}Start</button>`,
			done: '<button class="go quiet" data-do="ride">See the ride</button>',
			held: '<button class="go quiet" data-do="open">Open the workout</button>',
			rest: ''
		})[state];
	/** Today in a few words: a headline and what goes with it. */
	const headline = {
		ride: { title: 'Hard ride', big: '1 h 15', sub: 'Sweet spot, 3 × 12 min' },
		done: {
			title: 'Ride done',
			big: hm(day.session?.done),
			sub: `Next: ${next.long}, ${next.session.name.toLowerCase()}, ${hm(next.session.minutes)}`
		},
		rest: {
			title: 'Rest day',
			big: '',
			sub: `Next: tomorrow, ${next.session.name.toLowerCase()}, ${hm(next.session.minutes)}`
		},
		held: { title: 'Not today', big: '', sub: 'Planned: hard ride, 1 h 15' }
	}[state];

	return {
		state,
		art,
		today,
		week,
		weeks,
		day,
		next,
		goal,
		form,
		hm,
		clock,
		icon,
		poster,
		shape,
		shapesSvg,
		describe,
		outline,
		along,
		here,
		spans,
		Hill,
		change,
		note,
		noteHtml,
		sheet,
		toast,
		start,
		why,
		feel,
		plan,
		dayInfo,
		shapeOfDay,
		seasonFacts,
		formFacts,
		weekHtml,
		wire,
		mainButton,
		headline,
		QUESTIONS,
		question,
		saveCheckin,
		checkin: () => checkin,
		N,
		$,
		paint
	};
})();
