// SPDX-License-Identifier: Apache-2.0
// Shared by the three Athlete options: what the body can do today and nothing about the past.
// Rows and sheets come from core.js, the app's frame from tm.js.
globalThis.P = (() => {
	const { $, T, at, n1, clamp, has } = A;
	const ride = () => A.sport() === 'ride';
	/** Measured by the app: the median of the nights, and the second highest peak of all rides. */
	const nights = Array.from({ length: 60 }, (_, i) => A.morning(T - i)?.rest).filter(Boolean);
	const heart = has
		? { rest: nights.sort((a, b) => a - b)[nights.length >> 1], max: 187 }
		: { rest: null, max: null };
	const status = () => A.status(at(T));
	/** Fuller is fresher, as with the bottle; null without a load. */
	const fresh = () => (has ? clamp(0.5 + A.share(at(T)) / 95, 0.05, 0.96) : null);
	const main = () => ({
		value: A.value('main'),
		unit: ride() ? 'W' : '/km',
		name: A.FIELDS.main().name
	});
	const hint = () => {
		const tip = A.suggestion();
		return tip ? `<mark>${tip.value}?</mark>` : '';
	};
	const perKg = () => (has && ride() ? (A.held().main / A.held().kg).toFixed(2) : null);

	/** Every zone with its power or pace and its heart rate. */
	const zones = () => {
		const [a, b] = [A.zones('main'), A.zones('hr')];
		const names = ['Very easy', 'Easy', 'Medium', 'Hard', 'Very hard', 'All out', 'Sprint'];
		return names.map((name, i) => ({
			name,
			color: `var(--z${i + 1})`,
			main: a?.[i].text ?? '--',
			bpm: b?.[i].text ?? '--',
			low: a?.[i].low ?? null,
			high: a?.[i].high ?? null
		}));
	};
	const short = (text) =>
		text
			.replace('up to ', '< ')
			.replace(/^(\S+) and up$/, '> $1')
			.replace(/^(\S+) or slower$/, '> $1')
			.replace(/^(\S+) or faster$/, '< $1');
	const zoneTable = () =>
		`<table class="both"><thead><tr><th><span class="sr">Zone</span></th><th>${ride() ? 'Watts' : 'Min/km'}</th><th>Heart</th></tr></thead><tbody>${zones()
			.map(
				(z) =>
					`<tr><th scope="row"><i style="background:${z.color}"></i>${z.name}</th><td>${short(z.main)}</td><td>${short(z.bpm)}</td></tr>`
			)
			.join('')}</tbody></table>`;
	/** What the app measures itself has no sheet, so no chevron. */
	const measured = () =>
		[
			['Resting heart rate', heart.rest],
			['Highest heart rate', heart.max]
		]
			.map(
				([name, value]) =>
					`<li><div class="row">${A.icon.heart()}<span>${name}</span><b>${value ?? '--'}${value ? ' <small>bpm</small>' : ''}</b></div></li>`
			)
			.join('');
	const rows = (which) =>
		`<ul class="rows">${A.rows(which)
			.replace(/^<ul[^>]*>/, '')
			.replace(/<\/ul>$/, '')}${measured()}</ul>`;

	/* ---- you, from the side, wheels on y = 0 ---- */
	const limb = (d, color, width) =>
		`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
	const cyclist = ({ kit, skin, bike, dark }) =>
		`<g>${[-58, 58]
			.map(
				(x) => `<circle cx="${x}" cy="-35" r="33" fill="none" stroke="${bike}" stroke-width="5"/>`
			)
			.join(
				''
			)}${limb('M-16 -100L2 -56L-8 -26', dark, 13)}${limb('M-58 -35L-6 -34L-22 -92L36 -90L58 -35M-6 -34L38 -84M-58 -35L-20 -84M36 -90L33 -100L48 -100', bike, 5)}${limb('M-30 -95H-12', bike, 6)}${limb('M-18 -103L18 -70', dark, 17)}${limb('M18 -70L6 -24L18 -21', skin, 11)}${limb('M-16 -106L18 -146', kit, 25)}${limb('M20 -146L34 -118L48 -103', skin, 9)}${limb('M20 -146L32 -122', kit, 12)}<circle cx="36" cy="-166" r="12" fill="${skin}"/><path d="M19 -167C20 -184 48 -188 52 -168z" fill="${dark}"/></g>`;
	const runner = ({ kit, skin, dark }) =>
		`<g>${limb('M-4 -92L-20 -56L-54 -52', skin, 13)}${limb('M-54 -52L-58 -40', dark, 9)}${limb('M4 -140L26 -118L42 -134', skin, 9)}${limb('M-4 -94L-14 -70', dark, 18)}${limb('M0 -92L26 -58L14 -8', skin, 14)}${limb('M14 -5L28 -4', dark, 9)}${limb('M0 -94L18 -68', dark, 19)}${limb('M-2 -100L4 -142', kit, 26)}${limb('M2 -140L-20 -116L-4 -98', skin, 9)}<circle cx="14" cy="-168" r="13" fill="${skin}"/><path d="M1 -169C2 -186 28 -186 29 -170z" fill="${dark}"/></g>`;
	const athlete = (colors) => (ride() ? cyclist(colors) : runner(colors));

	/** Speed in m/s at threshold on a slope, and where the watts go. An estimate. */
	const slope = (grade) => {
		const e = A.held();
		if (!e) return null;
		if (!ride()) {
			// Minetti 2002: what a metre costs a runner on a slope, against the flat.
			const cost = (i) =>
				155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
			return { v: (1000 / e.main) * (cost(0) / cost(grade)) };
		}
		const mass = e.kg + 9;
		const angle = Math.atan(grade);
		const push = (v) => ({
			up: mass * 9.81 * Math.sin(angle) * v,
			tyres: mass * 9.81 * Math.cos(angle) * 0.005 * v,
			air: 0.6 * 0.32 * v ** 3
		});
		const reach = e.main * 0.975;
		let [a, b] = [0.1, 25];
		for (let i = 0; i < 50; i++) {
			const v = (a + b) / 2;
			const p = push(v);
			if (p.up + p.tyres + p.air > reach) b = v;
			else a = v;
		}
		return { v: a, ...push(a), chain: e.main - reach };
	};

	/** Draws on every change; `draw(true)` means the place or size is new. */
	const start = (draw) => {
		const art = $('.art');
		art.insertAdjacentHTML('beforeend', A.sportSwitch());
		A.change(() => draw(true));
		draw(true);
		const watch = new ResizeObserver(() => draw(true));
		watch.observe(art);
		document.fonts?.ready.then(() => draw(true));
	};
	return {
		ride,
		heart,
		status,
		fresh,
		main,
		hint,
		perKg,
		zones,
		short,
		zoneTable,
		rows,
		athlete,
		slope,
		start,
		limb,
		n1
	};
})();
