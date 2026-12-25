// SPDX-License-Identifier: Apache-2.0
// Made from src/lib/contexts/analysis/ui/athlete/bottle.ts with its types stripped: the app's own bottle.
globalThis.Bottle = (() => {
	/* ---- the bottle drawing ---- */

	/** The bottle's outline in a 120 by 234 box, cap included. */
	const BOTTLE_BODY =
		'M22 62C22 50 30 47 34 42H86C90 47 98 50 98 62V108C98 114 91 117 91 123C91 129 98 132 98 138V214C98 226 92 232 82 232H38C28 232 22 226 22 214V138C22 132 29 129 29 123C29 117 22 114 22 108z';

	/** One painted part of the bottle, in paint order. */

	/** The cap, in paint order: collar, neck, and the drink-colored sip top. */
	const CAP = [
		{ role: 'cap', d: 'M30 42V33a7 7 0 0 1 7-7H83a7 7 0 0 1 7 7V42z' },
		{ role: 'cap-soft', d: 'M46 26V18a4 4 0 0 1 4-4H70a4 4 0 0 1 4 4V26z' },
		{ role: 'drink', d: 'M52 14V7a5 5 0 0 1 5-5H63a5 5 0 0 1 5 5V14z' }
	];

	/**
	 * The bottle at one fill level, in paint order. `wave` adds the surface tilt and the three
	 * measure ticks of the big bottle; the shelf bottles are still.
	 */
	function bottleParts(fill01, wave) {
		const top = 230 - fill01 * 178;
		const tilt = wave ? 5 : 0;
		const parts = [
			{ role: 'glass', d: BOTTLE_BODY, clipped: false, opacity: 0.78 },
			{
				role: 'drink',
				d: `M10 ${top + tilt}Q35 ${top - tilt * 2} 60 ${top}T110 ${top - tilt}V240H10z`,
				clipped: true
			},
			{
				role: 'foam',
				d: `M10 ${top + tilt}Q35 ${top - tilt * 2} 60 ${top}T110 ${top - tilt}v6Q85 ${top + 6 + tilt * 2} 60 ${top + 6}T10 ${top + tilt + 7}z`,
				clipped: true
			},
			{ role: 'shade', d: 'M80 40H110V240H80z', clipped: true, opacity: 0.1 },
			{ role: 'stripe', d: 'M31 56V104M31 144V206', clipped: true, opacity: 0.75, stroke: 6 }
		];
		if (wave)
			for (const p of [0.25, 0.5, 0.75])
				parts.push({
					role: 'tick',
					d: `M${p === 0.5 ? 74 : 80} ${230 - p * 178}H92`,
					clipped: false,
					opacity: 0.55,
					stroke: 2.5
				});
		for (const cap of CAP) parts.push({ ...cap, clipped: false });
		return parts;
	}

	/* ---- the scenes behind the hero ---- */

	/** A painted part of the scene, in paint order; the component maps roles to tokens. */

	const n1 = (v) => Math.round(v * 10) / 10;

	/** A road through the forest, seen from the saddle; `h` ends where the shelf begins. */
	function forestScene(w, h) {
		const sky = h * 0.44;
		const deep = h - sky;
		const X = (v) => n1(v * w);
		const Y = (v) => n1(sky + v * deep);
		/** A pine with its foot at x, y; the nearer, the bigger. */
		const pine = (x, y, tall, role) => {
			const [cx, foot, u] = [x * w, sky + y * deep, tall * h];
			const tier = (top, low, half) =>
				`M${n1(cx)} ${n1(foot - u * top)}L${n1(cx + u * half)} ${n1(foot - u * low)}H${n1(cx - u * half)}z`;
			return [
				{
					role: 'trunk',
					d: `M${n1(cx - u * 0.03)} ${n1(foot)}V${n1(foot - u * 0.2)}H${n1(cx + u * 0.03)}V${n1(foot)}z`
				},
				{ role, d: `${tier(1, 0.6, 0.15)}${tier(0.8, 0.36, 0.21)}${tier(0.58, 0.12, 0.27)}` }
			];
		};
		/** Both road edges as two curves each: x over the width, y from the horizon down. */
		const LEFT = [
			[
				[0.585, 0],
				[0.66, 0.1],
				[0.4, 0.16],
				[0.42, 0.3]
			],
			[
				[0.42, 0.3],
				[0.45, 0.5],
				[0.3, 0.7],
				[0.12, 1]
			]
		];
		const RIGHT = [
			[
				[0.6, 0],
				[0.71, 0.1],
				[0.51, 0.18],
				[0.56, 0.3]
			],
			[
				[0.56, 0.3],
				[0.66, 0.5],
				[0.86, 0.7],
				[0.95, 1]
			]
		];
		const on = (edge, s) => {
			const [q, u] = s < 1 ? [edge[0], s] : [edge[1], s - 1];
			return [0, 1].map(
				(n) =>
					(1 - u) ** 3 * q[0][n] +
					3 * (1 - u) ** 2 * u * q[1][n] +
					3 * (1 - u) * u * u * q[2][n] +
					u ** 3 * q[3][n]
			);
		};
		/** The point a part of the way across the road. */
		const across = (part, s) => {
			const [l, r] = [on(LEFT, s), on(RIGHT, s)];
			return `${X(l[0] + (r[0] - l[0]) * part)} ${Y(l[1] + (r[1] - l[1]) * part)}`;
		};
		/** A strip along the road; it gets wider towards you, like the road itself. */
		const strip = (one, two, from = 0, to = 2) => {
			const steps = Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60);
			return `M${steps.map((s) => across(one, s)).join('L')}L${steps
				.reverse()
				.map((s) => across(two, s))
				.join('L')}z`;
		};
		const dashes = [
			[0.3, 0.45],
			[0.6, 0.75],
			[0.88, 1.01],
			[1.12, 1.23],
			[1.33, 1.45],
			[1.55, 1.68],
			[1.78, 1.92]
		];
		const far = Array.from({ length: 17 }, (_, i) =>
			pine(i / 16, 0.03, 0.07 + ((i * 7) % 5) * 0.012, 'far')
		).flat();
		const near = [
			[0.04, 0.2, 0.2],
			[0.2, 0.11, 0.14],
			[0.34, 0.07, 0.11],
			[0.8, 0.09, 0.15],
			[0.97, 0.24, 0.3]
		].flatMap(([x, y, tall]) => pine(x, y, tall, 'near'));
		return [
			{
				role: 'hill',
				d: `M0 ${n1(sky)}V${n1(h * 0.36)}L${n1(w * 0.2)} ${n1(h * 0.29)}L${n1(w * 0.36)} ${n1(h * 0.36)}L${n1(w * 0.62)} ${n1(h * 0.24)}L${n1(w * 0.84)} ${n1(h * 0.35)}L${n1(w)} ${n1(h * 0.3)}V${n1(sky)}z`
			},
			...far,
			{ role: 'ground', d: `M0 ${n1(sky)}H${n1(w)}V${n1(h)}H0z` },
			{ role: 'road', d: strip(0, 1) },
			{
				role: 'marking',
				d: `${strip(0.04, 0.065)}${strip(0.935, 0.96)}${dashes
					.map(([from, to]) => strip(0.485, 0.515, from, to))
					.join('')}`
			},
			...near
		];
	}

	/** A running track, seen from the start line; `h` ends where the shelf begins. */
	function trackScene(w, h) {
		const sky = h * 0.44;
		const far = w * 0.6;
		const lanes = Array.from({ length: 9 }, (_, i) => {
			const [a, b] = [far + (i - 4) * w * 0.022, far + (i - 4.8) * w * 0.27];
			return `M${n1(a - 0.6)} ${n1(sky)}H${n1(a + 0.6)}L${n1(b + 4)} ${n1(h)}H${n1(b - 4)}z`;
		}).join('');
		return [
			{
				role: 'sky',
				d: `M0 ${n1(sky - h * 0.05)}Q${n1(w * 0.2)} ${n1(sky - h * 0.11)} ${n1(w * 0.45)} ${n1(sky - h * 0.05)}T${n1(w)} ${n1(sky - h * 0.07)}V${n1(h)}H0z`
			},
			{ role: 'ground', d: `M0 ${n1(sky)}H${n1(w)}V${n1(h)}H0z` },
			{
				role: 'track',
				d: `M${n1(far - w * 0.088)} ${n1(sky)}H${n1(far + w * 0.088)}L${n1(far + w * 0.864)} ${n1(h)}H${n1(far - w * 1.296)}z`
			},
			{ role: 'lane', d: lanes }
		];
	}

	return { BOTTLE_BODY, bottleParts, forestScene, trackScene };
})();
