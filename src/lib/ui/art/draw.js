// SPDX-License-Identifier: Apache-2.0
// Drawings shared by home prototypes 11 to 15: the rider and the runner from the Athlete page, seen
// from the side. They are built from joints, so one drawing takes every pose. Units are centimetres
// of a real bike: the hubs lie on y = 0, the ground on y = 34, the rear hub on x = 0.
// Copied from docs/prototypes/home/drawings.js by proposals/your-rider-in-the-whole-app/port.mjs.
export const D = (() => {
	/** Rounds to one decimal, so the drawings stay short. */
	const n = (v) => Math.round(v * 10) / 10;
	/** A point as text, for a path. */
	const at = (p) => `${n(p[0])} ${n(p[1])}`;
	/** Two points added together. */
	const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
	/** The way from b to a. */
	const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
	/** A point k times as far from the middle. */
	const mul = (a, k) => [a[0] * k, a[1] * k];
	/** How long a line from the middle to a point is. */
	const long = (a) => Math.hypot(a[0], a[1]);
	/** The same direction, exactly one long. */
	const unit = (a) => mul(a, 1 / (long(a) || 1));
	/** The direction at a right angle to this one. */
	const side = (a) => [a[1], -a[0]];
	/** A point between a and b: 0 is a, 1 is b. */
	const mix = (a, b, t) => add(a, mul(sub(b, a), t));
	/** Degrees in the measure the computer counts with. */
	const rad = (deg) => (deg * Math.PI) / 180;
	/** Turns a point around the middle, in degrees. */
	const turn = ([x, y], deg) => {
		const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
		return [x * c - y * s, x * s + y * c];
	};
	/** A smooth closed shape through points. */
	const blob = (points) => {
		const k = points.length;
		let d = `M${at(points[0])}`;
		for (let i = 0; i < k; i++) {
			const [a, b, c, e] = [-1, 0, 1, 2].map((j) => points[(i + j + k) % k]);
			d += `C${at(add(b, mul(sub(c, a), 1 / 6)))} ${at(sub(c, mul(sub(e, b), 1 / 6)))} ${at(c)}`;
		}
		return `${d}z`;
	};
	/** A limb from a to b: round ends, each side with its own swell (muscle). */
	const limb = (a, b, ra, rb, up = 0, down = 0, where = 0.35) => {
		const way = sub(b, a);
		const s = unit(side(way));
		/** A point of the limb: `t` of the way along it, `out` beside its middle. */
		const p = (t, out) => add(add(a, mul(way, t)), mul(s, out));
		/** How thick the limb is at `t` of the way. */
		const wide = (t) => ra + (rb - ra) * t;
		return `M${at(p(0, ra))}C${at(p(where * 0.6, wide(where) + up))} ${at(p(where + 0.3, wide(where + 0.3) + up * 0.7))} ${at(p(1, rb))}A${n(rb)} ${n(rb)} 0 0 1 ${at(p(1, -rb))}C${at(p(where + 0.3, -wide(where + 0.3) - down * 0.7))} ${at(p(where * 0.6, -wide(where) - down))} ${at(p(0, -ra))}A${n(ra)} ${n(ra)} 0 0 1 ${at(p(0, ra))}z`;
	};
	/** The joint between two bones, bending to one side. */
	const bend = (a, b, one, two, way = 1) => {
		const gap = Math.min(long(sub(b, a)), one + two - 0.01);
		const u = unit(sub(b, a));
		const x = (gap * gap + one * one - two * two) / (2 * gap);
		const y = Math.sqrt(Math.max(0, one * one - x * x));
		return add(add(a, mul(u, x)), mul(side(u), y * way));
	};
	/** A filled shape. */
	const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`;
	/** A stroke along a line, with round ends unless `more` asks for others. */
	const line = (d, color, w, more = '') =>
		`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"${more.includes('stroke-linecap') ? '' : ' stroke-linecap="round"'} stroke-linejoin="round" ${more}/>`;
	let made = 0;
	/** A name for a clip or a gradient that no other drawing on the page has. */
	const id = (name) => `${name}${++made}`;

	/** The Athlete page's own colors. */
	const KIT = {
		skin: '#fbdcc0',
		skinShade: '#f0c3a0',
		skinLine: '#cf9672',
		kit: '#1d8388',
		kitDark: '#0f565f',
		kitDeep: '#0b444c',
		ink: '#0d3338',
		vent: '#99cbc5',
		white: '#ffffff',
		red: '#f0533f',
		redDark: '#c93a2c',
		yellow: '#fbb13c',
		hair: '#3a2e2a',
		tire: '#16282c',
		rim: '#3b5257',
		frame: '#f0533f',
		frameDark: '#c93a2c'
	};

	const REAR = [0, 0];
	const FRONT = [99, 0];
	const CRANK = [41, 7];
	const R = 33.5;

	/** A shoe on the ankle, turned by `pitch` degrees. */
	const shoe = (ankle, pitch, c, dark) => {
		/** A point of the shoe, turned along with it. */
		const f = (x, y) => add(ankle, turn([x, y], pitch));
		const upper = [
			[-5, 1],
			[-1, -1.5],
			[3.6, 0],
			[8, 5],
			[14, 7.4],
			[18.6, 10.4],
			[17.5, 12.6],
			[6, 12.4],
			[-4.6, 12.2],
			[-6.4, 7]
		].map(([x, y]) => f(x, y));
		return (
			fill(blob(upper), dark ? c.redDark : c.red) +
			line(`M${at(f(-4.4, 12.4))}L${at(f(17, 12.8))}`, dark ? '#d9d9d9' : c.white, 1.8) +
			(dark
				? ''
				: line(
						`M${at(f(4.4, 7.4))}L${at(f(8.4, 5.2))}M${at(f(8, 9))}L${at(f(12, 7))}`,
						c.white,
						1.3
					))
		);
	};
	/** A leg from hip to foot, in shorts, sock and shoe. The far one is darker. */
	const leg = (
		hip,
		ankle,
		pitch,
		c,
		dark,
		{ shorts = 0.62, way = 1, thigh = 44.5, shank = 43.5 } = {}
	) => {
		const knee = bend(hip, ankle, thigh, shank, way);
		const skin = dark ? c.skinShade : c.skin;
		const hem = mix(hip, knee, shorts);
		const calf = limb(knee, ankle, 5.9, 3.5, 0.5, 3.4, 0.3);
		const sockTop = mix(knee, ankle, 0.72);
		const near = dark
			? ''
			: line(
					`M${at(add(mix(knee, ankle, 0.1), mul(unit(side(sub(ankle, knee))), -5)))}Q${at(add(mix(knee, ankle, 0.36), mul(unit(side(sub(ankle, knee))), -7)))} ${at(add(mix(knee, ankle, 0.66), mul(unit(side(sub(ankle, knee))), -4)))}`,
					c.skinShade,
					2.4
				);
		return (
			fill(calf, skin) +
			fill(limb(hip, knee, 10, 6.3, 1.4, 0.8), skin) +
			near +
			fill(limb(sockTop, ankle, 4.6, 3.8, 0, 0.5), dark ? '#dde6e5' : c.white) +
			line(
				`M${at(add(sockTop, mul(unit(side(sub(ankle, knee))), 4.4)))}L${at(add(sockTop, mul(unit(side(sub(ankle, knee))), -4.6)))}`,
				dark ? c.kitDark : c.kit,
				1.8,
				'stroke-linecap="butt"'
			) +
			shoe(ankle, pitch, c, dark) +
			fill(limb(hip, hem, 10.8, 8.4, 1.4, 1), dark ? c.kitDeep : c.kitDark) +
			line(
				`M${at(add(hem, mul(unit(side(sub(knee, hip))), 8)))}L${at(add(hem, mul(unit(side(sub(knee, hip))), -8)))}`,
				dark ? c.kitDark : c.kit,
				2.6,
				'stroke-linecap="butt"'
			)
		);
	};
	/** An arm from shoulder to hand, sleeve and cuff on it. */
	const arm = (shoulder, hand, c, dark, { way = -1, upper = 31, fore = 29, glove = true } = {}) => {
		const elbow = bend(shoulder, hand, upper, fore, way);
		const hem = mix(shoulder, elbow, 0.68);
		const across = unit(side(sub(elbow, shoulder)));
		const skin = dark ? c.skinShade : c.skin;
		return (
			fill(limb(elbow, hand, 4.3, 2.9, 0.8, 0.5), skin) +
			fill(limb(shoulder, elbow, 5.6, 4.4, 0.4, 0.4), skin) +
			fill(limb(shoulder, hem, 7, 5.9, 0.5, 0.3), dark ? c.kitDark : c.kit) +
			line(
				`M${at(add(hem, mul(across, 5.7)))}L${at(add(hem, mul(across, -5.7)))}`,
				dark ? '#cfdedc' : c.white,
				2.8,
				'stroke-linecap="butt"'
			) +
			(glove
				? fill(
						limb(mix(elbow, hand, 0.8), add(hand, mul(unit(sub(hand, elbow)), 1.6)), 3.4, 3.9),
						dark ? c.kitDeep : c.kitDark
					)
				: `<circle cx="${n(hand[0])}" cy="${n(hand[1])}" r="3.6" fill="${skin}"/>`)
		);
	};
	/** The head without a face, as on the Athlete page. */
	const head = (mid, tilt, c, { helmet = true } = {}) => {
		/** A point of the head, tilted along with it. */
		const p = (x, y) => at(add(mid, turn([x * 1.08, y * 1.08], tilt)));
		return (
			fill(
				`M${p(10.6, -5)}C${p(12, 1)} ${p(11.8, 6)} ${p(9, 10)}C${p(6.6, 13)} ${p(1.6, 13)} ${p(-1, 9.6)}L${p(-6, 5)}L${p(-8, -4)}z`,
				c.skin
			) +
			fill(
				`M${p(-1, 9.6)}L${p(-6, 5)}L${p(-8, -4)}L${p(-3, -4)}C${p(-2, 2)} ${p(-2, 6)} ${p(1.6, 11.6)}z`,
				c.skinShade
			) +
			`<ellipse cx="0" cy="0" rx="1.9" ry="3" transform="translate(${p(-1.4, 2)}) rotate(${tilt})" fill="${c.skin}"/>` +
			line(`M${p(-1.9, 0.6)}Q${p(-0.2, 2)} ${p(-1.4, 3.8)}`, c.skinLine, 0.7) +
			(helmet
				? line(`M${p(1.4, -4)}L${p(4, 11.4)}M${p(-4, -2)}L${p(4, 11.4)}`, c.ink, 0.9) +
					fill(
						`M${p(-13.6, 1.4)}C${p(-15.4, -8)} ${p(-8.6, -15.6)} ${p(1.6, -15.4)}C${p(11, -15.2)} ${p(15.8, -8.4)} ${p(15, -3)}C${p(8, -4.6)} ${p(-4, -4)} ${p(-13.6, 1.4)}z`,
						c.kitDark
					) +
					line(`M${p(-12.8, 0)}C${p(-4, -5.4)} ${p(7, -5.8)} ${p(14.2, -4)}`, c.kit, 2.2) +
					line(
						`M${p(-9.4, -5.6)}Q${p(-6, -9.6)} ${p(-1, -11.4)}M${p(-2.6, -7.4)}Q${p(1.6, -10.4)} ${p(6, -11.2)}M${p(5.4, -7.6)}Q${p(8, -8.8)} ${p(10.6, -8.8)}`,
						c.vent,
						2.1
					)
				: fill(
						`M${p(-9.4, 3)}C${p(-13.6, -7)} ${p(-7, -15.4)} ${p(2, -14.8)}C${p(9.4, -14.4)} ${p(13, -9)} ${p(11.2, -3.4)}C${p(8, -5.6)} ${p(3, -6)} ${p(0.6, -4.6)}L${p(0, 0)}L${p(-3.6, 0.6)}L${p(-5.6, 6)}C${p(-7.4, 5.8)} ${p(-8.8, 5)} ${p(-9.4, 3)}z`,
						c.hair
					))
		);
	};
	/** The jersey, from hip to neck. `round` curves the back. */
	const torso = (hip, neck, c, round = 1) => {
		const way = sub(neck, hip);
		const u = unit(way);
		const s = side(u);
		const l = long(way);
		/** A point of the body: `t` of the way from hip to neck, `v` beside the spine. */
		const p = (t, v) => add(add(hip, mul(way, t)), mul(s, v));
		const back = [
			p(-0.13, 5.5),
			p(0.06, 11),
			p(0.34, 12.6 + 2 * round),
			p(0.66, 11.4 + 3 * round),
			p(0.92, 8 + 1.2 * round),
			p(1.08, 4.4)
		];
		const front = [
			p(1.08, -4.4),
			p(0.9, -7.6),
			p(0.62, -10),
			p(0.34, -9.4),
			p(0.1, -8.6),
			p(-0.08, -6)
		];
		const shape = blob([...back, ...front]);
		const name = id('torso');
		return `<clipPath id="${name}"><path d="${shape}"/></clipPath>${fill(shape, c.kit)}<g clip-path="url(#${name})">${line(
			`M${at(p(0.86, -10))}Q${at(p(0.5, -7))} ${at(p(0.08, -9))}`,
			c.kitDark,
			7,
			'opacity=".42"'
		)}${line(`M${at(p(0.2, -14))}L${at(p(0.17, 20))}`, c.white, l * 0.09, 'stroke-linecap="butt"')}${line(`M${at(p(0.02, -14))}L${at(p(-0.02, 20))}`, c.kitDark, l * 0.26, 'stroke-linecap="butt"')}${line(`M${at(p(1.05, -9))}L${at(p(1.05, 9))}`, c.kitDark, 4.4, 'stroke-linecap="butt"')}</g>`;
	};

	/** The spokes of one wheel. */
	const spokes = (mid, count) =>
		Array.from({ length: count }, (_, i) => {
			const a = (i / count) * Math.PI * 2;
			return `M${at(mid)}L${at(add(mid, [Math.cos(a) * 30, Math.sin(a) * 30]))}`;
		}).join('');
	/** One wheel with its tire, rim and spokes. */
	const wheel = (mid, c) =>
		`<circle cx="${mid[0]}" cy="${mid[1]}" r="${R - 1.4}" fill="none" stroke="${c.tire}" stroke-width="2.9"/><circle cx="${mid[0]}" cy="${mid[1]}" r="${R - 4}" fill="none" stroke="${c.rim}" stroke-width="2.2"/>${line(spokes(mid, 20), c.rim, 0.45, 'opacity=".75"')}<circle cx="${mid[0]}" cy="${mid[1]}" r="2.3" fill="${c.tire}"/>`;
	/** The bike behind the near leg. */
	const bike = (c, crank) => {
		const pedal = add(CRANK, turn([17.2, 0], crank));
		return {
			back: wheel(REAR, c) + wheel(FRONT, c),
			frame:
				line('M41 7L0 0M27 -42L0 0', c.frameDark, 2.3) +
				line('M83 -35C87 -22 92 -9 99 0', c.frame, 3.4) +
				line('M41 7L26.4 -44', c.frame, 3.8) +
				line('M26.8 -41L79.6 -45', c.frame, 3.4) +
				line('M41 7L82 -37', c.frame, 5) +
				line('M79 -48L83.2 -34.5', c.frame, 4.8) +
				line('M26.2 -44.6L21 -62', c.tire, 2.8) +
				// The bottle in its cage.
				line('M56.500 -7.600L66 -17.800', c.white, 7) +
				line('M67.200 -19L69 -21', c.ink, 4.4) +
				line('M59 -10.400L60.800 -12.200', c.yellow, 7, 'stroke-linecap="butt"') +
				// Saddle.
				fill(
					'M7 -66C12 -67.500 18 -65.500 24 -65.200C30 -65 34 -65.400 36.500 -64C36 -61.800 30 -61.600 24 -61.200C16 -60.800 11 -60.400 8 -62C6.200 -63 5.800 -65.400 7 -66z',
					c.tire
				) +
				// Stem, bars and levers.
				line('M79 -49.500L88.500 -52', c.tire, 3.6) +
				line(
					'M88 -52L95 -52.400C101 -52 101.500 -45 98 -40.500C95.500 -37.600 91 -37.400 86 -37.600',
					c.tire,
					2.9
				) +
				line('M95.500 -53L101.800 -57.400', c.tire, 4) +
				line('M102 -55.500C103.800 -50 103.600 -45 102.400 -41', c.rim, 1.5),
			drive:
				line(`M0 3.600L41 14.600M0 -3.600L41 -0.600`, c.rim, 1) +
				`<circle cx="0" cy="0" r="4" fill="none" stroke="${c.rim}" stroke-width="1.8"/><circle cx="41" cy="7" r="7.6" fill="none" stroke="${c.tire}" stroke-width="2.6"/>` +
				line(`M41 7L${at(pedal)}`, c.tire, 2.8),
			far: line(`M41 7L${at(add(CRANK, turn([-17.2, 0], crank)))}`, c.rim, 2.6),
			pedal
		};
	};
	const POSES = {
		/** In the saddle, hands on top. */
		easy: {
			hip: [21, -73],
			lean: 45,
			hand: [89.5, -54.5],
			crank: 62,
			look: 2,
			round: 0.7,
			pitch: 6
		},
		/** In the saddle, hands on the hoods. */
		steady: {
			hip: [21, -73],
			lean: 37,
			hand: [97.5, -55.6],
			crank: 38,
			look: 6,
			round: 1,
			pitch: 8
		},
		/** Out of the saddle. */
		climb: {
			hip: [34, -86],
			lean: 36,
			hand: [97.5, -56],
			crank: 28,
			look: 0,
			round: 1.2,
			pitch: 14
		},
		/** Both arms up. */
		won: { hip: [21, -73], lean: 74, crank: 88, look: -12, round: 0.2, pitch: 0, up: true }
	};
	/** The rider on the bike. */
	const rider = (pose = 'steady', c = KIT) => {
		const p = POSES[pose];
		const b = bike(c, p.crank);
		/** Where the ankle is when the pedal stands at this angle. */
		const foot = (angle, pitch) => {
			const pedal = add(CRANK, turn([17.2, 0], angle));
			return sub(add(pedal, [0, -2]), turn([12, 12.4], pitch));
		};
		const near = foot(p.crank, p.pitch);
		const far = foot(p.crank + 180, p.pitch + 14);
		const neck = add(p.hip, turn([50, 0], -p.lean));
		const shoulder = add(neck, turn([-4.5, 2.5], -p.lean));
		const skull = add(neck, p.up ? [7, -20] : [14.5, -14.5]);
		const hands = p.up
			? [add(shoulder, [35, -47]), add(shoulder, [-31, -49])]
			: [p.hand, add(p.hand, [3.5, -0.5])];
		const arms = p.up
			? [
					arm(add(shoulder, [-2, -1]), hands[1], c, true, { way: 1 }),
					arm(add(shoulder, [1, 1]), hands[0], c, false, { way: -1 })
				]
			: [arm(add(shoulder, [2.5, 0]), hands[1], c, true), arm(shoulder, hands[0], c, false)];
		return `<g>${b.back}${b.far}${leg(p.hip, far, p.pitch + 14, c, true)}${arms[0]}${b.frame}${b.drive}${fill(limb(neck, add(skull, [-2, 5]), 5.4, 5), c.skinShade)}${head(skull, p.look, c)}${torso(p.hip, neck, c, p.round)}${leg(p.hip, near, p.pitch, c, false)}${arms[1]}</g>`;
	};
	/** The runner, the same person. The ground lies on y = 34 as well. */
	const runner = (c = KIT) => {
		const hip = [40, -56];
		const neck = add(hip, turn([49, 0], -80));
		const shoulder = add(neck, [-1, 5]);
		const skull = add(neck, [5, -17]);
		return `<g>${leg(hip, [4, -14], 62, c, true, { shorts: 0.42 })}${arm(shoulder, [66, -88], c, true, { way: -1, glove: false })}${fill(limb(neck, add(skull, [-2, 5]), 5, 4.8), c.skinShade)}${head(skull, 2, c, { helmet: false })}${torso(hip, neck, c, 0)}${leg(hip, [68, 12], -16, c, false, { shorts: 0.42 })}${arm(shoulder, [41, -68], c, false, { way: -1, glove: false })}</g>`;
	};
	/** Rest: a head and two feet in a hammock between two trees with crowns of color k. */
	const hammock = (k, c = KIT, { trunk = '#3f2f86', cloth = ['#fbb13c', '#f0533f'] } = {}) => {
		// Two trees, the hammock between them, and only a head and two feet to see.
		const tree = (x, s) =>
			line(`M${x} 34V${-120 * s}`, trunk, 8) +
			`<circle cx="${x}" cy="${-138 * s}" r="${38 * s}" fill="${k}"/><circle cx="${x + 26 * s}" cy="${-112 * s}" r="${24 * s}" fill="${k}"/><circle cx="${x - 25 * s}" cy="${-116 * s}" r="${26 * s}" fill="${k}"/>`;
		return `${tree(-28, 1)}${tree(142, 0.9)}${line('M-28 -62Q-6 -52 8 -40M142 -60Q122 -50 106 -40', '#fff', 2)}<g transform="translate(17 -46) rotate(-34)">${head([0, 0], -34, c, { helmet: false })}</g>${line('M98 -40L108 -52M92 -36L103 -47', c.skin, 6.5)}${line('M104 -47L109 -53M99 -42L104 -48', '#fff', 7)}${fill('M4 -42C18 -34 36 -30 57 -30C78 -30 96 -34 110 -42C104 -14 82 0 57 0C32 0 10 -14 4 -42z', cloth[0])}${fill('M4 -42C18 -34 36 -30 57 -30C78 -30 96 -34 110 -42C109 -38 107.500 -34 105 -30C92 -24 74 -21 57 -21C40 -21 22 -24 9 -30C6.500 -34 5 -38 4 -42z', cloth[1])}`;
	};
	/** The same scattered numbers every time, from 0 to 1. */
	const dice = (seed) => () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	return {
		dice,
		n,
		at,
		add,
		sub,
		mul,
		unit,
		side,
		mix,
		turn,
		blob,
		limb,
		bend,
		fill,
		line,
		id,
		KIT,
		rider,
		runner,
		hammock,
		head,
		torso,
		leg,
		arm
	};
})();
