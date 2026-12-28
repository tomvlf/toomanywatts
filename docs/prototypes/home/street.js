// SPDX-License-Identifier: Apache-2.0
// Prototype 11: draws this week as a Flemish street. One unit is one pixel of the street's own
// drawing, in which every house is 100 wide; the whole street is scaled to the page.
{
	const { $, hm, n1 } = H;
	const { fill, line } = D;
	const INK = '#2b2a2e';
	const RED = '#d8352a';
	const MUSTARD = '#f0ae2c';
	const CREAM = '#fdf3dc';
	const LIGHT = '#8cc4d8';
	const DEEP = '#2d5f86';
	const rect = (x, y, w, h, color, more = '') =>
		`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${color}" ${more}/>`;
	/** Facade color by effort: easy light blue, long deep blue, medium mustard, hard red. */
	const paintOf = (s) =>
		s.effort === 'hard' ? RED : s.effort === 'medium' ? MUSTARD : s.min >= 120 ? DEEP : LIGHT;

	/** A gable on top of a facade of width w at height y: stepped, bell, or a plain point. */
	const gable = (kind, w, y) => {
		const m = w / 2;
		if (kind === 'step') {
			const k = 5;
			const [sx, sy] = [(m - 9) / k, 13];
			let d = `M0 ${y}`;
			for (let i = 0; i < k; i++) d += `V${n1(y - sy * (i + 1))}H${n1(sx * (i + 1))}`;
			d += `V${n1(y - sy * k - 12)}H${n1(w - sx * k)}V${n1(y - sy * k)}`;
			for (let i = k - 1; i >= 0; i--) d += `H${n1(w - sx * i)}V${n1(y - sy * i)}`;
			return [`${d}z`, sy * k + 12];
		}
		if (kind === 'bell')
			return [
				`M0 ${y}V${y - 10}H6C8 ${y - 34} 26 ${y - 30} 27 ${y - 56}H${m - 14}C${m - 14} ${y - 76} ${m + 14} ${y - 76} ${m + 14} ${y - 56}H${w - 27}C${w - 26} ${y - 30} ${w - 8} ${y - 34} ${w - 6} ${y - 10}H${w}V${y}z`,
				71
			];
		return [`M0 ${y}L${m} ${y - 56}L${w} ${y}z`, 56];
	};
	/** A window; lit when the day is done. */
	const pane = (x, y, w, h, on, frame = CREAM) =>
		rect(x - 2.5, y - 2.5, w + 5, h + 5, frame) +
		rect(x, y, w, h, on ? MUSTARD : INK) +
		line(`M${x + w / 2} ${y}v${h}M${x} ${y + h * 0.36}h${w}`, frame, 2.2) +
		rect(x - 5, y + h + 2.5, w + 10, 3.6, frame);
	/** One day. Origin: the left foot of the house on the pavement. */
	const house = (d, kind, per) => {
		const W = 100;
		const s = d.s ?? { min: d.did.min, effort: 'easy', sport: 'ride' };
		const min = d.did?.min ?? s.min;
		const color = paintOf({ ...s, min });
		const on = Boolean(d.did);
		const now = d.i === H.T && !on;
		const tall = 78 + min * per;
		const [top, up] = gable(kind, W, -tall);
		const pale = CREAM;
		const rows = Math.max(1, Math.round((tall - 74) / 56));
		const gap = (tall - 70) / rows;
		let art =
			kind === 'bell' ? '' : rect(77, -tall - 58, 11, 58, INK) + rect(74.5, -tall - 62, 16, 5, RED);
		if (on && kind !== 'bell')
			art += `<g fill="#fff"><circle cx="85" cy="${n1(-tall - 74)}" r="6"/><circle cx="92" cy="${n1(-tall - 88)}" r="8.500"/><circle cx="103" cy="${n1(-tall - 104)}" r="11"/></g>`;
		art += fill(top, color);
		art += rect(0, -tall, W, tall, color);
		// Side in shade, so the street has light from the left.
		art += rect(W - 11, -tall, 11, tall, INK, 'opacity=".13"');
		if (kind === 'step') art += line(`M${W * 0.18} ${n1(-tall)}H${W * 0.82}`, pale, 3);
		if (kind === 'point') {
			art += line(`M2 ${n1(-tall)}L${W / 2} ${n1(-tall - 55)}L${W - 2} ${n1(-tall)}`, INK, 7);
		}
		if (kind === 'bell') art += line(`M0 ${n1(-tall)}H${W}`, pale, 4);
		art += `<circle cx="${W / 2}" cy="${n1(-tall - up * 0.42)}" r="8" fill="${CREAM}"/><circle cx="${W / 2}" cy="${n1(-tall - up * 0.42)}" r="5.2" fill="${on ? MUSTARD : INK}"/>`;
		for (let r = 0; r < rows; r++) {
			const y = -tall + 13 + r * gap;
			const h = Math.min(35, gap - 17);
			art += pane(17, y, 21, h, on) + pane(W - 38, y, 21, h, on);
		}
		// Ground floor: a door and a window, or today's open door with light behind it.
		if (now)
			art +=
				rect(29, -58, 42, 58, CREAM) +
				rect(33, -54, 34, 54, MUSTARD) +
				fill('M33 -54L17 -47V3L33 0z', INK) +
				`<circle cx="20.500" cy="-23" r="1.800" fill="${CREAM}"/>` +
				line('M50 -54V-61', CREAM, 3);
		else
			art +=
				rect(13, -48, 26, 48, CREAM) +
				rect(16, -45, 20, 45, on ? DEEP : INK) +
				rect(19, -41, 14, 11, on ? MUSTARD : color) +
				pane(54, -42, 30, 25, on);
		art += rect(0, -4, W, 4, INK, 'opacity=".3"');
		return { art, top: tall + up };
	};
	/** A rest day: a low wall with a tree behind it. */
	const garden = (i, now) => {
		const big = [0.92, 1.12, 1, 1.05][i % 4];
		const crown = i % 2 ? '#5d8a4c' : '#47743f';
		const y = -86 * big;
		return (
			line(
				`M50 0V${n1(y)}M50 ${n1(y * 0.55)}L36 ${n1(y * 0.8)}M50 ${n1(y * 0.68)}L64 ${n1(y * 0.92)}`,
				INK,
				5
			) +
			`<ellipse cx="50" cy="${n1(y - 22)}" rx="${35 * big}" ry="${43 * big}" fill="${crown}"/><path d="M50 ${n1(y - 22 - 43 * big)}a${35 * big} ${43 * big} 0 0 1 0 ${86 * big}z" fill="${INK}" opacity=".14"/>` +
			rect(-1, -27, 102, 27, '#c98a55') +
			rect(-1, -31, 102, 6, CREAM) +
			line(
				'M12 -13h20M46 -13h20M80 -13h14M-1 -6.500h12M28 -6.500h22M64 -6.500h20M-1 -19.500h20M34 -19.500h20M68 -19.500h22',
				'#a86c3c',
				1.6
			) +
			(now
				? // A bench with a hat on it: nothing to do today.
					line('M20 -10H80M26 -10V2M74 -10V2M20 -22H80M26 -22V-10M74 -22V-10', INK, 4.5)
				: '')
		);
	};
	/** The house that your first ride will build. */
	const plot = (per) => {
		const tall = 78 + 60 * per;
		const [top] = gable('step', 100, -tall);
		return (
			rect(-1, -4, 102, 4, '#c98a55') +
			`<path d="${top}M0 ${n1(-tall)}V0H100V${n1(-tall)}" fill="${CREAM}" fill-opacity=".7"/>` +
			line(
				`M0 0V${n1(-tall)}${top.slice(top.indexOf('V'), -1)}V0`,
				INK,
				3.4,
				'stroke-dasharray="9 9"'
			)
		);
	};
	const cloud = (x, y, s, color = '#fff') =>
		`<g fill="${color}" transform="translate(${n1(x)} ${n1(y)}) scale(${s})"><circle cx="0" cy="0" r="17"/><circle cx="21" cy="-9" r="22"/><circle cx="46" cy="1" r="16"/><rect x="-17" y="0" width="79" height="17" rx="8.500"/></g>`;
	/** A small far house, one for every ride of the past weeks. */
	const tiny = (x, y, s, roll) => {
		const wall = [CREAM, '#f3dfb4', '#e7c98a', '#b9d3d6'][Math.floor(roll() * 4)];
		const roof = [RED, RED, '#a8483a', DEEP, INK][Math.floor(roll() * 5)];
		const [a, b] = [s * (0.9 + roll() * 0.5), s * (0.6 + roll() * 0.4)];
		return (
			rect(x, y - b, a, b + s * 0.3, wall) +
			fill(
				`M${n1(x - s * 0.12)} ${n1(y - b)}L${n1(x + a * 0.24)} ${n1(y - b - s * 0.55)}H${n1(x + a * 0.76)}L${n1(x + a + s * 0.12)} ${n1(y - b)}z`,
				roof
			) +
			rect(x + a * 0.36, y - b * 0.66, a * 0.2, b * 0.4, INK)
		);
	};
	/** A chapel with the goal's flag. */
	const chapel = () =>
		rect(-24, -28, 48, 28, CREAM) +
		fill('M-30 -26L0 -50L30 -26z', RED) +
		rect(-8, -66, 16, 40, CREAM) +
		fill('M-11 -64L0 -96L11 -64z', INK) +
		rect(-4, -16, 8, 16, INK) +
		`<circle cx="0" cy="-50" r="3" fill="${INK}"/>`;

	const KINDS = ['step', 'bell', 'step', 'step', 'bell', 'bell', 'point'];
	const paint = () => {
		const pic = $('.pic');
		const [w, h] = [pic.clientWidth, pic.clientHeight];
		const wide = innerWidth >= 900;
		const foot = wide ? 0 : h - $('.card').offsetTop;
		const names = wide ? 74 : 44;
		// The pavement: day names stand on it, the card (or the page) begins below.
		const ground = h - foot - names - (wide ? 44 : 20);
		const words = $('.words').offsetHeight;
		const weather = $('.weather');
		const free = ground - words - (weather ? weather.offsetHeight + (wide ? 10 : 24) : 40);
		const k = Math.min(w / 708, free / 330);
		const x0 = (w - 700 * k) / 2;
		const week = H.days.slice(0, 7);
		const most = Math.max(120, ...week.map((d) => d.did?.min ?? d.s?.min ?? 0));
		// The longest day of the week fills the sky; the others follow it.
		const per = Math.max(0.9, Math.min(3.1, (free / k - 78 - 74) / most));
		const art = [];
		const ridge = (y, list) => (x) =>
			y -
			list.reduce(
				(sum, [mid, width, high]) => sum + high * Math.exp(-(((x / w - mid) / width) ** 2)),
				0
			);
		const land = (top, color) => {
			let d = `M0 ${h}`;
			for (let x = 0; x <= w + 12; x += 12) d += `L${x} ${n1(top(x))}`;
			return fill(`${d}V${h}z`, color);
		};
		const far = ridge(ground - free * 0.36, [
			[0.2, 0.24, free * 0.3],
			[0.95, 0.3, free * 0.16]
		]);
		const near = ridge(ground - free * 0.17, [
			[0.55, 0.3, free * 0.13],
			[-0.05, 0.16, free * 0.08]
		]);
		if (!weather) art.push(cloud(w * 0.62, words + 50, wide ? 1.2 : 0.8));
		art.push(
			cloud(w * (wide ? 0.42 : 0.1), words + free * (wide ? 0.13 : 0.09), wide ? 0.8 : 0.42)
		);
		art.push(land(far, '#e3c274'));
		const roll = D.dice(11);
		const size = wide ? 20 : 12;
		// Fields on the far hill, then the village that grows with every ride.
		for (let i = 0; i < 7; i++) {
			const x = w * (0.03 + i * 0.145);
			art.push(
				line(
					`M${n1(x)} ${n1(far(x) + size * (2 + (i % 3)))}q${n1(w * 0.05)} ${n1(size * 0.6)} ${n1(w * 0.1)} ${n1(size * (i % 2 ? 0.2 : 1.2))}`,
					'#cfa855',
					wide ? 3 : 2
				)
			);
		}
		const past = H.known ? 26 : 0;
		const spots = Array.from({ length: past }, () => {
			const x = w * (0.02 + roll() * 0.93);
			return [x, far(x) + size * (1.2 + roll() * 6.5)];
		}).sort((a, b) => a[1] - b[1]);
		spots.forEach(([x, y]) => art.push(tiny(x, y, size, roll)));
		for (let i = 0; i < 16; i++) {
			const x = w * roll();
			const y = far(x) + size * (1.5 + roll() * 7);
			art.push(
				`<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(size * 0.32)}" ry="${n1(size * 0.5)}" fill="#6f7f3d"/>`
			);
		}
		const top = [w * 0.2, far(w * 0.2) + 3];
		art.push(
			`<g transform="translate(${n1(top[0])} ${n1(top[1])}) scale(${n1((wide ? 0.95 : 0.6) * 100) / 100})">${chapel()}</g>`
		);
		art.push(land(near, '#8f9f53'));
		// The street's houses.
		week.forEach((d, i) => {
			const day =
				d.did || d.s
					? house(d, d.s?.sport === 'run' ? 'point' : KINDS[i], per).art
					: H.phase() === 'new' && i === H.T
						? plot(per)
						: garden(i, i === H.T);
			art.push(
				`<g transform="translate(${n1(x0 + i * 100 * k)} ${n1(ground)}) scale(${n1(k * 1000) / 1000})">${day}</g>`
			);
		});
		// Pavement and cobbles.
		art.push(
			rect(0, ground, w, h - ground, '#3f3b45'),
			rect(0, ground, w, wide ? 7 : 4, '#d8c49a')
		);
		const stone = wide ? 26 : 15;
		for (let row = 0; row * stone * 0.5 < h - ground; row++)
			for (let x = -stone + (row % 2) * stone * 0.5; x < w; x += stone)
				art.push(
					rect(
						x + 1,
						ground + (wide ? 11 : 7) + row * stone * 0.5,
						stone - 2,
						stone * 0.5 - 2,
						(row * 7 + Math.round(x)) % 5 > 2 ? '#4a4651' : '#46424d',
						`rx="${stone * 0.16}"`
					)
				);
		// The rider leaves through today's door; on a day that is done the bike stands outside.
		const phase = H.phase();
		const s = H.session();
		const size2 = (wide ? 0.62 : 0.4) * (wide ? 1 : Math.min(1.1, free / 420));
		const door = x0 + (H.T * 100 + 62) * k;
		const who =
			s?.sport === 'run' && phase === 'train'
				? D.runner()
				: D.rider(phase === 'done' ? 'won' : 'steady');
		if (phase !== 'rest')
			art.push(
				`<g transform="translate(${n1(door)} ${n1(ground + (wide ? 7 : 4) - 34 * size2)}) scale(${n1(size2 * 100) / 100})">${who}</g>`
			);
		$('.pic > svg').setAttribute('viewBox', `0 0 ${w} ${h}`);
		$('.pic > svg').innerHTML = art.join('');
		const days = $('.days');
		const rise = Math.min(free * 0.6, 300);
		days.style.cssText = `left:${n1(x0)}px;width:${n1(700 * k)}px;top:${n1(ground - rise)}px;height:${n1(rise + names + (wide ? 16 : 8))}px`;
		const flag = $('.goal');
		if (flag) {
			flag.style.left = `${n1(Math.max(top[0], flag.offsetWidth / 2 + 10))}px`;
			flag.style.top = `${n1(top[1] - (wide ? 100 : 62))}px`;
		}
	};
	/** The sky says how you are: a clear sun when fresh, more cloud when tired. */
	const weather = () => {
		const low = H.form.form;
		const sun = { x: low > 4 ? 60 : low > -5 ? 118 : 126, r: low > 4 ? 30 : 24 };
		return `<button type="button" class="weather" data-form><svg viewBox="0 0 160 76" aria-hidden="true"><circle cx="${sun.x}" cy="${low < -14 ? 34 : 26}" r="${sun.r}" fill="${MUSTARD}"/><g fill="${low < -14 ? '#cfd3da' : '#fff'}"><circle cx="30" cy="46" r="22"/><circle cx="62" cy="34" r="27"/><circle cx="98" cy="40" r="23"/><circle cx="130" cy="50" r="18"/><rect x="8" y="36" width="144" height="34" rx="17"/></g></svg><span>${H.form.word}</span></button>`;
	};
	H.draw(() => {
		const t = S.today();
		const w = H.week();
		$('#main').innerHTML =
			`<section class="pic"><svg aria-hidden="true"></svg><div class="words"><h1>${t.title}</h1><p class="sub">${t.line}</p></div>${
				H.known
					? `${weather()}<button type="button" class="pill goal" data-go="Coach" aria-label="${H.goal.name}, ${H.goal.days} days">${H.icon.flag(18)}${H.goal.days} days</button>`
					: ''
			}<div class="days">${H.days
				.slice(0, 7)
				.map((d) => {
					const min = d.did?.min ?? d.s?.min;
					return `<button type="button" ${d.did && d.did === H.last ? 'data-last' : `data-day="${d.i}"`} class="${d.i === H.T ? 'now' : ''}" aria-label="${d.name}: ${d.did ? 'done, ' : ''}${d.s ? `${d.s.title}, ${hm(min)}` : 'rest'}"><b>${min ? S.short(min) : ''}</b><span>${d.short}</span></button>`;
				})
				.join('')}</div></section><section class="card">${
				H.known
					? `<button type="button" class="head" data-go="Calendar"><b>This week</b><span>${hm(w.done)} of ${hm(w.plan)}</span></button>`
					: ''
			}<div class="act">${t.act}</div>${S.rows(['week', 'form'])}</section>`;
		paint();
	});
	S.fit($('#main'), paint);
}
