// SPDX-License-Identifier: Apache-2.0
// Coach: the road to the goal as real land, and you can pull it. The places of the weeks and the
// words come from the same sums as the page itself (road.ts); the drawing comes from road.js.
(() => {
	if (A.now || A.page !== 'coach') return;
	const { n } = D;
	const { one, all } = A;
	const [stage, pull] = [one('.stage'), one('.pull')];
	const { w, h } = A.box(stage);
	const wide = !A.phone;
	/** The numbers in a transform of the page. */
	const place = (value, unit = '') =>
		value
			.match(new RegExp(`translate\\(([\\d.]+)${unit},? ([\\d.]+)${unit}\\)`))
			.slice(1)
			.map(Number);

	/* ---- the season of this page, and where its weeks lie (road.ts) ---- */
	const FAR = 2.4;
	const weeks = [
		235, 255, 265, 195, 295, 320, 345, 235, 370, 395, 410, 290, 430, 455, 460, 325, 135
	];
	const [current, now, goal] = [6, 7, weeks.length + 1];
	const [, fy] = place(one('#land g').getAttribute('transform'));
	const [, me] = place(one('#rider').style.transform, 'px');
	const rise = ((me - fy) * (goal - now + FAR)) / (goal - now);
	const size = {
		w,
		h,
		top: me - rise,
		me,
		rise,
		step: rise / FAR,
		mid: w / 2,
		reach: Math.min(wide ? 210 : 104, w * 0.26),
		near: rise < 130 ? 0.9 : rise < 190 ? 1.6 : 2.55,
		end: wide ? h + 40 : me / 0.8 - 4
	};
	const spot = (u, at) => {
		const d = u - at;
		const s = d >= 0 ? FAR / (d + FAR) : Math.min(1.5, 1 - d * 0.18);
		return {
			d,
			s,
			x: size.mid + size.reach * Math.sin(u * 0.75) * Math.min(1, s),
			y: d >= 0 ? me - (rise * d) / (d + FAR) : me - size.step * d
		};
	};
	const placeOf = (i) => (i === current ? now : i + 1);

	/* ---- the land and you ---- */
	const query = new URLSearchParams(location.search);
	/** ?goal=trail and so on shows the land of another goal. */
	const LANDS = { ...GOALS, ...globalThis.WATERGOALS };
	const name = LANDS[query.get('goal')]?.sky ? query.get('goal') : 'fondo';
	const look = LANDS[name];
	const land = ROAD.land({ size, spot, goal, weeks, current, now, wide, look });
	const svg = A.replace(one('#land'), w, h, land.art);
	svg.style.overflow = 'hidden';
	one('#far').style.display = 'none';
	one('#rider').remove();
	const you = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	you.setAttribute('viewBox', '-60 -110 120 120');
	you.setAttribute('aria-hidden', 'true');
	const tall = 120 * 0.56 * (wide ? 1.3 : 1);
	you.style.cssText = `position:absolute;left:0;top:0;z-index:2;width:${n(tall)}px;height:${n(tall)}px;margin:${n((-tall * 110) / 120)}px 0 0 ${n(-tall / 2)}px;overflow:visible;pointer-events:none;will-change:transform;transform-origin:50% ${n((100 * 110) / 120)}%`;
	const who = query.get('who') ?? 'man';
	you.innerHTML = look.you ? look.you(who) : ROAD.rider(who, look.run);
	// Oars are wide: the words of a week lie over them.
	if (look.water) you.style.zIndex = 0;
	one('#stops').after(you);

	/* ---- the weeks beside the road: the words of the page on the stones of the drawing ---- */
	const most = Math.max(...weeks);
	const sample = one('.stop:not(.done):not(.here)');
	const time = (m) =>
		`${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
	const done = [155, 249, 215, 192, 297, 320, 60];
	const buttons = weeks.map((_, i) => {
		const el = sample.cloneNode(true);
		el.setAttribute('aria-label', `Week ${i + 1}`);
		el.addEventListener('click', () => rollTo(placeOf(i)));
		return el;
	});
	one('#stops').replaceChildren(...buttons);
	const put = (at) => {
		const under =
			at > goal - 0.5 ? weeks.length : Math.min(weeks.length, Math.max(1, Math.round(at))) - 1;
		weeks.forEach((minutes, i) => {
			const el = buttons[i];
			const p = spot(placeOf(i), at);
			const here = i === under;
			const shown = p.d < size.near && p.y < size.end && (here || p.d > 0 || p.y - me > 46);
			el.style.display = shown ? '' : 'none';
			if (!shown) return;
			const stone = ROAD.stone({
				minutes,
				most,
				place: placeOf(i),
				at,
				spot,
				u: wide ? 1.3 : 1,
				lane: look.water?.wide
			});
			/* The words stand on the inside of the bend, or on the other side when your head is there. */
			const me2 = spot(at, at);
			const inner = p.x > size.mid;
			const reach = stone.x + (inner ? -1 : 1) * (stone.high / 2 + 50);
			const behindYou =
				!here && p.d > 0 && me2.y - p.y < tall * 1.55 && Math.abs(reach - me2.x) < 50 + tall * 0.18;
			const left = behindYou ? !inner : inner;
			const across = here ? 60 : Math.max(24, stone.high);
			if (look.water) el.style.zIndex = 1;
			el.classList.toggle('left', left);
			el.classList.toggle('here', here);
			el.classList.toggle('done', i < current);
			const x = here ? p.x : stone.x;
			el.style.transform = `translate(${n(left ? x + across / 2 - w : x - across / 2)}px, ${n((here ? p.y : stone.foot - stone.high * 0.42) - 24)}px)`;
			el.style.setProperty('--size', `${n(across)}px`);
			const [mark, words] = [one('i', el), one('span', el)];
			mark.style.cssText = `background:none;box-shadow:none;color:#4c1430;font-weight:800;font-size:${n(Math.max(12, stone.high * 0.36))}px`;
			mark.textContent = here ? '' : i < current ? '✓' : `${i + 1}`;
			words.innerHTML = here
				? `<b class="${sample.querySelector('span').className}">Week ${i + 1}</b> ${i > current ? '--' : time(done[i])} of ${time(minutes)}`
				: i === current
					? 'Today'
					: time(minutes);
			words.style.opacity = Math.min(
				1,
				Math.max(0, Math.min((size.near - p.d) / 0.4, (size.end - p.y) / 24))
			);
		});
	};

	/* ---- pulling ---- */
	const back = one('.pill.back');
	const at = () => Math.min(goal, Math.max(1, goal - pull.scrollTop / size.step));
	const rollTo = (to, behavior = 'smooth') =>
		pull.scrollTo({ top: (goal - to) * size.step, behavior });
	const draw = () => {
		const here = at();
		land.move(svg, here);
		put(here);
		const p = spot(here, here);
		look.stroke?.(you, here);
		you.style.transform = `translate(${n(p.x)}px, ${n(p.y)}px) rotate(${n(Math.cos(here * 0.75) * 5)}deg)`;
		if (back) back.hidden = Math.abs(here - now) < 0.5;
	};
	one('#track').style.height = `${h + (goal - 1) * size.step}px`;
	let waiting = 0;
	pull.addEventListener('scroll', () => {
		cancelAnimationFrame(waiting);
		waiting = requestAnimationFrame(draw);
	});
	pull.addEventListener('scrollend', () => {
		const rests = [...weeks.map((_, i) => placeOf(i)), goal];
		const rest = rests.reduce((a, b) => (Math.abs(b - at()) < Math.abs(a - at()) ? b : a));
		if (Math.abs(rest - at()) * size.step > 1.5) rollTo(rest);
	});
	back?.addEventListener('click', () => rollTo(now));
	rollTo(Number(query.get('week')) || now, 'instant');
	if (name !== 'fondo') {
		one('h1', stage).textContent = look.name;
		stage.style.setProperty('--g3', look.ground[2]);
		one('.head', stage).style.color = look.ink;
	}
	draw();

	/* ---- the whole season as one hill, beside the road on a computer ---- */
	const card = one('svg[aria-label="Your season as a climb"]');
	if (!card || !card.getBoundingClientRect().width) return;
	const [, , cw, ch] = card.getAttribute('viewBox').split(' ').map(Number);
	const own = all('path', card).map((p) => ({
		d: p.getAttribute('d'),
		color: p.getAttribute('fill') ?? '',
		dash: p.getAttribute('stroke-dasharray'),
		stroke: p.getAttribute('stroke')
	}));
	const [ex] = place(one('g', card).getAttribute('transform'));
	const layers = own.filter((p) => /ground-/.test(p.color)).map((p) => p.d);
	const ridden = own.find((p) => p.stroke && !p.dash && /^M[\d.]+ [\d.]+L/.test(p.d));
	const coming = own.find((p) => p.dash);
	const points = [...(ridden ? A.points(ridden.d) : []), ...A.points(coming.d)];
	const me3 = points.findIndex(([x]) => x >= ex);
	const text = all('text', card)
		.map((el) => el.outerHTML)
		.join('');
	A.replace(
		card,
		cw,
		ch,
		SEASON.back(look, { w: cw, h: ch, high: Math.min(...points.map(([, y]) => y)) }) +
			SEASON.land(look, { w: cw, h: ch, layers, points, done: me3, me: me3 }) +
			text
	);
})();
