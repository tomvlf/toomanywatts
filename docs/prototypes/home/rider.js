// SPDX-License-Identifier: Apache-2.0
// Home prototype 16. The picture says what today is: the place and its colour are the kind of day,
// the hills are the workout, the rider's pose is the effort, the bottle is form and the road sign
// is the goal. The one thing you move is the day: tap another one and the rider is there.
{
	const { $, hm, icon, n1, minus } = H;
	const q = new URLSearchParams(location.search);
	const who = q.get('who') === 'woman' ? 'woman' : 'man';
	/** The clock of the prototype stands still, so that every picture is the same: ?hour=20 moves it. */
	const hour = Number(q.get('hour') ?? 14.5);
	const clock = (h) =>
		`${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
	/** Sunset on the sample's date in Flanders; the app can work it out from the date and place. */
	const SUNSET = 16.7;
	/** The day in the picture; ?day=1 opens on Tuesday. */
	let day = Number(q.get('day') ?? H.T);
	/** It is dark now, or it gets dark before the ride is done. */
	const light = (s) => {
		if (day !== H.T || !s || H.today()?.did) return {};
		return hour > SUNSET
			? { dark: true, lamp: true }
			: hour + s.min / 60 > SUNSET
				? { lamp: true }
				: {};
	};

	/* The menu of the app, as on the copied pages in app/, where the other drawings are. */
	const MENU = [
		['Home', 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5', 'tab'],
		['Coach', 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', 'tab gap'],
		['Calendar', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', 'wide'],
		['Chat', 'M4 5h16v11H10l-5 4v-4H4z', 'wide'],
		['Train', 'M13 2L4 14h7l-1 8 9-12h-7z', 'tab train gap'],
		['Library', 'M4 5h4v15H4zM10 5h4v15h-4zM16.5 5.5l3.8-1 3.2 14-3.8 1z', 'wide'],
		['Routes', 'M6 21c-8-9 12-8 8-14M5 21h2M14 10a3 3 0 1 0 0-6 3 3 0 1 0 0 6z', 'wide'],
		['Activities', 'M3 12h4l3-7 4 14 3-7h4', 'tab gap'],
		['Climbs', 'M2 20l7-12 4 6 3-4 6 10z', 'wide'],
		['Heatmap', 'M3 7h18M3 12h18M3 17h18M7 3v18M12 3v18M17 3v18', 'wide'],
		['Athlete', 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM4 21a8 8 0 0 1 16 0', 'tab gap'],
		['Time machine', 'M4.4 13.5a8 8 0 1 0 1.2-6L4 9.5M4 4.5v5h5M12.5 8v5l3.2 2', 'wide'],
		['Settings', 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4', 'wide foot'],
		['Privacy', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'wide']
	];
	/** Where a name in the menu or on a button leads: a page with new drawings. */
	const PAGES = {
		Coach: 'coach',
		Train: 'train',
		Library: 'library-hard',
		Routes: 'routes',
		Athlete: 'athlete',
		'Time machine': 'time-numbers'
	};
	const menu = $('.app-nav');
	menu.removeAttribute('aria-hidden');
	menu.setAttribute('role', 'navigation');
	menu.setAttribute('aria-label', 'Main');
	menu.innerHTML = `<img src="app-icon.webp" width="36" height="36" alt="">${MENU.map(
		([name, d, kind]) => {
			const art = H.line(`<path d="${d}"/>`, 22, 1.8);
			const here = name === 'Home' ? ' data-here aria-current="page"' : ` data-go="${name}"`;
			return `<span class="${kind}" role="link" tabindex="0"${here}>${kind.includes('train') ? `<i>${art}</i><em class="wide">Train</em>` : art + name}</span>`;
		}
	).join('')}`;
	/** Opens the copy of another page; false when there is none. */
	const walk = (name) => {
		const size = matchMedia('(min-width: 900px)').matches ? 'desk' : 'phone';
		if (PAGES[name]) location.href = `app/${size}-${PAGES[name]}.html`;
		return Boolean(PAGES[name]);
	};
	document.addEventListener(
		'click',
		(e) => {
			const name = e.target.closest?.('[data-go]')?.dataset.go;
			if (name && walk(name)) e.stopImmediatePropagation();
		},
		true
	);
	menu.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.click());
	// The page around the prototype shows which page you are on.
	if (window.parent !== window) window.parent.postMessage({ page: 'home' }, '*');

	const kindOf = (s) =>
		!s
			? 'rest'
			: s.sport === 'run'
				? 'run'
				: s.effort === 'easy' && s.min >= 120
					? 'long'
					: s.effort;
	/** How full the bottle is: the same rule as the Athlete page. */
	const water = () =>
		H.form ? P.clamp(0.5 + ((H.form.form / H.form.fitness) * 100) / 95, 0.05, 0.96) : 0.5;

	/** Everything the page says about the day in the picture. */
	const look = () => {
		const d = H.days[day];
		const now = day === H.T;
		const s = now ? H.session() : d.s;
		const t = S.today();
		const go = (attr, text, start) =>
			`<button type="button" class="go" ${attr}>${start ? icon.play() : ''}${text}</button>`;
		const also = (attr, text) => `<button type="button" class="go quiet" ${attr}>${text}</button>`;
		const { state } = H;
		if (now && H.phase() === 'new')
			return { kind: 'new', title: t.title, line: t.line, act: t.act };
		if (now && state === 'held' && s?.effort === 'hard')
			return {
				kind: 'hard',
				steps: s.steps,
				held: true,
				title: 'Not today',
				line: 'Soreness 6 of 7: keep it easy',
				act: go('data-easy', 'Ride easy') + also('data-go="Coach"', 'Why'),
				s
			};
		if (now && state === 'goal' && !s)
			return {
				kind: 'goal',
				title: 'Goal day',
				line: H.goal.name,
				act: go('data-start', 'Ride now', true)
			};
		if (now && state === 'bare' && !s)
			return {
				kind: 'easy',
				steps: [[60, 0.56]],
				title: 'Free day',
				line: 'Ride what you like',
				act: go('data-start', 'Ride now', true) + also('data-change', 'Pick one')
			};
		if (now && H.phase() === 'done')
			return {
				kind: kindOf(s),
				steps: s.steps,
				done: true,
				title: t.title,
				line: t.line,
				act: t.act,
				s
			};
		if (now && s)
			return {
				kind: kindOf(s),
				steps: s.steps,
				title: s.title,
				line: `${hm(s.min)}, done at ${clock(hour + s.min / 60)}`,
				act: t.act,
				s
			};
		if (now) return { kind: 'rest', title: t.title, line: t.line, act: t.act };
		const back = also('data-see="' + H.T + '"', 'Today');
		const when = H.when(d);
		if (d.did)
			return {
				kind: kindOf(d.s ?? H.build('ride', 'easy', d.did.min)),
				steps: (d.s ?? H.build('ride', 'easy', d.did.min)).steps,
				done: true,
				title: d.did.title,
				line: `${when}, ${hm(d.did.min)}, ${d.did.km} km`,
				act: go('data-last', 'See the ride') + back,
				s: d.s
			};
		if (d.s && d.i < H.T)
			return {
				kind: kindOf(d.s),
				steps: d.s.steps,
				absent: true,
				title: d.s.title,
				line: `${when}, ${d.missed ? 'missed' : 'nothing recorded'}`,
				act: d.missed
					? go(`data-swap="${day}"`, 'Do it today') + back
					: go('data-go="Import"', 'Import the ride') + also('data-go="Coach"', 'I missed it'),
				s: d.s
			};
		if (d.s)
			return {
				kind: kindOf(d.s),
				steps: d.s.steps,
				title: d.s.title,
				line: `${when}, ${hm(d.s.min)}`,
				act: go(`data-swap="${day}"`, 'Swap with today') + back,
				s: d.s
			};
		return {
			kind: 'rest',
			title: 'Rest day',
			line: when,
			act: go('data-go="Library"', 'Add a workout') + back
		};
	};

	/* ---- the week ---- */
	const TILE = {
		hard: ['#ffd98a', '#ee7a3f', '#4b1f36'],
		medium: ['#d8ec9f', '#4f9a52', '#1e4a34'],
		easy: ['#a9def4', '#6fbf73', '#236b55'],
		long: ['#ffd3ae', '#6f6bc9', '#2c2a6b'],
		run: ['#ffd3df', '#d9688c', '#7a2c50'],
		rest: ['#cfc6f7', '#a99be9', '#5b49b4']
	};
	const tile = (kind, steps, high) => {
		// As wide as the day is on this screen, so that nothing is cut off.
		const w = innerWidth >= 900 ? 48 : Math.max(44, Math.round((innerWidth - 80) / 7));
		const h = high;
		const mid = `<g transform="translate(${n1(w / 2 - 24)} 0)">`;
		if (kind === 'goal')
			return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="${w}" height="${h}" fill="#a5dcf3"/>${mid}<path d="M18 ${h}V9" stroke="#10333f" stroke-width="2.400" stroke-linecap="round"/><path d="M18 9h16v11H18z" fill="#fff"/><path d="M18 9h4v3.700h-4zM26 9h4v3.700h-4zM22 12.700h4v3.600h-4zM30 12.700h4v3.600h-4zM18 16.300h4V20h-4zM26 16.300h4V20h-4z" fill="#10333f"/></g><rect y="${h - 5}" width="${w}" height="5" fill="#5f6d74"/></svg>`;
		const [sky, hill, land] = TILE[kind];
		const s = steps && P.stage({ x0: 0, x1: w, foot: h - 5, peak: 7 }, steps, { rough: 0 });
		// The hills of the workout, or a moon on a rest day.
		const hills = s
			? D.fill(s.shape, hill) + D.line(s.crest, '#fff', 1.6, 'opacity=".85"')
			: `${mid}${D.fill('M27 7.500A7 7 0 1 0 33.500 17A8.400 8.400 0 0 1 27 7.500z', '#fff')}</g>`;
		return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="${w}" height="${h}" fill="${sky}"/>${hills}<rect y="${h - 5}" width="${w}" height="5" fill="${land}"/></svg>`;
	};
	const strip = () => {
		const days = H.days.slice(0, 7);
		const most = Math.max(60, ...days.map((d) => d.s?.min ?? 0));
		const room = innerWidth >= 900 ? 84 : innerHeight < 700 ? 40 : 56;
		return days
			.map((d) => {
				const min = d.did?.min ?? d.s?.min;
				const plan = d.s ?? (d.did && H.build('ride', 'easy', d.did.min));
				const open = d.s && !d.did && !d.missed && d.i < H.T;
				const goal = H.goal && !H.goal.days && d.i === H.T;
				const high = Math.round(
					goal ? room * 0.75 : plan ? 18 + (room - 18) * (plan.min / most) : 22
				);
				const mark = d.did
					? icon.check(13)
					: d.missed
						? H.line('<path d="M7 7l10 10M17 7 7 17"/>', 13, 3.4)
						: open
							? '?'
							: '';
				const said = `${d.i === H.T ? 'Today' : d.name}: ${d.did ? 'done, ' : d.missed ? 'missed, ' : open ? 'nothing recorded, ' : ''}${goal ? H.goal.name : d.s ? `${d.s.title}, ${hm(min)}` : 'rest'}`;
				return `<button type="button" data-see="${d.i}" class="${d.i === H.T ? 'now' : ''} ${open ? 'open' : ''} ${d.missed ? 'missed' : ''}" aria-pressed="${d.i === day}" aria-label="${said}"><i style="--h:${high}px">${tile(goal ? 'goal' : kindOf(plan), plan?.steps, high)}${mark ? `<em>${mark}</em>` : ''}</i><b>${d.i === H.T ? 'Today' : d.short}</b><span>${goal ? 'Goal' : min ? S.short(min) : 'Rest'}</span></button>`;
			})
			.join('');
	};

	/* ---- the picture ---- */
	const POSE = { hard: 'climb', medium: 'steady', easy: 'easy', long: 'steady', goal: 'wait' };
	/** Who is in the picture: the drawing, where the balloon points to, and on which side it stands. */
	const cast = (l, pose) => {
		const c = F.WHO[who];
		if (l.absent) return { art: F.alone(who, { water: water() }), mouth: null };
		if (l.kind === 'rest') return { art: F.lounger(who), mouth: [6, -70], where: 'above' };
		if (l.kind === 'new')
			return {
				art:
					F.alone(who, { water: 1 }) +
					F.helmet([98, -66], 26, c) +
					F.rideShoe([137, 15], 2, c, true) +
					F.rideShoe([146, 18], -5, c, false),
				mouth: [0, 0]
			};
		if (l.kind === 'run')
			return {
				art: F.runShadow() + F.runner(who, { up: l.done, night: l.dark }),
				mouth: l.done ? [72, -118] : [34, -124],
				where: l.done ? 'after' : ''
			};
		const j = F.joints(pose);
		return {
			art:
				F.shadow(pose) +
				(l.lamp ? P.beams() : '') +
				F.rider(pose, who, {
					water: water(),
					number: l.kind === 'goal',
					lamp: l.lamp,
					night: l.dark
				}),
			mouth: [j.skull[0] + (l.done ? 19 : -18), j.skull[1] - 2],
			where: l.done ? 'after' : ''
		};
	};
	/** What happened, on top of the place: flags and cheers after the ride, a barrier when it waits. */
	const extras = (l, v, place) => {
		if (l.done && place.stage)
			return {
				land:
					P.flags(place.stage) +
					(l.kind === 'hard' ? P.crowd(v, -6, place.fans, 5) + P.crowd(v, 5, place.fans, 23) : ''),
				near: P.confetti(v, ['#fbb13c', '#f0533f', '#ffffff', '#1d8388'])
			};
		if (l.held)
			return {
				land:
					P.cloud(v.x0 + 52, v.clear + 34, 1.5, '#b3a7b6') +
					P.cloud(v.x0 + 4, v.clear + 46, 1.7, '#8d8398') +
					P.cloud(v.x1 - 86, v.clear + 48, 1.9, '#8d8398'),
				near: `<g transform="translate(155 ${n1(P.on(v, 155, 32))}) rotate(-7) scale(.92)">${P.barrier()}</g>`
			};
		return { land: '', near: '' };
	};
	/** The size the picture was drawn for. */
	let drawn = '';
	const size = () => {
		const [pic, card] = [$('.pic:not(.old)'), $('.card')];
		return [pic.clientWidth, pic.clientHeight, card.offsetTop, innerWidth].join();
	};
	const paint = () => {
		const pic = $('.pic:not(.old)');
		if (!pic) return;
		drawn = size();
		const part = (name) => pic.querySelector(name);
		const [w, h] = [pic.clientWidth, pic.clientHeight];
		const wide = innerWidth >= 900;
		const l = { ...look(), ...light(H.session()) };
		const small = h < 620 && !wide;
		const low = wide ? h * 0.86 : $('.card').offsetTop - (small ? 24 : 38);
		const top = part('.words').offsetHeight;
		const written = l.s && l.s.effort !== 'easy' && !l.held && !l.done && !l.absent;
		const label = written ? (small ? 24 : wide ? 56 : 42) : 8;
		// The rider is as large as the room between the words and the card allows.
		const k = P.clamp(
			Math.min(
				(w - (wide ? 230 : 92)) / 166,
				(low - top - label - (small ? 12 : 26)) / (l.done ? 204 : l.kind === 'goal' ? 216 : 182)
			),
			0.4,
			4.4
		);
		// On a short screen the rider is small and stands further in, so that the balloon fits behind.
		const left = (w - 166 * k) * (wide || w - 166 * k > 130 ? 0.42 : 0.2);
		const slope = l.kind === 'hard' ? 7 : 0;
		const v = {
			x0: -33.5 - left / k,
			x1: -33.5 + (w - left) / k,
			y0: 34 - low / k,
			y1: 34 + (h - low) / k,
			clear: 34 - (low - top) / k,
			foot: -30,
			peak: 34 - (low - top - label - 8 - (l.done ? 24 * k : 0)) / k,
			steps: l.steps,
			who,
			water: water(),
			dark: l.dark,
			rise: (x) => -(x - 49.5) * Math.tan((slope * Math.PI) / 180)
		};
		const px = (x, y) => [left + (x + 33.5) * k, low + (y - 34) * k];
		const place = P.SCENES[l.kind](v);
		pic.style.setProperty('--ink', l.dark ? '#ffffff' : place.ink);
		pic.classList.toggle('absent', !!l.absent);
		// A hammock and a parked bike belong to their place; a rider goes along.
		pic.classList.toggle('stays', !!l.absent || l.kind === 'rest' || l.kind === 'new');
		const move = `translate(${n1(left + 33.5 * k)} ${n1(low - 34 * k)}) scale(${Math.round(k * 1000) / 1000})`;
		const tilt = slope ? `rotate(${-slope} 49.500 34)` : '';
		const pose = l.done ? 'won' : l.held ? 'wait' : POSE[l.kind];
		const { art, mouth, where } = cast(l, pose);
		const more = extras(l, v, place);
		// The road sign: right of the front wheel, or behind the saddle when the road is closed.
		const sign = part('.sign');
		let pole = '';
		if (sign) {
			const size = Math.max(small ? 54 : 64, 35 * k);
			const X = l.held
				? -33.5 + (size / 2 + 6 - left) / k
				: Math.min(156, v.x1 - (size / 2 + 6) / k);
			const foot = 26 + v.rise(X);
			const board = l.kind === 'rest' ? -16 : l.held ? foot - 78 : foot - 32;
			const [x, y] = px(X, board);
			sign.style.cssText = `--size:${n1(size)}px;left:${n1(x)}px;top:${n1(y)}px`;
			if (l.kind !== 'rest')
				pole =
					D.line(`M${n1(X)} ${n1(foot)}V${n1(board - 4)}`, '#e6edeb', 3.4) +
					D.line(`M${n1(X + 1)} ${n1(foot)}V${n1(board - 4)}`, '#a5b5b1', 1.3);
		}
		const [land, rider, front] = pic.querySelectorAll('svg.layer:not(.before)');
		for (const svg of [land, rider, front]) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
		land.innerHTML = `<g transform="${move}">${place.back}${place.stage ? P.crest(place.stage, place.crest) : ''}${place.over ?? ''}${more.land}${place.road ? P.road(v, place.road) : ''}${l.dark ? P.night(v, place) + (place.stage ? P.crest(place.stage, '#fff3cf') : '') : ''}${pole}</g>`;
		rider.innerHTML = `<g transform="${move}"><g transform="${tilt}">${art}</g>${more.near}</g>`;
		front.innerHTML = `<g transform="${move}"${l.dark ? ' opacity=".45"' : ''}>${place.front(52)}</g>`;
		// Words on the hills.
		part('.peaks').innerHTML =
			place.stage && written
				? place.stage.tops
						.map((t, i) => {
							const [x, y] = px(t.x, t.y);
							return `<span class="peak" style="left:${n1(x)}px;top:${n1(y - 7)}px">${t.min} min${small || i ? '' : `<small>${l.s.target}</small>`}</span>`;
						})
						.join('')
				: '';
		// The balloon stands behind the head.
		const says = part('.says');
		if (says) says.hidden = !mouth;
		if (says && mouth) {
			const p = D.turn([mouth[0] - 49.5, mouth[1] - 34], -slope);
			const [x, y] = px(p[0] + 49.5, p[1] + 34);
			const room = says.offsetWidth;
			says.className = `pill says ${where ?? ''}`;
			says.style.left = `${n1(where === 'after' ? Math.min(x + 8, w - room - 10) : where === 'above' ? Math.max(x, room * 0.3 + 10) : Math.max(x - 10, room + 10))}px`;
			says.style.top = `${n1(where === 'above' ? y - 12 : where === 'after' ? y + Math.max(26, 12 * k) : y)}px`;
		}
	};
	const bottleIcon = () =>
		`<svg viewBox="-6 -25 12 26" width="15" height="32" aria-hidden="true">${F.bottle([0, 0], 0, water(), F.WHO[who])}</svg>`;

	/** Draws the page. `way` is 1 for a later day and -1 for an earlier one: the land then moves past. */
	const show = (way = 0) => {
		const l = { ...look(), ...light(H.session()) };
		const w = H.week();
		const old = way && !H.still ? $('.pic:not(.old)') : null;
		$('.pic.old')?.remove();
		$('.who.before')?.remove();
		const late = l.lamp && !l.dark && l.s;
		$('#main').innerHTML =
			`<section class="pic"><svg class="layer land" aria-hidden="true"></svg><div class="peaks" aria-hidden="true"></div><svg class="layer who" aria-hidden="true"></svg><svg class="layer near" aria-hidden="true"></svg><div class="words"><h1>${l.title}</h1><p class="sub">${l.line}</p>${late ? `<p class="sub late">${icon.moon(18)}Dark at ${clock(SUNSET)}</p>` : ''}${H.state === 'warn' && day === H.T ? `<p class="care">${H.line('<path d="M12 4 2.500 20h19z"/><path d="M12 10v4M12 17v.01"/>', 20, 2.2)}Soreness 6 of 7: keep today easy.</p>` : ''}</div>${
				H.known
					? `${H.goal?.days ? `<button type="button" class="sign" data-go="Coach" aria-label="${H.goal.name}, ${H.goal.days} days"><b>${H.goal.days} days</b></button>` : ''}<button type="button" class="pill says" data-form aria-label="Form: ${H.form.word}, ${minus(H.form.form)}">${bottleIcon()}${H.form.word}</button>`
					: ''
			}</section><section class="card">${
				H.known
					? `<div class="head"><b>This week</b><span>${H.goal ? `${hm(w.done)} of ${hm(w.plan)}` : hm(w.done)}</span></div><div class="strip" role="group" aria-label="Days">${strip()}</div>`
					: ''
			}<div class="act">${l.act}</div>${S.rows(['week', 'form', ...(H.goal && !H.goal.days ? ['goal'] : [])])}</section>`;
		paint();
		const pic = $('.pic');
		if (old) {
			old.classList.add('old');
			old.inert = true;
			$('#main').prepend(old);
			pic.style.setProperty('--way', way);
			old.style.setProperty('--way', way);
			pic.classList.add('ride');
			const rider = old.classList.contains('stays') ? null : old.querySelector('.who');
			if (rider) {
				rider.classList.add('before');
				pic.querySelector('.land').after(rider);
			}
			setTimeout(() => (old.remove(), rider?.remove(), pic.classList.remove('ride')), 760);
		}
	};
	/** Rides to another day of this week. */
	const ride = (to) => {
		if (to === day || to < 0 || to > 6 || !H.known) return;
		const way = Math.sign(to - day);
		day = to;
		show(way);
		$(`.strip [data-see="${day}"]`)?.focus({ preventScroll: true });
	};
	H.draw(() => show());
	$('.pic').classList.add('arrive');
	setTimeout(() => $('.pic')?.classList.remove('arrive'), 1000);
	S.fit($('#main'), () => size() !== drawn && paint());
	document.fonts?.ready.then(() => size() !== drawn && paint());

	document.addEventListener('click', (e) => {
		const near = (name) => e.target.closest?.(name);
		if (near('[data-easy]')) return H.use(H.build('ride', 'easy', 45));
		if (near('[data-see]')) return ride(Number(near('[data-see]').dataset.see));
		const swap = near('[data-swap]');
		if (swap) {
			// Today and the other day trade places.
			const [a, b] = [H.today(), H.days[swap.dataset.swap]];
			const [one, two] = [a.s, b.s];
			const put = (x, y) => {
				[a.s, b.s] = [x, y];
				if (b.missed !== undefined) b.missed = b.s === two;
				day = H.T;
				show();
			};
			put(two, one);
			H.toast('Swapped', () => put(one, two));
		}
	});
	// Left and right: arrow keys in the week, a swipe on the picture.
	document.addEventListener('keydown', (e) => {
		if (!e.target.closest?.('.strip') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
		e.preventDefault();
		ride(day + (e.key === 'ArrowRight' ? 1 : -1));
	});
	let from = null;
	document.addEventListener(
		'pointerdown',
		(e) => (from = e.target.closest?.('.pic') ? [e.clientX, e.clientY] : null)
	);
	document.addEventListener('pointerup', (e) => {
		if (!from) return;
		const [x, y] = [e.clientX - from[0], e.clientY - from[1]];
		from = null;
		if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) ride(day + (x < 0 ? 1 : -1));
	});
	// Start: the rider sets off, then the recorder opens.
	document.addEventListener(
		'click',
		(e) => {
			const pic = $('.pic');
			if (
				!e.target.closest?.('.act [data-start]') ||
				H.still ||
				!pic.querySelector('.who .roll') ||
				H.phase() === 'new'
			)
				return;
			e.stopImmediatePropagation();
			if (pic.classList.contains('off')) return;
			pic.classList.add('off');
			setTimeout(() => {
				H.start();
				pic.classList.remove('off');
			}, 520);
		},
		true
	);
}
