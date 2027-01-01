// SPDX-License-Identifier: Apache-2.0
// The Athlete page for the water: you from the front in swimwear or in a rowing suit with an oar,
// and the sea or the lake behind the round window. Load after ../home/people.js and waters.js.
// Copied from docs/prototypes/home/../water/fronts.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { B } from './people.js';
import { L } from './lands.js';
import { ATHLETE } from './athlete.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
export const FRONTS = (() => {
	const { fill, line, n, at, id } = D;
	const { WHO, fold, inside, flow, dot, flat } = F;
	const { box, group, cloud, birds, circle, range } = P;

	/** The head from the front in a cap, with goggles on. */
	const head = (c, her) => {
		const jaw = her ? 0.92 : 1;
		/** A width of the face, narrower for a woman. */
		const X = (x) => n(x * jaw);
		const face = `M${X(-8)} -171C${X(-8.4)} -164 ${X(-7.8)} -159 ${X(-5.8)} -155.600C${X(-4)} -152.600 ${X(-2.2)} -151.600 0 -151.600C${X(2.2)} -151.600 ${X(4)} -152.600 ${X(5.8)} -155.600C${X(7.8)} -159 ${X(8.4)} -164 ${X(8)} -171C${X(6)} -178 ${X(-6)} -178 ${X(-8)} -171z`;
		const cap = `M${X(-9.3)} -165.400C${X(-10.4)} -176 ${X(-6.8)} -182.800 0 -182.800C${X(6.8)} -182.800 ${X(10.4)} -176 ${X(9.3)} -165.400C${X(8)} -168.400 ${X(5)} -170.200 0 -170.200C${X(-5)} -170.200 ${X(-8)} -168.400 ${X(-9.3)} -165.400z`;
		/** One glass of the goggles; `s` is -1 for the left one. */
		const glass = (s) =>
			`<ellipse cx="${X(3.9 * s)}" cy="-164.200" rx="${X(3.5)}" ry="2.700" fill="${c.ink}"/><ellipse cx="${X(3.9 * s)}" cy="-164.200" rx="${X(2.5)}" ry="1.800" fill="${c.red}"/>` +
			line(`M${X(3.9 * s - 1.1)} -165L${X(3.9 * s - 0.3)} -163.700`, c.white, 0.8, 'opacity=".85"');
		return (
			`<ellipse cx="${X(-8.5)}" cy="-162.600" rx="1.500" ry="2.600" fill="${c.skin}"/><ellipse cx="${X(8.5)}" cy="-162.600" rx="1.500" ry="2.600" fill="${c.skinShade}"/>` +
			fill(face, c.skin) +
			inside(
				face,
				line(`M${X(8.8)} -172C${X(8.4)} -163 ${X(7)} -156.600 ${X(3)} -151.400`, c.skinShade, 4) +
					fold([-0.6, -161], [0.6, -158.6], [-0.4, -157.6], 0.5, c.skinDeep, 'opacity=".5"') +
					line('M-2 -155.200Q0 -154.300 2 -155.200', c.skinDeep, 0.8, 'opacity=".75"')
			) +
			line(
				`M${X(-9)} -166.400L${X(-6)} -164.600M${X(9)} -166.400L${X(6)} -164.600M${X(-1)} -164.600H${X(1)}`,
				c.ink,
				1.2
			) +
			glass(-1) +
			glass(1) +
			fill(cap, c.yellow) +
			inside(
				cap,
				fill('M4 -184C8.600 -178 9 -172 7 -164H13V-184z', c.yellowDark) +
					line('M0 -184V-169', c.white, 2.6, flat) +
					line(
						`M${X(-6.6)} -177C${X(-5.4)} -180 ${X(-3.6)} -181 ${X(-2.6)} -181.300`,
						'#ffe2a3',
						1.3
					)
			)
		);
	};
	/** A bare foot from the front, toes towards us. */
	const foot = (c) => {
		const shape =
			'M6 -9.400C5.200 -6.600 3.700 -4.200 3.800 -2C4 -.200 6 .400 9.800 .400C14 .400 16 -.200 16 -2C16 -4.400 13.600 -6.600 12.700 -9.400C11 -8.200 7.600 -8.200 6 -9.400z';
		return (
			fill(shape, c.skin) +
			inside(shape, fill('M11.800 -10C13 -6 13.200 -3 12.400 1H18V-10z', c.skinShade)) +
			line('M6.800 -.200V-1.800M9 0V-1.800M11.200 0V-1.800M13.400 -.200V-1.600', c.skinDeep, 0.6)
		);
	};
	/** The swimmer from the front, standing with bare feet on y = 0. */
	const swimmer = (who = 'man') => {
		const c = WHO[who];
		const her = who === 'woman';
		const k = her ? [15.4, 12.6, 11.8, 14, 17] : [17.2, 14.8, 14, 14.8, 16.6];
		const half = [
			[6, -148.5],
			[her ? 11 : 12, -146],
			[her ? 16 : 18.4, -142.9],
			[her ? 17 : 19.6, -137.5],
			[k[0], -129],
			[k[0] - 0.4, -121.5],
			[k[1], -112.5],
			[k[2], -106],
			[k[3], -98],
			[k[4], -90],
			[her ? 15.6 : 15.2, -81]
		];
		const torso = `M0 -147L${at(half[0])}${flow(half)}H${her ? -15.6 : -15.2}${flow(B.flip(half).reverse())}z`;
		const light =
			line(
				her
					? 'M18 -146C17 -134 16 -122 12.600 -111C12 -104 16.500 -96 17.600 -82'
					: 'M20 -146C18.400 -134 17.600 -122 15 -110C14.400 -102 16.500 -94 17 -82',
				c.skinShade,
				7
			) +
			line(
				'M-9.600 -144.200Q-5 -142.400 -1.600 -142.800M9.600 -144.200Q5 -142.400 1.600 -142.800',
				c.skinDeep,
				0.8,
				'opacity=".6"'
			) +
			(her
				? ''
				: line(
						'M-14.600 -126.600C-11 -122.800 -4.600 -122.800 -1.400 -126M1.400 -126C4.600 -122.800 11 -122.800 14.600 -126.600',
						c.skinDeep,
						1.1,
						'opacity=".55"'
					) +
					line('M0 -139V-127', c.skinDeep, 0.8, 'opacity=".35"') +
					line('M0 -119V-106', c.skinDeep, 0.8, 'opacity=".4"') +
					fold([-7, -117], [-4, -115.5], [-1.5, -117], 0.6, c.skinDeep, 'opacity=".35"') +
					fold([7, -117], [4, -115.5], [1.5, -117], 0.6, c.skinDeep, 'opacity=".35"') +
					fold([-7, -109.5], [-4, -108], [-1.5, -109.5], 0.6, c.skinDeep, 'opacity=".35"') +
					fold([7, -109.5], [4, -108], [1.5, -109.5], 0.6, c.skinDeep, 'opacity=".35"') +
					fold([-10, -124.2], [-8.6, -123.4], [-7.4, -124.2], 0.8, c.skinDeep, 'opacity=".6"') +
					fold([10, -124.2], [8.6, -123.4], [7.4, -124.2], 0.8, c.skinDeep, 'opacity=".6"') +
					fold([-15, -138], [-12, -133], [-13, -127], 1.6, c.skinLight, 'opacity=".8"') +
					dot([0, -102.5], 0.9, c.skinDeep, 'opacity=".7"'));
		const jammer =
			'M0 -93.500H15.700C17.200 -86 17.400 -70 15.700 -55.500C12 -54 7 -54.200 3.700 -55.800L.600 -78z';
		/** One leg, with its half of the jammers for him. */
		const leg = (left) =>
			B.legFront(c, her, left) +
			foot(c) +
			(her
				? ''
				: fill(jammer, c.kitDark) +
					inside(
						jammer,
						line('M18 -95C20 -80 19.400 -68 18 -52', c.kitDeep, 6) +
							line('M13.800 -92C15.400 -80 15 -66 13.400 -54', c.white, 1.3) +
							fold([6, -88], [8, -76], [7, -62], 1.3, c.kit, 'opacity=".6"') +
							line('M0 -57.800Q9 -55 21 -58', c.kit, 3.4, flat)
					));
		const suit =
			'M0 -134.500C4.600 -134.500 7 -139 7.400 -147L10.900 -146C11 -139.500 11.600 -134.500 15.600 -130C15.600 -122 13.200 -113.500 12.400 -107C12.600 -102 15 -98 17.400 -92.500C13.500 -89 7.400 -83.500 3.800 -77.600Q0 -76.200 -3.800 -77.600C-7.400 -83.500 -13.500 -89 -17.400 -92.500C-15 -98 -12.600 -102 -12.400 -107C-13.200 -113.500 -15.600 -122 -15.600 -130C-11.600 -134.500 -11 -139.500 -10.900 -146L-7.400 -147C-7 -139 -4.600 -134.500 0 -134.500z';
		const clothes = her
			? fill(suit, c.kit) +
				inside(
					suit,
					line(
						'M18 -146C17 -134 16 -122 12.600 -111C12 -104 16.500 -96 17.600 -84',
						c.kitDark,
						7,
						'opacity=".55"'
					) +
						line('M-24 -113.400Q0 -110.800 24 -113.400', c.white, 4.6, flat) +
						line('M-24 -110Q0 -107.400 24 -110', c.yellow, 1.2, flat) +
						line(
							'M-14 -124.600C-11 -119.600 -4.600 -119.600 -1.600 -123.600M1.600 -123.600C4.600 -119.600 11 -119.600 14 -124.600',
							c.kitDark,
							1.2,
							'opacity=".55"'
						) +
						fold([-13, -129], [-10.5, -126], [-11.4, -121], 1.5, c.kitLight, 'opacity=".55"') +
						fold([-12, -101], [-7, -98], [-2, -99], 0.8, c.kitDark, 'opacity=".45"')
				) +
				line(
					'M0 -134.500C4.600 -134.500 7 -139 7.400 -147M0 -134.500C-4.600 -134.500 -7 -139 -7.400 -147',
					c.kitLight,
					1
				)
			: fill('M-6 -93.500H6L4 -77.600Q0 -75.800 -4 -77.600z', c.kitDark) +
				line('M-16.200 -93Q0 -90.600 16.200 -93', c.kit, 3, flat) +
				line('M-1.400 -91.400L-2.600 -86.600M1.400 -91.400L2.200 -87', c.white, 0.8);
		const neck =
			fill('M-5.400 -157L-5.800 -144H5.800L5.400 -157z', c.skin) +
			fill(
				'M-5.400 -155.600C-2.400 -150.600 2.800 -150 5.500 -154L5.700 -146C2 -148.400 -2 -149.400 -5.600 -151.600z',
				c.skinShade
			);
		return `<g>${fill(torso, c.skin)}${inside(torso, light)}${B.other(leg(true))}${leg(false)}${neck}${B.other(B.armFront(c, her, { bare: true, left: true }))}${B.armFront(c, her, { bare: true, watch: true })}${clothes}${head(c, her)}</g>`;
	};
	/** An oar that stands on its handle, `high` centimetres long. */
	const oar = (c, high) => {
		const top = -high;
		const blade = `M-2 ${top + 52}C-3 ${top + 40} -9 ${top + 38} -10 ${top + 28}L-11 ${top + 3}Q-11 ${top} -8 ${top}H10Q13 ${top} 13 ${top + 3}L12 ${top + 30}C11 ${top + 40} 3 ${top + 42} 2 ${top + 52}z`;
		return (
			line(`M0 0V${top + 50}`, c.carbon, 3.4) +
			line(`M-.800 -14V${top + 50}`, c.carbonLight, 0.9) +
			line('M0 -1V-13', c.red, 4.4) +
			line('M0 -66V-88', c.white, 5, flat) +
			line('M0 -84V-87.600', c.ink, 6.4, flat) +
			fill(blade, c.red) +
			inside(
				blade,
				fill(`M3 ${top - 2}H16V${top + 54}H1z`, c.redDark, 'opacity=".55"') +
					fill(box(-14, top + 12, 30, 9), c.white) +
					line(`M0 ${top + 54}V${top + 4}`, c.redDark, 1.6)
			)
		);
	};
	/** The rower from the front, one hand on a standing oar. */
	const rower = (who = 'man') => B.front(who, { run: true, tight: true });
	/** The oar behind the rower's hand, standing on the floor behind the scale. */
	const held = (who = 'man') => group(who === 'man' ? 28.5 : 26.5, 4, 1, oar(WHO[who], 214));
	const YOU = { swim: swimmer, row: rower };

	/** What lies behind the round window: the sea with a jetty, or a lake with a boat on it. */
	const outside =
		(sport) =>
		({ cx, cy, r, C }) => {
			const name = id('window');
			const s = r / 190;
			const g = cy + r * 0.1;
			const [x0, x1] = [cx - r - 6, cx + r + 6];
			/** A strip of water from one height down, with a wavy edge. */
			const strip = (y, amp, len, off, color) => {
				let d = `M${n(x0)} ${n(cy + r + 8)}`;
				for (let x = x0; x <= x1; x += 5) d += `L${n(x)} ${n(y + amp * Math.sin(x / len + off))}`;
				return fill(`${d}V${n(cy + r + 8)}z`, color);
			};
			const roll = D.dice(sport === 'swim' ? 5 : 8);
			const glints = line(
				range(46, () => {
					const t = roll();
					const x = cx - r + roll() * 2 * r;
					return `M${n(x)} ${n(g + (6 + t * r * 0.8))}h${n((8 + t * 22) * s)}`;
				}).join(''),
				C.road,
				1.4 * s,
				'opacity=".55"'
			);
			/** Planks that run from you to the water. */
			const jetty = (a, b, top) => {
				/** A point on the jetty: u from left to right, t from far to near. */
				const p = (u, t) => {
					const e = t * t;
					return [
						cx + (a + (b - a) * u) * r * (0.16 + e * 1.1) + r * 0.34,
						top + (cy + r * 1.05 - top) * e
					];
				};
				return (
					line(
						range(
							5,
							(i) =>
								`M${at(p(0, 0.3 + i * 0.16))}v${n((16 + i * 10) * s)}M${at(p(1, 0.3 + i * 0.16))}v${n((16 + i * 10) * s)}`
						).join(''),
						C.tree[0],
						5 * s
					) +
					fill(
						`M${at(p(0, 0))}L${at(p(0.0, 0.33))}L${at(p(0, 0.66))}L${at(p(0, 1))}L${at(p(1, 1))}L${at(p(1, 0.66))}L${at(p(1, 0.33))}L${at(p(1, 0))}z`,
						C.road
					) +
					line(
						range(13, (i) => `M${at(p(0, 0.08 + i * 0.075))}L${at(p(1, 0.08 + i * 0.075))}`).join(
							''
						),
						C.low,
						1.8 * s
					)
				);
			};
			const sky =
				`<g transform="translate(${n(cx - r)} ${n(cy - r)})">${L.sky(2 * r, 1.2 * r, ...C.sky)}</g>` +
				L.sun(cx + r * 0.5, cy - r * 0.46, 27 * s, C.sun, C.sun) +
				cloud(cx + r * 0.16, cy - r * 0.62, 0.9 * s, C.cloud) +
				cloud(cx - r * 0.84, cy - r * 0.2, 0.85 * s, C.cloud) +
				birds(
					[
						[cx + r * 0.3, cy - r * 0.3],
						[cx + r * 0.37, cy - r * 0.34],
						[cx + r * 0.38, cy - r * 0.27]
					],
					C.hill2,
					s
				);
			const sea =
				L.peak({
					x: cx - r * 0.72,
					y: cy - r * 0.12,
					base: g + 6,
					left: r * 0.5,
					right: r * 0.5,
					seed: 5,
					tones: C.back,
					snow: C.back.slice(0, 2),
					cap: 0
				}) +
				strip(g, 0, 20, 0, C.hill) +
				glints +
				group(cx + r * 0.74, g + 5 * s, 1.5 * s, WATERS.lighthouse(C.near)) +
				group(cx - r * 0.5, g + 20 * s, 2 * s, WATERS.sail(C.tree[0], C.road, C.low)) +
				strip(g + 52 * s, 4 * s, 26 * s, 1, C.hill2) +
				strip(g + 96 * s, 6 * s, 34 * s, 3, C.near) +
				jetty(-0.62, 0.62, g + 34 * s);
			const lake =
				L.peak({
					x: cx - r * 0.58,
					y: cy - r * 0.34,
					base: g + 6,
					left: r * 0.66,
					right: r * 0.6,
					seed: 5,
					tones: C.back,
					snow: C.snow,
					cap: 0.34
				}) +
				L.peak({
					x: cx + r * 0.72,
					y: cy - r * 0.28,
					base: g + 6,
					left: r * 0.66,
					right: r * 0.6,
					seed: 12,
					tones: C.back,
					snow: C.snow,
					cap: 0.34
				}) +
				P.pines(
					range(34, (i) => [cx - r + i * r * 0.06 + roll() * 5, g + 3, (15 + roll() * 14) * s]),
					C.hill2,
					C.near
				) +
				strip(g, 0, 20, 0, C.hill) +
				fill(
					range(34, (i) => circle(cx - r + i * r * 0.06, g + 4 * s, 5 * s)).join(''),
					C.hill2,
					'opacity=".5"'
				) +
				glints +
				group(cx - r * 0.66, g + 26 * s, 0.56 * s, W.rower('catch', 'gold', { long: 520 })) +
				strip(g + 70 * s, 3 * s, 30 * s, 1, C.hill2) +
				strip(g + 112 * s, 4 * s, 36 * s, 3, C.near) +
				jetty(-0.62, 0.62, g + 46 * s);
			return `<clipPath id="${name}"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/></clipPath><g clip-path="url(#${name})">${sky}${sport === 'swim' ? sea : lake}</g>`;
		};
	/** The Athlete room for a sport on the water; the rest is the same as ATHLETE.room. */
	const room = (sport, size) =>
		ATHLETE.room({
			...size,
			run: true,
			you: YOU[sport](size.who),
			behind: sport === 'row' ? held(size.who) : '',
			outside: outside(sport)
		});
	return { swimmer, rower, held, oar, outside, room };
})();
