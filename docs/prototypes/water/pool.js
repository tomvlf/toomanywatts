// SPDX-License-Identifier: Apache-2.0
// The card to read at the pool. A phone does not record in the water, so this page records nothing: it
// shows the sets in large letters, remembers where you are, and lets you type the swim in afterwards.
// ?as=swim, swimmedium or swimhard is the workout. Load after posters.js.
{
	const q = new URLSearchParams(location.search);
	const who = q.get('who') === 'woman' ? 'woman' : 'man';
	/** Each set: how far, how fast, and the rest after it. */
	const WORKOUTS = {
		swim: {
			name: 'Easy swim',
			far: '1,800',
			time: '0:42',
			hard: 3,
			sets: [
				['200 m', 'Warm up', ''],
				['1,400 m', '2:10 /100 m', ''],
				['200 m', 'Easy', '']
			]
		},
		swimmedium: {
			name: '5 × 300 m',
			far: '2,300',
			time: '0:50',
			hard: 5,
			sets: [
				['400 m', 'Warm up', ''],
				...[1, 2, 3, 4, 5].map((i) => ['300 m', '1:55 /100 m', i < 5 ? '30 s rest' : '']),
				['400 m', 'Easy', '']
			]
		},
		swimhard: {
			name: '4 × 400 m',
			far: '2,400',
			time: '0:55',
			hard: 7,
			sets: [
				['500 m', 'Warm up', ''],
				...[1, 2, 3, 4].map((i) => ['400 m', '1:45 /100 m', i < 4 ? '45 s rest' : '']),
				['300 m', 'Easy', '']
			]
		}
	};
	const as = WORKOUTS[q.get('as')] ? q.get('as') : 'swimhard';
	const workout = WORKOUTS[as];
	let now = Math.min(Number(q.get('set') ?? 0), workout.sets.length);
	let awake = false;
	const icon = (d) =>
		`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
	const { fill, line, n, dice } = D;
	/** The water of one lane from above: light that dances, the black line and the rope under it. */
	const water = (w, h, seed, near) => {
		const roll = dice(seed + 3);
		const y = h * (near ? 0.68 : 0.5);
		const floats = P.range(Math.ceil(w / 15) + 1, (i) => {
			const red = Math.floor(i / 4) % 2;
			return `<rect x="${i * 15 - 6}" y="${n(h - 8)}" width="12.500" height="8" rx="3.200" fill="${red ? '#f0533f' : '#fffaf0'}"/><rect x="${i * 15 - 6}" y="${n(h - 3.4)}" width="12.500" height="3.400" rx="1.700" fill="${red ? '#b0281f' : '#d8cdb8'}"/>`;
		}).join('');
		return (
			fill(
				P.box(-10, y - (near ? 8 : 4), w + 20, near ? 16 : 8),
				'#0d5a6c',
				`opacity="${near ? 0.3 : 0.2}"`
			) +
			line(
				P.range(Math.ceil((w * h) / 2600), () => {
					const [x, yy, s] = [roll() * w, roll() * (h - 14), 0.7 + roll() * 0.7];
					return `M${n(x)} ${n(yy)}q${n(7 * s)} ${n(-5 * s)} ${n(14 * s)} 0t${n(14 * s)} 0`;
				}).join(''),
				'#fff',
				1.4,
				`opacity="${near ? 0.6 : 0.3}"`
			) +
			`<rect x="-4" y="${n(h - 5.4)}" width="${w + 8}" height="2" fill="#0d5a6c"/>` +
			floats
		);
	};
	/** Draws the water in every lane, once each lane has its height. */
	const paint = () => {
		document.querySelectorAll('.lane').forEach((lane, i) => {
			const [w, h] = [lane.clientWidth, lane.clientHeight];
			const svg = lane.querySelector(':scope > svg');
			svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
			const near = i === now;
			const k = Math.min(1.5, (0.3 * w) / 90, (h - 76) / 92);
			svg.innerHTML =
				water(w, h, i, near) +
				(near
					? `<g class="you"><g transform="translate(${n(w * 0.68)} ${n(h * 0.68)}) scale(${n(k)})">${WATERPOSTERS.above(F.WHO[who], i % 2 ? -1 : 1)}</g></g>`
					: '');
		});
	};
	const show = () => {
		const focus = document.activeElement?.dataset.set;
		const last = now >= workout.sets.length;
		document.querySelector('#pool').innerHTML =
			`<header><button type="button" class="round" data-back aria-label="Back to Home">${icon('<path d="M15 5l-7 7 7 7"/>')}</button><div><h1>${workout.name}</h1><p>${workout.far} m</p></div><button type="button" class="round" data-awake aria-pressed="${awake}" aria-label="Keep screen on">${icon('<path d="M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 1 0 0-9zM12 2v1.600M12 20.400V22M2 12h1.600M20.400 12H22M5 5l1.100 1.100M17.900 17.900 19 19M19 5l-1.100 1.100M6.100 17.900 5 19"/>')}</button></header><ol class="lanes">${workout.sets
				.map(
					([far, pace, rest], i) =>
						`<li class="${i === now ? 'now' : ''}"><button type="button" class="lane" data-set="${i}"${i === now ? ' aria-current="step"' : ''} aria-label="${far}, ${pace}${rest ? `, ${rest}` : ''}${i < now ? ', done' : ''}"><svg aria-hidden="true"></svg>${i < now ? `<i class="tick">${icon('<path d="M5 12.500l4.500 4.500L19 7"/>')}</i>` : ''}<div><b>${far}</b>${i === now ? `<span>${pace}</span>` : ''}</div>${i === now ? (rest ? `<span class="rest">${rest}</span>` : '') : `<span>${i < now ? '' : pace}</span>`}</button></li>`
				)
				.join('')}</ol><footer>${
				last
					? '<button type="button" class="go" data-typed>Type it in</button><button type="button" class="go quiet" data-back>Close</button>'
					: '<button type="button" class="go" data-next>Next</button><button type="button" class="go quiet" data-typed>Type it in</button>'
			}</footer>`;
		paint();
		if (focus !== undefined) document.querySelector(`[data-set="${focus}"]`)?.focus();
	};
	/** The sheet to type the swim in: only what you know afterwards. */
	const typed = () => {
		const sheet = document.querySelector('#typed');
		sheet.innerHTML = `<form method="dialog"><h2 id="typed-title">Your swim</h2><div class="pair"><label>Distance (m)<input name="far" inputmode="numeric" value="${workout.far}"></label><label>Time (h:mm)<input name="time" inputmode="numeric" value="${workout.time}"></label></div><fieldset><legend>How hard, 1 to 10</legend>${P.range(10, (i) => `<label><input type="radio" name="hard" value="${i + 1}"${i + 1 === workout.hard ? ' checked' : ''}>${i + 1}</label>`).join('')}</fieldset><button class="go" value="save">Save</button></form>`;
		sheet.showModal();
	};
	const home = (done) => {
		if (done) q.set('state', 'done');
		q.delete('set');
		location.href = `18-on-the-water.html?${q}`;
	};
	document.addEventListener('click', (e) => {
		const near = (name) => e.target.closest?.(name);
		if (near('[data-back]')) return home(false);
		if (near('[data-typed]')) return typed();
		if (near('[data-awake]')) {
			// The app asks the phone to stay awake here; the prototype only shows the button.
			awake = !awake;
			return near('[data-awake]').setAttribute('aria-pressed', awake);
		}
		if (near('[data-next]')) now += 1;
		else if (near('[data-set]')) now = Number(near('[data-set]').dataset.set);
		else return;
		show();
		if (near('[data-next]')) document.querySelector('footer .go').focus({ preventScroll: true });
	});
	document
		.querySelector('#typed')
		.addEventListener('close', (e) => e.target.returnValue === 'save' && home(true));
	// A lane grows when it is next, so the water is drawn again when it has its size.
	document.addEventListener('transitionend', (e) => e.target.matches('.lanes li') && paint());
	addEventListener('resize', paint);
	if (window.parent !== window) window.parent.postMessage({ page: 'pool' }, '*');
	show();
	document.fonts?.ready.then(paint);
}
