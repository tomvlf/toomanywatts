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
				: s.sport === 'swim' || s.sport === 'row'
					? s.sport + ({ easy: '', medium: 'medium' }[s.effort] ?? 'hard')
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
				kind: kindOf(s),
				steps: s.steps,
				held: true,
				title: 'Not today',
				line: 'Soreness 6 of 7: keep it easy',
				act:
					go('data-easy', { swim: 'Swim easy', row: 'Row easy' }[s.sport] ?? 'Ride easy') +
					also('data-go="Coach"', 'Why'),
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
				act:
					s.sport === 'swim' || s.sport === 'row' ? go('data-last', `See the ${s.sport}`) : t.act,
				s
			};
		if (now && s)
			return {
				kind: kindOf(s),
				steps: s.steps,
				title: s.title,
				line: `${s.far ?? hm(s.min)}, done at ${clock(hour + s.min / 60)}`,
				// A phone cannot record in the water: a swim opens as a card to read at the pool.
				act:
					s.sport === 'swim'
						? go('data-pool', 'At the pool') + also('data-change', 'Change')
						: t.act,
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
				act:
					go(
						'data-last',
						`See the ${d.s?.sport === 'swim' || d.s?.sport === 'row' ? d.s.sport : 'ride'}`
					) + back,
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
					: go(
							'data-go="Import"',
							`Import the ${d.s.sport === 'swim' || d.s.sport === 'row' ? d.s.sport : 'ride'}`
						) + also('data-go="Coach"', 'I missed it'),
				s: d.s
			};
		if (d.s)
			return {
				kind: kindOf(d.s),
				steps: d.s.steps,
				title: d.s.title,
				line: `${when}, ${d.s.far ?? hm(d.s.min)}`,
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
	const tile = (kind, steps, high) => {
		// As wide as the day is on this screen, so that nothing is cut off.
		const w = innerWidth >= 900 ? 48 : Math.max(44, Math.round((innerWidth - 80) / 7));
		return `<svg viewBox="0 0 ${w} ${high}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${HOME.tile(kind, steps, w, high)}</svg>`;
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
		const small = h < 620 && !wide;
		const l = { ...look(), ...light(H.session()) };
		const written = l.s && l.s.effort !== 'easy' && !l.held && !l.done && !l.absent;
		const [sign, says] = [part('.sign'), part('.says')];
		const art = HOME.picture(
			{ ...l, who, water: water(), written },
			{
				w,
				h,
				wide,
				card: $('.card').offsetTop,
				words: part('.words').offsetHeight,
				sign: Boolean(sign),
				balloon: says ? says.offsetWidth : 0
			}
		);
		pic.style.setProperty('--ink', art.ink);
		pic.classList.toggle('absent', !!l.absent);
		pic.classList.toggle('stays', art.stays);
		if (sign)
			sign.style.cssText = `--size:${n1(art.sign.size)}px;left:${n1(art.sign.x)}px;top:${n1(art.sign.y)}px`;
		const [land, rider, front] = pic.querySelectorAll('svg.layer:not(.before)');
		for (const svg of [land, rider, front]) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
		land.innerHTML = art.land;
		rider.innerHTML = art.rider;
		front.innerHTML = art.front;
		// Words on the hills.
		part('.peaks').innerHTML = art.tops
			.map(
				(t, i) =>
					// A pace is wide: it stands above its distance, where nothing is beside it.
					`<span class="peak" style="left:${n1(t.x)}px;top:${n1(t.y)}px">${t.label && !i && !small ? `<small>${l.s.target}</small>` : ''}${t.label ?? `${t.min} min`}${small || i || t.label ? '' : `<small>${l.s.target}</small>`}</span>`
			)
			.join('');
		if (says) says.hidden = !art.says;
		if (says && art.says) {
			says.className = `pill says ${art.says.where}`;
			says.style.left = `${n1(art.says.x)}px`;
			says.style.top = `${n1(art.says.y)}px`;
		}
	};
	const bottleIcon = () =>
		`<svg viewBox="-6 -25 12 26" width="15" height="32" aria-hidden="true">${HOME.bottle(who, water())}</svg>`;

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
		if (near('[data-easy]')) return H.use(H.easy ?? H.build('ride', 'easy', 45));
		if (near('[data-pool]')) return (location.href = `19-at-the-pool.html${location.search}`);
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
