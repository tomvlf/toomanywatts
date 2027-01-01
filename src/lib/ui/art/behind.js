// SPDX-License-Identifier: Apache-2.0
// You on the moving Coach road: the swimmer and the rower as the one behind them sees them, in
// centimetres, with the water on y = 0 under the body. Far away is higher in the picture. A rower
// sits with the back to the goal, so you look a rower in the face. Load after people.js and
// swimmers.js.
// Copied from docs/prototypes/home/../water/behind.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { B } from './people.js';
import { WATERS } from './waters.js';
export const AFT = (() => {
	const { fill, line, limb, mix, n, at, blob } = D;
	const { WHO, inside, dot, flat, leaf, fold } = F;
	const { range, circle } = P;
	/** The same drawing for the other side of the body. */
	const other = B.other;

	/* ---- the swimmer, swimming away from you ---- */
	/** White water on the surface; `s` is its size. */
	const foam = (x, y, s, seed) => {
		const roll = D.dice(seed);
		return (
			fill(
				range(9, (i) =>
					circle(x + (i - 4) * s * 0.3, y + (roll() - 0.5) * s * 0.3, s * (0.14 + roll() * 0.16))
				).join(''),
				'#fff'
			) +
			fill(
				range(7, (i) => {
					const a = -2.75 + i * 0.4 + roll() * 0.14;
					const l = s * (0.55 + roll() * 0.55);
					return (
						leaf(
							[x + (i - 3) * s * 0.2, y],
							[x + (i - 3) * s * 0.2 + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.6],
							[x + (i - 3) * s * 0.2 + Math.cos(a) * l, y + Math.sin(a) * l],
							s * 0.08
						) + circle(x + Math.cos(a) * l * 1.4, y + Math.sin(a) * l * 1.3, s * 0.05)
					);
				}).join(''),
				'#fff',
				'opacity=".92"'
			)
		);
	};
	/** Her suit from behind: wide over the hips, two straps that meet between the shoulder blades. */
	const HERS =
		'M-20 -32C-14 -44 -8 -50 -3.400 -58L-10 -74H-5L0 -62L5 -74H10L3.400 -58C8 -50 14 -44 20 -32V-16H-20z';
	/** The right arm swings over the water with a high elbow; the left one reaches ahead. */
	const swimmer = (who = 'man') => {
		const c = WHO[who];
		const her = !!c.tail;
		const k = her ? 0.9 : 1;
		/** One leg under water, from the hip to the pointed toes. */
		const leg = (s, low, skin) => {
			const [hip, knee, ankle] = [
				[7.4 * s, -31],
				[8.4 * s, -11 + low],
				[7.6 * s, 7 + low]
			];
			return (
				fill(
					limb(hip, knee, 8 * k, 5.6) +
						limb(knee, ankle, 5.6, 3.3) +
						leaf(
							[ankle[0], ankle[1] - 2],
							[ankle[0] - s, ankle[1] + 6],
							[ankle[0] - s * 2, ankle[1] + 15],
							3.8
						),
					skin
				) +
				(her
					? ''
					: fill(
							limb([7.4 * s, -33], mix(hip, knee, 0.72), 8.6, 6.8),
							s > 0 ? c.kitDeep : c.kitDark
						))
			);
		};
		const back = `M0 -72C${at([7, -71])} ${at([13 * k, -69.5])} ${at([18.6 * k, -66])}C${at([21.6 * k, -62])} ${at([19.4 * k, -54])} ${at([16.4 * k, -47])}C${at([13.6 * k, -41])} ${at([13.4, -37])} ${at([15.4, -29])}C${at([15, -23])} ${at([8, -21])} ${at([0, -21.6])}C${at([-8, -21])} ${at([-15, -23])} ${at([-15.4, -29])}C${at([-13.4, -37])} ${at([-13.6 * k, -41])} ${at([-16.4 * k, -47])}C${at([-19.4 * k, -54])} ${at([-21.6 * k, -62])} ${at([-18.6 * k, -66])}C${at([-13 * k, -69.5])} ${at([-7, -71])} 0 -72z`;
		/* What she and he wear, on the back. */
		const suit = her
			? fill(HERS, c.kit) +
				inside(
					HERS,
					line('M-20 -36Q0 -33.400 20 -36', c.white, 3.4, flat) +
						line('M-20 -33Q0 -30.400 20 -33', c.yellow, 1, flat) +
						line('M19 -52C13 -42 14 -32 16 -16', c.kitDark, 6, 'opacity=".6"')
				)
			: fill('M-22 -34.500Q0 -31 22 -34.500V-16H-22z', c.kitDark) +
				line('M-22 -34.500Q0 -31 22 -34.500', c.kit, 2.6, flat) +
				fill('M5 -34C9 -30 11 -24 11 -16H22V-36z', c.kitDeep, 'opacity=".6"');
		const shade =
			line(`M${n(20 * k)} -67C${n(20 * k)} -54 15 -44 15.600 -24`, c.skinShade, 7) +
			line('M0 -66V-38', c.skinDeep, 1, 'opacity=".45"') +
			line(
				`M${n(-5 * k)} -64C${n(-8 * k)} -59 ${n(-9 * k)} -55 ${n(-13 * k)} -53M${n(5 * k)} -64C${n(8 * k)} -59 ${n(9 * k)} -55 ${n(13 * k)} -53`,
				c.skinDeep,
				1,
				'opacity=".38"'
			) +
			fold([-16 * k, -64], [-15 * k, -57], [-12 * k, -50], 1.5, c.skinLight, 'opacity=".8"');
		/** The arm that reaches ahead, just under the surface. */
		const ahead =
			fill(
				blob([
					[-20.6 * k, -60],
					[-22.4 * k, -70],
					[-22.6 * k, -80],
					[-21.4 * k, -88],
					[-18.4, -96.5],
					[-12.8, -96.5],
					[-14.2 * k, -86],
					[-14.4 * k, -78],
					[-11 * k, -66],
					[-13 * k, -58]
				]),
				c.skinShade
			) +
			fill(
				blob([
					[-18, -96],
					[-18.4, -101],
					[-16.2, -107.5],
					[-13.6, -107],
					[-12.4, -101],
					[-12.8, -96]
				]),
				c.skinShade
			);
		const [shoulder, elbow, wrist] = [
			[16.4 * k, -64.5],
			[34.5 * k, -75],
			[35.5 * k, -55]
		];
		/** The arm that swings over, out of the water. */
		const over =
			fill(
				blob([
					[wrist[0] - 2.6, wrist[1] - 1],
					[wrist[0] - 3.6, wrist[1] + 4],
					[wrist[0] - 2.4, wrist[1] + 10],
					[wrist[0] + 0.4, wrist[1] + 11.4],
					[wrist[0] + 2.8, wrist[1] + 7],
					[wrist[0] + 2.8, wrist[1] - 1]
				]),
				c.skin
			) +
			line(
				`M${n(wrist[0] - 1.2)} ${n(wrist[1] + 6)}v3.600M${n(wrist[0] + 0.8)} ${n(wrist[1] + 6)}v3.600`,
				c.skinDeep,
				0.6,
				'opacity=".7"'
			) +
			fill(limb(elbow, wrist, 4.3 * k, 2.8), c.skin) +
			line(
				`M${at([elbow[0] + 2.4, elbow[1] + 1])}L${at([wrist[0] + 1.7, wrist[1]])}`,
				c.skinShade,
				2
			) +
			fill(limb(shoulder, elbow, 5.8 * k, 4.3 * k), c.skin) +
			line(
				`M${at([shoulder[0] + 3, shoulder[1] + 3.4])}L${at([elbow[0] - 3, elbow[1] + 3])}`,
				c.skinShade,
				2.4
			) +
			fill(
				range(3, (i) =>
					circle(wrist[0] + [-1, 2, 0.4][i], wrist[1] + 14 + i * 4, 1 - i * 0.16)
				).join(''),
				'#fff'
			);
		const cap =
			'M-9.400 -76C-10.200 -85 -6 -90.400 0 -90.400C6 -90.400 10.200 -85 9.400 -76C8.600 -71 5 -68.600 0 -68.600C-5 -68.600 -8.600 -71 -9.400 -76z';
		const head =
			fill('M-5.400 -73V-64H5.400V-73z', c.skinShade) +
			`<ellipse cx="-9.200" cy="-76.400" rx="1.500" ry="2.600" fill="${c.skin}"/><ellipse cx="9.200" cy="-76.400" rx="1.500" ry="2.600" fill="${c.skinShade}"/>` +
			fill(cap, c.yellow) +
			inside(
				cap,
				fill('M3 -92C7.600 -86 8 -76 4 -67H14V-92z', c.yellowDark) +
					line('M0 -92V-66', c.white, 3, flat) +
					line('M-11 -78.500Q0 -75.400 11 -78.500', c.ink, 1.8) +
					line('M-6.400 -84C-5.400 -86.600 -4 -88 -2.800 -88.600', '#ffe2a3', 1.3)
			);
		return (
			// The wake, and the water over the legs.
			fill(
				'M-9 -18C-17 4 -28 18 -40 30C-22 26 -12 28 0 24C12 28 22 26 40 30C28 18 17 4 9 -18z',
				'#fff',
				'opacity=".28"'
			) +
			ahead +
			leg(1, 3, c.skinShade) +
			leg(-1, -2, c.skin) +
			fill('M-22 -24C-12 -19 12 -19 22 -24L27 24H-27z', '#2b93ad', 'opacity=".3"') +
			fill(back, c.skin) +
			inside(back, shade + suit) +
			// The surface that runs over the back and the shoulders.
			line(
				'M-24 -58C-20 -44 -19 -34 -22 -20M24 -56C20 -44 19 -34 22 -20',
				'#fff',
				1.7,
				'opacity=".85"'
			) +
			head +
			over +
			line(
				'M-21 -99C-23 -106 -19 -113 -14.500 -113C-9.500 -113 -7 -106 -9.500 -99',
				'#fff',
				1.5,
				'opacity=".8"'
			) +
			foam(-9, 13, 13, 4) +
			foam(9, 19, 15, 9)
		);
	};

	/* ---- the rower, who looks at you ---- */
	/** Where everything is at the two ends of a stroke; the feet stay, the seat slides. */
	const SEAT = {
		/** Knees up, arms long, the blades go in far ahead. */
		catch: {
			hip: -33,
			shoulder: -73,
			chin: -79,
			knee: [13, -51],
			hand: [17, -14],
			blade: [206, -88],
			wet: true
		},
		/** Legs down, hands at the ribs, the blades out of the water beside you. */
		finish: {
			hip: -50,
			shoulder: -95,
			chin: -102,
			knee: [8.5, -35],
			hand: [6, -66],
			blade: [238, -6],
			wet: false
		}
	};
	const PIN = [74, -41];
	const FEET = [7.5, -14];
	/** One oar with its blade; the right one, the left one is the same turned over. */
	const oar = (s, c) => {
		const neck = mix(PIN, s.blade, 0.76);
		const [dx, dy] = [s.blade[0] - neck[0], s.blade[1] - neck[1]];
		const long = Math.hypot(dx, dy);
		/** A place on the blade: along it, and across. */
		const p = (a, b) =>
			`${n(neck[0] + dx * a - (dy / long) * b)} ${n(neck[1] + dy * a + (dx / long) * b)}`;
		const wide = s.wet ? 8 : 4.6;
		const shape = `M${p(0, 1)}C${p(0.2, 1.4)} ${p(0.3, wide * 0.8)} ${p(0.5, wide)}L${p(1, wide * 1.1)}Q${p(1.06, 0)} ${p(1, -wide * 0.7)}L${p(0.46, -wide * 0.6)}C${p(0.3, -wide * 0.5)} ${p(0.2, -1.2)} ${p(0, -1)}z`;
		return (
			line(`M${at(s.hand)}L${at(neck)}`, c.carbon, 3) +
			line(`M${at(mix(s.hand, neck, 0.12))}L${at(mix(s.hand, neck, 0.96))}`, c.carbonLight, 0.9) +
			line(`M${at(mix(s.hand, PIN, -0.08))}L${at(mix(s.hand, PIN, 0.18))}`, c.red, 4.4) +
			line(`M${at(mix(PIN, s.blade, -0.03))}L${at(mix(PIN, s.blade, 0.03))}`, c.white, 5, flat) +
			fill(shape, c.red) +
			inside(
				shape,
				line(`M${p(0.62, -20)}L${p(0.62, 20)}`, c.white, 9, flat) +
					line(`M${p(0, wide * 0.8)}L${p(1, wide)}`, c.redDark, 3, 'opacity=".6"')
			)
		);
	};
	/** Draw the rower facing us, with the seat and arms in the requested stroke pose. */
	const rower = (who = 'man', pose = 'catch') => {
		const c = WHO[who];
		const s = SEAT[pose];
		const her = who === 'woman';
		const k = her ? 0.9 : 1;
		const mid = (s.hip + s.shoulder) / 2;
		const torso = `M0 ${n(s.shoulder - 5)}C${at([7 * k, s.shoulder - 5])} ${at([14 * k, s.shoulder - 2])} ${at([19 * k, s.shoulder + 2])}C${at([21 * k, s.shoulder + 8])} ${at([17.6 * k, mid - 4])} ${at([14.4 * k, mid + 4])}C${at([13.4, mid + 10])} ${at([15.6, s.hip - 4])} ${at([16.4, s.hip + 3])}H-16.400C${at([-15.6, s.hip - 4])} ${at([-13.4, mid + 10])} ${at([-14.4 * k, mid + 4])}C${at([-17.6 * k, mid - 4])} ${at([-21 * k, s.shoulder + 8])} ${at([-19 * k, s.shoulder + 2])}C${at([-14 * k, s.shoulder - 2])} ${at([-7 * k, s.shoulder - 5])} 0 ${n(s.shoulder - 5)}z`;
		/** The rowing suit: a scooped neck and wide straps. */
		const suit =
			fill(
				`M${n(-19 * k)} ${n(s.shoulder + 9)}C${n(-14 * k)} ${n(s.shoulder + 7)} ${n(-12.6 * k)} ${n(s.shoulder + 2)} ${n(-12 * k)} ${n(s.shoulder - 6)}H${n(-5.6 * k)}C${n(-5 * k)} ${n(s.shoulder + 5)} ${n(5 * k)} ${n(s.shoulder + 5)} ${n(5.6 * k)} ${n(s.shoulder - 6)}H${n(12 * k)}C${n(12.6 * k)} ${n(s.shoulder + 2)} ${n(14 * k)} ${n(s.shoulder + 7)} ${n(19 * k)} ${n(s.shoulder + 9)}V${s.hip + 6}H${n(-19 * k)}z`,
				c.kit
			) +
			line(`M-24 ${n(mid - 3)}Q0 ${n(mid)} 24 ${n(mid - 3)}`, c.white, 4.4, flat) +
			line(`M-24 ${n(mid + 0.6)}Q0 ${n(mid + 3.6)} 24 ${n(mid + 0.6)}`, c.yellow, 1.2, flat) +
			line(
				`M${n(20 * k)} ${n(s.shoulder + 2)}C${n(19 * k)} ${n(mid)} 14 ${n(mid + 10)} 16 ${s.hip + 6}`,
				c.kitDark,
				7,
				'opacity=".6"'
			) +
			(her
				? line(
						`M-12 ${n(s.shoulder + 17)}Q-6.500 ${n(s.shoulder + 21)} -1.400 ${n(s.shoulder + 17.4)}M1.400 ${n(s.shoulder + 17.4)}Q6.500 ${n(s.shoulder + 21)} 12 ${n(s.shoulder + 17)}`,
						c.kitDark,
						1.2,
						'opacity=".55"'
					)
				: '');
		/** One leg: the thigh runs away from you to the seat, the shin stands on the foot board. */
		const leg = (far) => {
			const skin = far ? c.skin : c.skinShade;
			const [kx, ky] = s.knee;
			const thigh = limb([9.6, s.hip + 1], [kx, ky], 8.2 * k, 7 * k);
			const calf = blob([
				[kx - 6.4 * k, ky - 1],
				[kx - 5.6 * k, ky + 8],
				[FEET[0] - 5 * k, (ky + FEET[1]) / 2 + 2],
				[FEET[0] - 3.2, FEET[1] - 4],
				[FEET[0] - 3, FEET[1] + 2],
				[FEET[0] + 3, FEET[1] + 2],
				[FEET[0] + 3.4, FEET[1] - 4],
				[FEET[0] + 5.8 * k, (ky + FEET[1]) / 2 + 2],
				[kx + 6.6 * k, ky + 8],
				[kx + 6.8 * k, ky - 1],
				[kx, ky - 7.6 * k]
			]);
			const [fx, fy] = FEET;
			/* The sole and the toes of the shoe, strapped to the board. */
			const shoe = `M${n(fx - 4.2)} ${n(fy - 3)}C${n(fx - 4.9)} ${n(fy + 4)} ${n(fx - 4.6)} ${n(fy + 9)} ${n(fx)} ${n(fy + 9.4)}C${n(fx + 4.6)} ${n(fy + 9)} ${n(fx + 4.9)} ${n(fy + 4)} ${n(fx + 4.2)} ${n(fy - 3)}C${n(fx + 2)} ${n(fy - 5)} ${n(fx - 2)} ${n(fy - 5)} ${n(fx - 4.2)} ${n(fy - 3)}z`;
			return (
				fill(thigh, c.kitDark) +
				fill(calf, skin) +
				inside(
					calf,
					line(
						`M${n(kx + 6)} ${n(ky - 6)}C${n(kx + 6)} ${n(ky + 10)} ${n(fx + 5)} ${n(fy - 14)} ${n(fx + 3)} ${n(fy)}`,
						far ? c.skinShade : c.skinDeep,
						3.4,
						'opacity=".7"'
					) +
						line(
							`M${n(kx - 3.4)} ${n(ky + 2)}Q${n(kx)} ${n(ky + 5)} ${n(kx + 3.4)} ${n(ky + 2)}`,
							c.skinDeep,
							0.9,
							'opacity=".55"'
						) +
						line(`M${n(fx - 6)} ${n(fy - 5)}H${n(fx + 7)}`, c.white, 5, flat)
				) +
				fill(shoe, c.carbonLight) +
				line(`M${n(fx - 4.6)} ${n(fy + 2.6)}H${n(fx + 4.6)}`, c.red, 2.2, flat) +
				line(
					`M${n(fx - 3)} ${n(fy + 8)}Q${n(fx)} ${n(fy + 9)} ${n(fx + 3)} ${n(fy + 8)}`,
					c.white,
					0.9
				)
			);
		};
		/** One arm, from the shoulder to the handle. */
		const arm = (shaded) => {
			const from = [17.6 * k, s.shoulder + 3];
			const to = [s.hand[0] + 0.5, s.hand[1] - 3];
			const bendAt =
				pose === 'catch' ? [22.4 * k, (from[1] + to[1]) / 2 - 1] : [26.5 * k, s.shoulder + 27];
			const [skin, shade] = shaded ? [c.skinShade, c.skinDeep] : [c.skin, c.skinShade];
			return (
				fill(limb(from, bendAt, 5.6 * k, 4.3 * k), skin) +
				line(
					`M${at([from[0] + 2.6, from[1] + 2])}L${at([bendAt[0] + 2, bendAt[1]])}`,
					shade,
					2.4,
					'opacity=".8"'
				) +
				fill(limb(bendAt, to, 4.3 * k, 2.8), skin) +
				line(
					`M${at([bendAt[0] + 1.8, bendAt[1] + 2])}L${at([to[0] + 1.2, to[1]])}`,
					shade,
					2,
					'opacity=".8"'
				)
			);
		};
		/** The fingers over the handle, with the thumb on its end. */
		const hand = (shaded) => {
			const [x, y] = s.hand;
			const skin = shaded ? c.skinShade : c.skin;
			return (
				fill(
					blob([
						[x - 3.8, y - 3],
						[x - 0.6, y - 4.6],
						[x + 4, y - 3.8],
						[x + 5.4, y],
						[x + 4, y + 3.6],
						[x - 0.4, y + 4],
						[x - 4, y + 2]
					]),
					skin
				) +
				line(
					`M${n(x - 1)} ${n(y - 0.6)}V${n(y + 3.2)}M${n(x + 1.3)} ${n(y - 0.8)}V${n(y + 3.2)}M${n(x + 3.4)} ${n(y - 0.6)}V${n(y + 2.8)}`,
					c.skinDeep,
					0.7,
					'opacity=".7"'
				)
			);
		};
		const skull = B.headFront(c, her, 'cap');
		const head = `<g transform="translate(0 ${n(s.chin + 151.6)})">${skull.head}${skull.tail}</g>`;
		/** What lies on both sides of the boat. */
		const pair = (draw) => other(draw(false)) + draw(true);
		const hull =
			'M0 42C-5 30 -11 8 -13 -14C-14.400 -30 -13.600 -48 -9 -64L0 -88L9 -64C13.600 -48 14.400 -30 13 -14C11 8 5 30 0 42z';
		return (
			fill(
				'M0 52C-12 34 -22 10 -24 -14C-24 -40 -14 -70 0 -92C14 -70 24 -40 24 -14C22 10 12 34 0 52z',
				'#0b3350',
				'opacity=".22"'
			) +
			line('M-4 44C-14 62 -26 74 -40 84M4 44C14 62 26 74 40 84', '#fff', 1.8, 'opacity=".7"') +
			fill(hull, c.white) +
			inside(
				hull,
				fill('M0 46C5 30 8 6 8.500 -14V-90H24V46z', '#cfdbe2') +
					fill(
						'M-9.500 -30C-9.500 -16 -8 -6 -6.400 0H6.400C8 -6 9.500 -16 9.500 -30V-70H-9.500z',
						c.ink
					) +
					line('M0 44V4', c.red, 2.4) +
					line('M-14 -12C-12 10 -6 30 0 42', c.red, 2, 'opacity=".9"')
			) +
			// The wing that carries the pins.
			line(`M-11 -33L${at([-PIN[0], PIN[1]])}M11 -33L${at(PIN)}`, c.carbon, 3.2) +
			line(`M-11 -24L${at([-PIN[0], PIN[1]])}M11 -24L${at(PIN)}`, c.carbon, 1.8) +
			line(
				`M-11 -34L${at([-PIN[0] + 2, PIN[1] - 0.8])}M11 -34L${at([PIN[0] - 2, PIN[1] - 0.8])}`,
				c.carbonLight,
				0.9
			) +
			fill(torso, c.skin) +
			inside(torso, line(`M${n(20 * k)} ${n(s.shoulder)}V${n(mid)}`, c.skinShade, 6) + suit) +
			fill(
				`M-5.400 ${n(s.chin - 3)}L-6.200 ${n(s.shoulder + 1)}Q0 ${n(s.shoulder + 5)} 6.200 ${n(s.shoulder + 1)}L5.400 ${n(s.chin - 3)}z`,
				c.skin
			) +
			fill(
				`M-5.400 ${n(s.chin - 1)}C-2 ${n(s.chin + 4)} 3 ${n(s.chin + 4)} 5.400 ${n(s.chin - 1)}L6 ${n(s.shoulder - 1)}C2 ${n(s.shoulder - 3)} -2 ${n(s.shoulder - 3)} -5.600 ${n(s.shoulder - 4)}z`,
				c.skinShade
			) +
			head +
			(pose === 'catch'
				? pair((right) => leg(!right)) +
					other(oar(s, c)) +
					oar(s, c) +
					pair((right) => arm(right)) +
					pair((right) => hand(right))
				: pair((right) => leg(!right)) +
					pair((right) => arm(right)) +
					other(oar(s, c)) +
					oar(s, c) +
					pair((right) => hand(right))) +
			dot([-PIN[0], PIN[1]], 2.6, c.ink) +
			dot(PIN, 2.6, c.ink) +
			(s.wet
				? [-1, 1]
						.map(
							(d) =>
								WATERS.rings(d * (s.blade[0] - 8), s.blade[1] + 6, 24) +
								foam(d * (s.blade[0] - 10), s.blade[1] + 5, 11, d + 5)
						)
						.join('')
				: [-1, 1]
						.map((d) =>
							fill(
								range(4, (i) =>
									circle(d * (s.blade[0] - 4 - i * 9), s.blade[1] + 9 + ((i * 7) % 5), 1.1)
								).join(''),
								'#fff'
							)
						)
						.join(''))
		);
	};
	return { swimmer, rower };
})();
