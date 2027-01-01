// SPDX-License-Identifier: Apache-2.0
// The same rider and runner as in figures.js, now from behind and from the front, and the people the
// other pages of the app need. From behind the units are those of the bike: hubs on y = 0, ground on
// y = 34, the middle of the bike on x = 0. From the front the soles stand on y = 0. Load after
// figures.js.
// Copied from docs/prototypes/home/people.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
export const B = (() => {
	const { add, turn, blob, fill, line, n, at, id } = D;
	const { WHO, leaf, fold, inside, beside, wave, flow, cuffed, dot, flat } = F;
	/** The same art on the other side. */
	const other = (art) => `<g transform="scale(-1 1)">${art}</g>`;
	/** The mirror image of a list of points. */
	const flip = (points) => points.map(([x, y]) => [-x, y]);
	/** A closed shape from one half: down the right side and back up the left. */
	const both = (half) => blob([...half, ...flip(half).reverse()]);

	/** A circle as a path. */
	const circleAt = (x, y, r) =>
		`M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;

	/* ---- from behind ---- */
	/** A helmet seen from behind, its middle on [0, 0]. */
	const helmetBack = (c) => {
		const shell =
			'M-11 1.600C-12.400 -5 -9.400 -13.800 0 -13.800C9.400 -13.800 12.400 -5 11 1.600C10.400 5 7.400 6.800 4.600 8.200C2 9.600 -2 9.600 -4.600 8.200C-7.400 6.800 -10.400 5 -11 1.600z';
		return (
			fill(shell, c.white) +
			inside(
				shell,
				fill('M4 -15C9 -10 9.600 2 3.600 11H14V-15z', c.whiteShade) +
					fill(
						leaf([-6.6, -8.6], [-8.6, -2.6], [-6.2, 3.6], 1.7) +
							leaf([-2.7, -11.4], [-3.6, -4.4], [-2.6, 2.8], 1.8) +
							leaf([2.7, -11.4], [3.6, -4.4], [2.6, 2.8], 1.8) +
							leaf([6.6, -8.6], [8.6, -2.6], [6.2, 3.6], 1.7),
						c.ink
					) +
					line('M-12 3C-7 6.600 7 6.600 12 3', c.kitDark, 2.6) +
					line('M0 -13.800V2.600', c.red, 1.1)
			) +
			dot([0, 7.2], 1.7, c.ink) +
			dot([0, 7.2], 0.7, c.yellow)
		);
	};
	/** The rider on the bike, seen from behind. `sway` leans the bike under the rider, in degrees. */
	const behind = (who = 'man', { sway = 0, night = false } = {}) => {
		const c = WHO[who];
		const her = who === 'woman';
		const wide = her ? 0.9 : 1;
		const seat = her ? 1.05 : 1;
		/* One arm, on the right: over the shoulder, out at the elbow, in to the bars. */
		const arm = (far) => {
			const [shoulder, elbow, wrist] = [
				[17 * wide, -100],
				[25.6 * wide + 0.6, -81],
				[21.6, -62.5]
			];
			const A = beside(shoulder, elbow);
			const B = beside(elbow, wrist);
			const [skin, shade] = far ? [c.skinShade, '#e2a981'] : [c.skin, c.skinShade];
			const lower = blob([
				B(-0.1, 2.6),
				B(0.12, 4.4),
				B(0.34, 4.4),
				B(0.7, 3.2),
				B(1.04, 2.5),
				B(1.04, -2.5),
				B(0.7, -3.2),
				B(0.34, -4),
				B(0.1, -4),
				B(-0.1, -2.6)
			]);
			const upper = blob([
				A(-0.1, 5),
				A(0.3, 5.6),
				A(0.7, 4.8),
				A(1.08, 3),
				A(1.12, -1),
				A(1.02, -4),
				A(0.6, -5.2),
				A(0.2, -5.4),
				A(-0.1, -4.6)
			]);
			const sleeve = `${wave([
				A(-0.36, -3),
				A(-0.3, 2.6),
				A(-0.1, 6.2),
				A(0.14, 7.4),
				A(0.44, 7),
				A(0.76, 6.2)
			])}L${at(A(0.76, -6.4))}${flow([A(0.76, -6.4), A(0.4, -6.6), A(0.1, -6.4), A(-0.36, -5)])}z`;
			return (
				fill(lower, skin) +
				inside(lower, line(wave([B(0, 3.4), B(0.4, 3.4), B(1, 1.8)]), shade, 3)) +
				fill(upper, skin) +
				inside(upper, line(wave([A(0.5, 4.6), A(0.8, 4), A(1.1, 2)]), shade, 3)) +
				fold(A(0.98, 3), A(1.02, 0.4), A(0.99, -2), 0.8, c.skinDeep, 'opacity=".55"') +
				fill(sleeve, far ? c.kitDark : c.kit) +
				inside(
					sleeve,
					line(
						wave([A(-0.1, 5.4), A(0.4, 5.6), A(0.9, 4.8)]),
						far ? c.kitDeep : c.kitDark,
						4.4,
						'opacity=".6"'
					) +
						line(`M${at(A(0.7, 9))}L${at(A(0.7, -9))}`, far ? c.whiteShade : c.white, 3, flat) +
						line(`M${at(A(0.6, 9))}L${at(A(0.6, -9))}`, far ? c.yellowDark : c.yellow, 0.9, flat)
				)
			);
		};
		/* A glove on the hood, and the drop of the bars under it. */
		const grip = (far) =>
			line('M21.4 -56C25 -52 25.400 -44 22.400 -39.600', far ? c.carbonLight : c.carbon, 3) +
			line('M24.800 -57C26.600 -52 26.400 -47 25.200 -43', c.metalDark, 1.4) +
			fill(
				'M18.600 -61C18.600 -65 24.600 -65.400 25.200 -61C25.600 -57.600 24.400 -54.600 22 -54.600C19.600 -54.600 18.600 -57.600 18.600 -61z',
				far ? c.kitDeep : c.kitDark
			) +
			line('M19.300 -62.600Q22 -64 24.600 -62.600', c.white, 0.9) +
			line('M20.200 -57.600Q22 -56.600 23.800 -57.600', far ? c.kitDark : c.kit, 0.8);
		/* The straight leg, on the right: the pedal is down. */
		const low = () => {
			const thigh = blob([
				[2.6, -66],
				[3.6, -52],
				[6, -38],
				[7.2, -29],
				[9, -26],
				[15, -26],
				[17, -30],
				[18, -40],
				[18.6, -54],
				[18, -68],
				[10, -76]
			]);
			const calf = blob([
				[7.2, -31],
				[6.4, -24],
				[5.8, -16],
				[7.2, -7],
				[8.8, 1],
				[9, 10],
				[13.6, 10],
				[14, 1],
				[16, -9],
				[17.6, -18],
				[17.2, -26],
				[15.8, -31]
			]);
			const sock = cuffed(
				[
					[16.9, -11],
					[14.8, -3],
					[14, 5],
					[14.4, 13]
				],
				[
					[8.4, 13],
					[8.8, 5],
					[8.2, -3],
					[6.6, -11]
				]
			);
			const shorts = blob([
				[1.4, -66],
				[2.8, -54],
				[4.8, -42],
				[10, -41],
				[18.6, -42.6],
				[19.4, -56],
				[18.6, -70],
				[10, -78]
			]);
			return (
				/* The pedal and the shoe, from the heel. */
				`<rect x="6.400" y="22.600" width="10.600" height="2.800" rx="1.200" fill="${c.carbon}"/>` +
				fill(
					'M7 21.800C6.200 17 7.200 12.600 8.200 9.600C10 11 12.800 11 14.600 9.600C15.800 12.600 17 17 16.200 21.800C14 23.400 9.200 23.400 7 21.800z',
					c.red
				) +
				fill(
					'M12.600 10.600C14 14 14.200 19 13 22.800C14.400 22.600 15.600 22.400 16.200 21.800C17 17 15.800 12.600 14.600 9.600z',
					c.redDark
				) +
				line('M11.500 11.400V18.600', c.white, 1.3) +
				line('M7 21.400C9.400 23 14 23 16.200 21.400', c.white, 1.5) +
				fill(calf, c.skin) +
				inside(
					calf,
					line('M17.600 -30C18.600 -18 16.600 -8 13.600 2', c.skinShade, 5) +
						fold([10.6, -24], [11.6, -14], [11, -4], 0.9, c.skinDeep, 'opacity=".5"') +
						fold([8, -22], [7.4, -16], [9, -8], 0.9, c.skinLight)
				) +
				fill(sock, c.white) +
				inside(
					sock,
					line('M15.600 -12C14 -2 13.600 6 14.200 14', c.whiteShade, 3.4) +
						line('M4 -9.400Q12 -7.600 19 -9.400', c.kit, 1.7, flat) +
						line('M4 -6.400Q12 -4.600 19 -6.400', c.yellow, 1, flat)
				) +
				fill(thigh, c.skin) +
				inside(
					thigh,
					line('M18.600 -46C18 -38 17.600 -32 16 -25', c.skinShade, 5) +
						fold([7.6, -29.4], [12, -27.4], [16.2, -29.8], 0.9, c.skinDeep, 'opacity=".6"') +
						fold([9, -38], [9.6, -33], [8.8, -29], 0.8, c.skinDeep, 'opacity=".4"') +
						fold([14.6, -38], [14.6, -33], [15.4, -29], 0.8, c.skinDeep, 'opacity=".4"')
				) +
				fill(shorts, c.kitDark) +
				inside(
					shorts,
					line('M19 -72C20 -60 19 -50 18 -40', c.kitDeep, 6) +
						fold([6, -64], [8.6, -56], [7.6, -46], 1.2, c.kit, 'opacity=".7"') +
						line('M2 -45.200Q11 -43.600 21 -45.600', c.white, 0.8, flat) +
						line('M2 -43Q11 -41.400 21 -43.400', c.kit, 3, flat)
				)
			);
		};
		/* The bent leg, on the left: the pedal is up, the knee points away from us. */
		const high = () => {
			const calf = blob([
				[-7.4, -52],
				[-6.4, -44],
				[-6.6, -37],
				[-8.4, -29],
				[-9.2, -22],
				[-13.8, -22],
				[-14.6, -30],
				[-17, -39],
				[-17.6, -46],
				[-16.6, -53]
			]);
			const sock = cuffed(
				[
					[-7, -36.4],
					[-8.6, -29],
					[-8.8, -21]
				],
				[
					[-14.4, -21],
					[-14.8, -29],
					[-16.6, -36.4]
				]
			);
			const shorts = blob([
				[-1.4, -66],
				[-3.4, -56],
				[-7, -49.4],
				[-13, -48],
				[-18.8, -50.6],
				[-19.8, -60],
				[-18.6, -70],
				[-10, -78]
			]);
			return (
				`<rect x="-17" y="-12.200" width="10.600" height="2.800" rx="1.200" fill="${c.carbonLight}"/>` +
				fill(
					'M-7 -13C-6.200 -18 -7.400 -22 -8.400 -24.800C-10.200 -23.400 -13 -23.400 -14.800 -24.800C-16 -22 -17 -18 -16.200 -13C-14 -11.400 -9.200 -11.400 -7 -13z',
					c.redDark
				) +
				line('M-11.600 -23V-16.400', c.whiteShade, 1.3) +
				line('M-7 -13.400C-9.400 -11.800 -14 -11.800 -16.200 -13.400', c.whiteShade, 1.5) +
				fill(calf, c.skinShade) +
				inside(calf, line('M-7 -52C-6 -42 -8 -34 -9.600 -28', '#e2a981', 4.4)) +
				fill(sock, c.whiteShade) +
				inside(
					sock,
					line('M-20 -34.600Q-12 -33 -4 -34.600', c.kitDark, 1.7, flat) +
						line('M-20 -31.800Q-12 -30.200 -4 -31.800', c.yellowDark, 1, flat)
				) +
				fill(shorts, c.kitDeep) +
				inside(
					shorts,
					line('M-24 -53.400Q-12 -48.600 -2 -53.400', c.whiteShade, 0.8, flat) +
						line('M-24 -51.200Q-12 -46.400 -2 -51.200', c.kitDark, 3, flat)
				)
			);
		};
		/* The seat of the shorts and the back of the jersey. */
		const hips = both(
			[
				[0, -84],
				[12, -84],
				[16.6, -78],
				[18.4, -70],
				[16.6, -62],
				[10.4, -58.6],
				[3.4, -60.6]
			].map(([x, y]) => [x * seat, y])
		);
		const back = both(
			[
				[0, -112.6],
				[7, -111.8],
				[14.4, -107.4],
				[18.6, -101],
				[18.4, -94],
				[15.6, -88],
				[14, -82.4],
				[14.8, -77],
				[7, -75.4]
			].map(([x, y]) => [x * (y < -90 ? wide : her && y < -80 ? 0.94 : seat), y])
		);
		const pockets =
			/* A banana, a rolled jacket and a bar stick out. */
			fill(
				'M-10.600 -88C-11.400 -92 -10.800 -96 -8.600 -98.200C-7.800 -97.600 -7.600 -96.800 -7.800 -96C-8.600 -93.600 -8.400 -91 -7.400 -88z',
				c.yellow
			) +
			line('M-8.700 -98L-8.200 -99.200', c.hair, 1.3) +
			line('M-9.700 -89C-10 -92 -9.600 -94.400 -8.700 -96.200', c.yellowDark, 0.7) +
			fill('M-3.200 -88V-93.600C-3.200 -95.400 3.200 -95.400 3.200 -93.600V-88z', c.red) +
			line('M-2.600 -92.400H2.600', c.redDark, 0.9) +
			fill('M6.200 -88L6.800 -94.600L10.400 -94L9.800 -88z', c.metal) +
			fill('M6.600 -92L6.800 -94.600L10.400 -94L10.200 -91.600z', c.kitLight);
		const jersey =
			fill(back, c.kit) +
			inside(
				back,
				fold([-13, -104], [-15, -94], [-12, -82], 2.4, c.kitLight, 'opacity=".75"') +
					line('M18 -108C20.500 -98 16 -90 15.500 -76', c.kitDark, 8, 'opacity=".55"') +
					line('M-24 -100Q0 -104.600 24 -100', c.white, 4.4, flat) +
					line('M-24 -96.900Q0 -101.500 24 -96.900', c.yellow, 1.1, flat) +
					fold([0, -110], [0.6, -104], [0, -97], 0.8, c.kitDark, 'opacity=".5"') +
					pockets +
					fill('M-17 -89C-8 -87.200 8 -87.200 17 -89V-77H-17z', c.kitDark, 'opacity=".55"') +
					line('M-17 -89C-8 -87.200 8 -87.200 17 -89', c.kitLight, 0.9) +
					line('M-5 -87.600L-4.800 -78M5 -87.600L4.800 -78', c.kitDeep, 0.7) +
					line('M-18 -77.600Q0 -74.400 18 -77.600', c.white, 1.4)
			);
		const seats =
			fill(hips, c.kitDark) +
			inside(
				hips,
				line('M19 -84C20 -72 17 -62 8 -57', c.kitDeep, 7) +
					fold([-13.6, -78], [-14.6, -70], [-10, -63], 1.8, c.kit, 'opacity=".55"') +
					line('M0 -80C.600 -72 .400 -66 0 -58', c.kitDeep, 1.3)
			);
		const neck =
			fill('M-6.200 -105L-5.600 -118H5.600L6.200 -105z', c.skin) +
			fill('M1 -105L1.600 -118H5.600L6.200 -105z', c.skinShade);
		const nape = her
			? fill(
					'M-7.600 -119C-7.800 -114.600 -5 -113.400 0 -113C5 -113.400 7.800 -114.600 7.600 -119z',
					c.hair
				)
			: fill(
					'M-7.600 -119C-7.600 -115.600 -6.400 -113.600 -4.600 -112.800C-3.400 -111.800 -1.600 -112.600 0 -111.800C1.600 -112.600 3.400 -111.800 4.600 -112.800C6.400 -113.600 7.600 -115.600 7.600 -119z',
					c.hair
				) + line('M-4 -115V-113.400M0 -114.600V-112.800M4 -115V-113.400', c.hairLight, 0.7);
		const collar =
			fill(
				'M-7.600 -108.400C-5.400 -113.200 5.400 -113.200 7.600 -108.400C4.600 -106.400 -4.600 -106.400 -7.600 -108.400z',
				c.kitDark
			) + line('M-6.800 -109C-4 -112 4 -112 6.800 -109', c.kitLight, 0.9);
		const tail = her
			? fill(
					'M-2.200 -115C-5 -110 -4.800 -103 -2.400 -97C-1.600 -94.600 0 -92.800 1.500 -91.200C1.200 -95 4 -98 4.200 -103C4.400 -107.600 3.600 -111 2.200 -115z',
					c.hair
				) +
				line('M-1 -111C-2.400 -105.500 -1.800 -100 0 -95.500', c.hairLight, 0.9) +
				line('M-2.200 -112.600Q0 -111.800 2.200 -112.600', c.yellow, 1.8)
			: '';
		const skull =
			`<ellipse cx="-9" cy="-116.600" rx="1.700" ry="2.800" fill="${c.skin}"/><ellipse cx="9" cy="-116.600" rx="1.700" ry="2.800" fill="${c.skinShade}"/>` +
			neck +
			nape +
			line('M-9 -119L-10.400 -121M9 -119L10.400 -121', c.ink, 1);
		/* What stands nearest to us: the wheel, the stays, the gears and the bag. */
		const rear =
			fill(
				'M-7.400 -1.400L-3 -37.600L-1 -40H1L3 -37.600L7.400 -1.400L5.600 -.600L2.700 -30.500H-2.700L-5.600 -.600z',
				c.red
			) +
			fill('M3 -37.600L7.400 -1.400L5.600 -.600L2.700 -30.500L1.400 -36.400z', c.redDark) +
			fill('M-1.700 -38V-61H1.700V-38z', c.carbon) +
			line('M-.700 -44V-58', c.carbonLight, 0.7) +
			fill('M-4.600 -36.600C-4.600 -39 4.600 -39 4.600 -36.600L3.800 -33H-3.800z', c.carbon) +
			dot([0, -36.2], 0.9, c.metal) +
			/* Gears and the changer hang on the right. */
			`<rect x="-7.600" y="-1.800" width="15.200" height="3.600" rx="1.600" fill="${c.metalDark}"/>` +
			fill('M2.700 -5.600L6.400 -3V3L2.700 5.600z', c.metalDark) +
			line('M3.600 -5V5M4.600 -4.200V4.200M5.600 -3.400V3.400', c.carbon, 0.5) +
			fill('M5.400 2L8.200 4L7.600 13L6.600 18.800H4.400L4.800 11z', c.carbon) +
			`<rect x="-2.500" y="-33.800" width="5" height="67.700" rx="2.500" fill="${c.carbon}"/>` +
			line('M-2 -30V30M2 -30V30', c.tan, 0.6) +
			line('M-.700 -31.500V31.500', c.carbonLight, 0.8, 'stroke-dasharray="1.600 1.100"') +
			line('M.900 -31.500V31.500', c.carbonLight, 0.5, 'stroke-dasharray=".900 1.800"') +
			/* The saddle and its bag, with a light. */
			fill(
				'M-7.200 -63.600C-6 -66.400 6 -66.400 7.200 -63.600C6.600 -61.200 3 -60.800 0 -60.800C-3 -60.800 -6.600 -61.200 -7.200 -63.600z',
				c.carbon
			) +
			line('M-5.600 -64Q0 -65.400 5.600 -64', c.carbonLight, 0.8) +
			fill(
				'M-4.800 -60.400C-3 -61.200 3 -61.200 4.800 -60.400C5.400 -56 4.600 -52.600 3 -51.400H-3C-4.600 -52.600 -5.400 -56 -4.800 -60.400z',
				c.kitDark
			) +
			line('M-4.600 -58Q0 -57 4.600 -58', c.kitLight, 0.7) +
			`<rect x="-2" y="-56" width="4" height="2.800" rx="1.200" fill="${night ? '#ff2b1c' : c.red}"/>` +
			dot([-0.7, -55], 0.6, '#ffd2c9');
		const bars = line('M-21 -57H21', c.carbon, 2.6) + other(grip(false)) + grip(true);
		return `<g transform="rotate(${sway} 0 34)">${bars}${other(arm(false))}${arm(true)}${skull}<g transform="translate(0 -123)">${helmetBack(c)}</g>${high()}${low()}${seats}${jersey}${collar}${tail}${rear}</g>`;
	};
	/** Its shadow on a road that runs away from us. */
	const behindShadow = () =>
		`<ellipse cx="9" cy="34.500" rx="25" ry="4.600" fill="currentColor" opacity=".26"/>`;

	/* ---- from the front ---- */
	/** The skin of a body part in its own three tones, with the light from the left. */
	const lit = (shape, c, shade, more = '') =>
		fill(shape, c.skin) + inside(shape, line(shade, c.skinShade, 5) + more);
	/** A relaxed hand beside the right thigh, thumb to the front, hanging from [x, y]. */
	const handDown = ([x, y], c, far) => {
		/** A point of the hand, counted from the wrist. */
		const p = (a, b) => `${n(x + a)} ${n(y + b)}`;
		const [skin, shade] = far ? [c.skinShade, '#dfa480'] : [c.skin, c.skinShade];
		return (
			/* Three fingers behind, then the index finger and the thumb. */
			line(`M${p(1.6, 7.6)}Q${p(2.8, 12)} ${p(1.8, 15.6)}`, shade, 2.9) +
			line(`M${p(0.2, 8)}Q${p(1.2, 12.8)} ${p(0.2, 17)}`, skin, 2.9) +
			line(`M${p(-1.2, 8)}Q${p(-0.6, 12.6)} ${p(-1.4, 16.4)}`, skin, 2.8) +
			fill(
				`M${p(-2.4, -1.4)}C${p(-3, 1)} ${p(-3.8, 4)} ${p(-3, 7.6)}C${p(-2.6, 10)} ${p(2, 10.6)} ${p(3, 8.4)}C${p(3.8, 5.4)} ${p(3, 1.6)} ${p(2.4, -1.4)}z`,
				skin
			) +
			line(
				`M${p(-1.8, 9.4)}L${p(-1.2, 13)}M${p(0.4, 9.8)}L${p(0.8, 13.2)}`,
				c.skinDeep,
				0.5,
				'opacity=".7"'
			) +
			line(`M${p(-2.4, 2.6)}Q${p(-5.4, 6)} ${p(-4.4, 10.4)}`, skin, 2.7) +
			line(`M${p(-1.4, 4.2)}Q${p(-3.2, 6.4)} ${p(-2.9, 9)}`, c.skinDeep, 0.5, 'opacity=".7"')
		);
	};
	/** The right leg from the front, standing; `left` when it will be turned over. The light comes from the left. */
	const legFront = (c, her, left) => {
		const k = her ? 0.94 : 1;
		const out = her ? 0.6 : 0;
		const shape = blob(
			[
				[1.6, -84],
				[2.6, -72],
				[3.6, -62],
				[4.6, -54],
				[5, -48],
				[4.5, -42],
				[3.5, -35],
				[4, -27],
				[5.6, -17],
				[6.2, -9],
				[6.2, -4],
				[12, -4],
				[12, -9],
				[12.8, -17],
				[14.8, -27],
				[15.4, -35],
				[14.2, -42],
				[14.1, -48],
				[14.7, -55],
				[15.8 + out, -64],
				[16 + out, -74],
				[13 + out, -86]
			].map(([x, y]) => [9.4 + (x - 9.4) * (y > -60 ? k : 1), y])
		);
		return lit(
			shape,
			c,
			left
				? 'M1.600 -88C3 -70 4 -58 4.600 -50C4.600 -44 2 -36 4 -26C5.400 -16 5.800 -8 5.800 -2'
				: 'M17.600 -88C17 -70 15.400 -58 14.400 -50C13.800 -44 16.600 -36 14.400 -26C13 -16 12.600 -8 12.600 -2',
			/* The thigh muscles, the kneecap and the shin. */
			fold([8.6, -74], [9.6, -64], [8.8, -55.4], 0.8, c.skinShade, 'opacity=".9"') +
				fold([5.4, -60], [7.4, -55.6], [6.4, -51.4], 1, c.skinShade) +
				line(
					'M6.600 -51C6 -47 7.200 -44.400 9.600 -44C12 -44.400 13 -47 12.400 -50.600',
					c.skinDeep,
					0.8,
					'opacity=".55"'
				) +
				`<ellipse cx="9.400" cy="-48.400" rx="2.200" ry="1.700" fill="${c.skinLight}"/>` +
				fold([8.4, -42], [7.8, -31], [8.8, -19], 0.9, c.skinLight) +
				fold([12, -40], [12.8, -33], [11.6, -25], 0.8, c.skinDeep, 'opacity=".35"')
		);
	};
	/** A cycling shoe on the ground, toes towards us and a little outward. */
	const shoeFront = (c) => {
		const upper =
			'M5.200 -9.400C4.600 -7 3.900 -4.600 4 -2C4.200 -.600 6 0 9.600 0C13.400 0 15.600 -.600 15.800 -2C15.800 -4.800 14.400 -7.200 13.200 -9.400C11 -8.200 7.200 -8.200 5.200 -9.400z';
		return (
			fill(upper, c.red) +
			inside(
				upper,
				fill('M11.600 -10C13 -6 13.200 -3 12.200 1H18V-10z', c.redDark, 'opacity=".85"') +
					fold([5.6, -6.4], [6, -3.4], [7.6, -1.4], 0.9, c.redLight) +
					line('M4.800 -7L13.600 -5.600M4.400 -4.400L14.400 -3', c.white, 1.2)
			) +
			fill(
				'M3.700 -2C3.700 .300 5.600 .700 9.800 .700C14.200 .700 16.200 .300 16.100 -2C14 -.700 6 -.700 3.700 -2z',
				c.white
			) +
			dot([9.6, -7], 1.6, c.white) +
			dot([9.6, -7], 0.8, c.ink)
		);
	};
	/** A running shoe from the front, with laces and a thick sole. */
	const runShoeFront = (c) => {
		const upper =
			'M5.400 -8.400C4.400 -6.400 3.500 -4.400 3.700 -2.200H16C16.100 -4.600 14.400 -6.600 13 -8.400C11 -7.400 7.400 -7.400 5.400 -8.400z';
		return (
			fill(upper, c.red) +
			inside(
				upper,
				fill('M12 -9C13.400 -6 13.600 -4 13 0H18V-9z', c.redDark, 'opacity=".85"') +
					fill(
						'M7.200 -9H11.800L12.400 -4.600C10.800 -3.700 8.200 -3.700 6.800 -4.600z',
						c.redDark
					) +
					line('M7 -7.200L12 -5.400M12 -7.200L7 -5.400', c.white, 1)
			) +
			line(
				'M9.500 -7.400Q6.600 -9.400 6.900 -6.800Q7.600 -6 9.500 -7.400Q12.400 -9.400 12.100 -6.800Q11.400 -6 9.500 -7.400',
				c.white,
				0.8
			) +
			fill(
				'M3.300 -3C2.900 -.600 3.900 .700 6 .700H13.800C16 .700 16.800 -.600 16.400 -3C13.600 -1.900 6 -1.900 3.300 -3z',
				c.white
			) +
			line('M4 -.100Q9.800 .900 15.800 -.100', c.yellow, 0.9)
		);
	};
	/** A sock around the right ankle, up to `top`. */
	const sockFront = (top, c, her) => {
		const k = her ? 0.95 : 1;
		/** A width of the sock, narrower for a woman. */
		const X = (x) => 9.4 + (x - 9.4) * k;
		const w = top < -20 ? [4.1, 14.8] : [5.4, 12.8];
		const shape = `M${at([X(w[0]), top])}Q${at([9.4, top + 1.2])} ${at([X(w[1]), top])}${flow([
			[X(w[1]), top],
			[X(13.1), -17 * (top / -26)],
			[X(12.6), -9],
			[X(13.2), -6]
		])}L${at([X(5.4), -6])}${flow([
			[X(5.4), -6],
			[X(5.8), -9],
			[X(5.3), -17 * (top / -26)],
			[X(w[0]), top]
		])}z`;
		return (
			fill(shape, c.white) +
			inside(
				shape,
				line(
					`M${X(14)} ${top - 2}C${X(13.4)} ${top * 0.6} ${X(12)} -12 ${X(12.6)} -4`,
					c.whiteShade,
					3.4
				) +
					line(`M0 ${top + 2.8}Q9.400 ${top + 4.2} 20 ${top + 2.8}`, c.kit, 1.9, flat) +
					line(`M0 ${top + 5.8}Q9.400 ${top + 7.2} 20 ${top + 5.8}`, c.yellow, 1, flat)
			)
		);
	};
	/** The right arm from the front, hanging a little away from the body. */
	const armFront = (c, her, { bare = false, watch = false, glove = false, left = false } = {}) => {
		const w = her ? 0.88 : 0.95;
		const far = !left;
		const s = left ? -1 : 1;
		const [shoulder, elbow, wrist] = [
			[19 * w - (her ? 0.4 : 0), -139],
			[25 * w + 0.4, -111],
			[28 * w + 1, -87]
		];
		const A = beside(shoulder, elbow);
		const E = beside(elbow, wrist);
		const g = her ? 0.86 : 0.95;
		const upper = blob([
			...(bare ? [A(-0.24, -3), A(-0.2, 1.4), A(-0.08, 4.8)] : [A(0.02, -2), A(0.02, 4)]),
			A(0.08, 6.2 * g),
			A(0.3, 6 * g),
			A(0.6, 4.9 * g),
			A(0.9, 4.3 * g),
			A(1.08, 3.4 * g),
			A(1.1, -3 * g),
			A(0.9, -4.3 * g),
			A(0.6, -5.4 * g),
			A(0.3, -5 * g),
			A(0.05, -6)
		]);
		const fore = blob([
			E(-0.08, 3.6 * g),
			E(0.12, 5 * g),
			E(0.32, 4.9 * g),
			E(0.62, 3.7 * g),
			E(0.9, 2.7 * g),
			E(1.04, 2.5 * g),
			E(1.04, -2.5 * g),
			E(0.86, -2.7 * g),
			E(0.55, -3.5 * g),
			E(0.26, -4.4 * g),
			E(0.05, -4.2 * g),
			E(-0.08, -3.4 * g)
		]);
		const [skin, shade, light] = [c.skin, c.skinShade, c.skinLight];
		const arm =
			fill(fore, skin) +
			inside(
				fore,
				line(
					wave([E(-0.05, 4 * s), E(0.3, 4.6 * s), E(0.65, 3.2 * s), E(1.05, 2 * s)]),
					shade,
					3.4
				) + fold(E(0.1, -2.4 * s), E(0.36, -2.6 * s), E(0.7, -1 * s), 0.8, light)
			) +
			fill(upper, skin) +
			inside(
				upper,
				line(
					wave([A(left ? 0.3 : -0.1, 5 * s), A(0.36, 5.6 * s), A(0.7, 4.8 * s), A(1.05, 3.4 * s)]),
					shade,
					3.6
				) +
					fold(A(0.1, -2.6 * s), A(0.4, -3 * s), A(0.8, -1 * s), 0.9, light) +
					fold(A(0.97, -3), A(1.03, 0), A(0.97, 2.6), 0.7, c.skinDeep, 'opacity=".5"')
			);
		const sleeve = `${wave([A(-0.18, -3), A(-0.16, 2.6), A(0.02, 6.8 * g), A(0.3, 7.6 * g), A(0.7, 6.6 * g)])}L${at(A(0.68, -6.4 * g))}${flow([A(0.68, -6.4 * g), A(0.4, -6.2 * g), A(0.16, -5), A(-0.18, -5)])}z`;
		return (
			arm +
			(bare
				? ''
				: fill(sleeve, c.kit) +
					inside(
						sleeve,
						line(
							wave([A(-0.1, 6 * s), A(0.3, 6.6 * s), A(0.75, 5.6 * s)]),
							c.kitDark,
							4.2,
							'opacity=".6"'
						) +
							fold(
								A(0.02, -2 * s),
								A(0.3, -3.6 * s),
								A(0.56, -2.4 * s),
								1.1,
								c.kitLight,
								'opacity=".8"'
							) +
							line(`M${at(A(0.62, 10))}L${at(A(0.6, -10))}`, c.white, 3.2, flat) +
							line(`M${at(A(0.52, 10))}L${at(A(0.5, -10))}`, c.yellow, 0.9, flat)
					)) +
			(glove
				? (() => {
						const [x, y] = wrist;
						return (
							handDown(wrist, c, far) +
							fill(
								`M${n(x - 3)} ${n(y - 2.4)}C${n(x - 3.8)} ${n(y + 2)} ${n(x - 4.4)} ${n(y + 5)} ${n(x - 3.3)} ${n(y + 9)}C${n(x - 2)} ${n(y + 11)} ${n(x + 2.6)} ${n(y + 11)} ${n(x + 3.5)} ${n(y + 9)}C${n(x + 4)} ${n(y + 5)} ${n(x + 3.4)} ${n(y + 1)} ${n(x + 3)} ${n(y - 2.4)}z`,
								c.kitDark
							) +
							line(`M${n(x - 3)} ${n(y - 1)}Q${n(x)} ${n(y)} ${n(x + 3)} ${n(y - 1)}`, c.white, 1) +
							line(
								`M${n(x - 2)} ${n(y + 5)}Q${n(x + 0.5)} ${n(y + 6.5)} ${n(x + 2.6)} ${n(y + 5)}`,
								c.kit,
								0.9
							)
						);
					})()
				: handDown(wrist, c, far)) +
			(watch
				? line(`M${at(E(0.86, 3.4 * g))}L${at(E(0.86, -3.2 * g))}`, c.ink, 3, flat) +
					`<rect x="-2.600" y="-2.800" width="5.200" height="5.600" rx="1.300" transform="translate(${at(E(0.86, -0.4))}) rotate(-7)" fill="${c.ink}"/><rect x="-1.600" y="-1.800" width="3.200" height="3.600" rx=".7" transform="translate(${at(E(0.86, -0.4))}) rotate(-7)" fill="${c.yellow}"/>`
				: '')
		);
	};
	/** The head from the front, the chin at y = -152. `wear` is a helmet, a cap or hair. */
	const headFront = (c, her, wear) => {
		const jaw = her ? 0.92 : 1;
		/** A width of the face, narrower for a woman. */
		const X = (x) => n(x * jaw);
		const face = `M${X(-8)} -171C${X(-8.4)} -164 ${X(-7.8)} -159 ${X(-5.8)} -155.600C${X(-4)} -152.600 ${X(-2.2)} -151.600 0 -151.600C${X(2.2)} -151.600 ${X(4)} -152.600 ${X(5.8)} -155.600C${X(7.8)} -159 ${X(8.4)} -164 ${X(8)} -171C${X(6)} -178 ${X(-6)} -178 ${X(-8)} -171z`;
		/** One ear; `s` is -1 for the left one. */
		const ear = (s) =>
			`<ellipse cx="${n(8.5 * jaw * s)}" cy="-163.400" rx="1.500" ry="2.800" fill="${s > 0 ? c.skinShade : c.skin}"/>`;
		const glasses = `M${X(-8)} -167.200C${X(-4)} -168.400 ${X(4)} -168.400 ${X(8)} -167.200C${X(8.2)} -164.600 ${X(7.2)} -161.600 ${X(4.6)} -161.200C${X(2.6)} -161 ${X(1.4)} -162 ${X(0.8)} -163.200C${X(0.4)} -164 ${X(-0.4)} -164 ${X(-0.8)} -163.200C${X(-1.4)} -162 ${X(-2.6)} -161 ${X(-4.6)} -161.200C${X(-7.2)} -161.600 ${X(-8.2)} -164.600 ${X(-8)} -167.200z`;
		const behindHead =
			wear === 'helmet'
				? her
					? ''
					: ''
				: her
					? fill(
							`M${X(-9)} -168C${X(-9.6)} -160 ${X(-7)} -155 ${X(-4)} -153H${X(4)}C${X(7)} -155 ${X(9.6)} -160 ${X(9)} -168z`,
							c.hair
						)
					: '';
		/* Her ponytail lies over the left shoulder. */
		const tail = her
			? fill(
					'M-6.600 -156C-10 -152 -13.400 -147 -14 -139C-14.300 -133 -12.600 -128.600 -10 -124.600C-9.600 -128 -8 -131 -6.900 -135C-5.200 -141 -5.300 -148 -4 -152.600z',
					c.hair
				) +
				line(
					'M-8.600 -150C-11.400 -145 -12.200 -138 -10.600 -131M-7 -148C-8.400 -143 -8.800 -138 -8.600 -134',
					c.hairLight,
					0.8
				) +
				line('M-8.800 -152.800L-5 -151.200', c.yellow, 2)
			: '';
		const neck =
			fill('M-5.400 -157L-5.800 -144H5.800L5.400 -157z', c.skin) +
			fill(
				'M-5.400 -155.600C-2.400 -150.600 2.800 -150 5.500 -154L5.700 -146C2 -148.400 -2 -149.400 -5.600 -151.600z',
				c.skinShade
			);
		const shade =
			line(`M${X(8.8)} -172C${X(8.4)} -163 ${X(7)} -156.600 ${X(3)} -151.400`, c.skinShade, 4) +
			fold([-0.6, -161], [0.6, -158.6], [-0.4, -157.6], 0.5, c.skinDeep, 'opacity=".5"') +
			line('M-2 -155.200Q0 -154.300 2 -155.200', c.skinDeep, 0.8, 'opacity=".75"');
		const hairline = her
			? fill(
					`M${X(-8.2)} -162C${X(-8.6)} -168 ${X(-7)} -173 0 -173C${X(7)} -173 ${X(8.6)} -168 ${X(8.2)} -162L${X(7.4)} -167C${X(4)} -170.600 ${X(-4)} -170.600 ${X(-7.4)} -167z`,
					c.hair
				)
			: fill(
					`M${X(-8.2)} -162.600L${X(-8.4)} -170H${X(8.4)}L${X(8.2)} -162.600L${X(7)} -167.400H${X(-7)}z`,
					c.hair
				);
		const top =
			wear === 'helmet'
				? (() => {
						const shell =
							'M-11.400 -167.600C-12.600 -176 -8.600 -184.600 0 -184.600C8.600 -184.600 12.600 -176 11.400 -167.600C7 -170.400 -7 -170.400 -11.400 -167.600z';
						return (
							line(
								`M${X(-7.9)} -168C${X(-7.4)} -162 ${X(-5.6)} -156 -.400 -151.200M${X(7.9)} -168C${X(7.4)} -162 ${X(5.6)} -156 -.400 -151.200`,
								c.ink,
								0.8
							) +
							`<rect x="-2" y="-152.400" width="3.600" height="1.900" rx=".7" fill="${c.ink}"/>` +
							fill(shell, c.white) +
							inside(
								shell,
								fill('M5 -186C10.500 -180 11 -172 8 -166H15V-186z', c.whiteShade) +
									fill(
										leaf([-7.6, -178.6], [-9.4, -174], [-8, -171], 1.5) +
											leaf([-4, -182.6], [-4.8, -176], [-3.8, -171.4], 1.6) +
											leaf([4, -182.6], [4.8, -176], [3.8, -171.4], 1.6) +
											leaf([7.6, -178.6], [9.4, -174], [8, -171], 1.5),
										c.ink
									) +
									line('M-12 -167.800C-7 -170.800 7 -170.800 12 -167.800', c.kitDark, 3) +
									line('M0 -185V-171.200', c.red, 1.3)
							)
						);
					})()
				: (() => {
						/* A cap, its peak towards us. */
						const crown = `M${X(-9)} -168.600C${X(-10)} -177 ${X(-6)} -181.600 0 -181.600C${X(6)} -181.600 ${X(10)} -177 ${X(9)} -168.600C${X(5)} -171 ${X(-5)} -171 ${X(-9)} -168.600z`;
						return (
							fill(crown, c.white) +
							inside(
								crown,
								fill('M3.600 -183C8 -178 8.400 -172 6.600 -166H13V-183z', c.whiteShade) +
									line(
										'M-4 -181C-5 -177 -5 -174 -4.600 -170M4 -181C5 -177 5 -174 4.600 -170',
										c.whiteShade,
										0.7
									)
							) +
							dot([0, -175.6], 2, c.red) +
							fill(
								`M${X(-9)} -169.200C${X(-5)} -172.600 ${X(5)} -172.600 ${X(9)} -169.200C${X(8.6)} -166.800 ${X(5)} -166.400 0 -166.400C${X(-5)} -166.400 ${X(-8.6)} -166.800 ${X(-9)} -169.200z`,
								c.red
							) +
							line(
								`M${X(-7.4)} -168C${X(-3)} -167.200 ${X(3)} -167.200 ${X(7.4)} -168`,
								c.redDark,
								0.9
							)
						);
					})();
		return {
			neck: behindHead + neck,
			head: `${ear(-1)}${ear(1)}${fill(face, c.skin)}${inside(face, shade)}${hairline}${fill(glasses, c.yellow)}${inside(
				glasses,
				fill(
					'M3.600 -170C5 -166 4.600 -162 3.600 -159H12V-170zM-4.400 -170C-3 -166 -3.400 -162 -4.400 -159H0V-170z',
					c.red,
					'opacity=".7"'
				) +
					line(
						`M${X(-6.4)} -166L${X(-5.4)} -163M${X(2.2)} -166.400L${X(2.9)} -164`,
						c.white,
						0.9,
						'opacity=".8"'
					)
			)}${line(`M${X(-8)} -167.200C${X(-4)} -168.400 ${X(4)} -168.400 ${X(8)} -167.200`, c.ink, 1)}${top}`,
			tail
		};
	};
	/**
	 * The runner seen from behind, with the ground on y = 0: the right foot carries, the left one has
	 * just left the ground and shows its sole. The right arm swings back, the left one forward.
	 */
	const runBehind = (who = 'man') => {
		const c = WHO[who];
		const her = who === 'woman';
		const wide = her ? 0.88 : 1;
		/** A limb from a to b through [share of the way, half its width]. */
		const limb = (a, b, widths) => {
			const q = beside(a, b);
			return blob([
				...widths.map(([t, half]) => q(t, half)),
				...[...widths].reverse().map(([t, half]) => q(t, -half))
			]);
		};
		/** Both arms; `far` is the one that swings forward, so its lower half is behind the body. */
		const elbow = (far) => (far ? [-24 * wide - 0.6, -117.4] : [25 * wide + 0.8, -116]);
		/** The part of an arm above the elbow. */
		const upper = (far) => {
			const arm = limb([(far ? -17.4 : 17.4) * wide, -139.6], elbow(far), [
				[-0.13, 2],
				[0.02, 4.7],
				[0.16, 5.4],
				[0.45, 4.9],
				[0.8, 4.1],
				[1.06, 3.7],
				[1.16, 1.8]
			]);
			return (
				fill(arm, c.skin) +
				inside(
					arm,
					line(
						far ? `M-13 -140L${-19.4 * wide} -114` : `M${24.6 * wide} -142L${30.4 * wide} -112`,
						c.skinShade,
						5
					) +
						fold(
							[far ? -26 : 22, -118],
							[far ? -24 : 25, -116.6],
							[far ? -21 : 28, -118.4],
							0.8,
							c.skinDeep,
							'opacity=".5"'
						)
				)
			);
		};
		/** The lower half of the arm that swings back, in front of the body for us. */
		const back = () => {
			const lower = limb(
				elbow(false),
				[21.6 * wide + 0.6, -102.6],
				[
					[-0.1, 3.4],
					[0.3, 3.7],
					[0.8, 2.7],
					[1.1, 2.4]
				]
			);
			const [x, y] = [21 * wide + 0.6, -99.8];
			return (
				fill(lower, c.skinShade) +
				fill(
					blob([
						[x - 3.4, y - 2.6],
						[x + 0.4, y - 4],
						[x + 3.6, y - 2],
						[x + 3.4, y + 2.4],
						[x + 0.2, y + 3.8],
						[x - 3, y + 2.2]
					]),
					c.skin
				) +
				fold([x - 1.4, y - 1.6], [x + 0.8, y], [x - 0.6, y + 2], 0.7, c.skinDeep, 'opacity=".5"') +
				line(`M${x - 1.6} ${y - 4.8}L${x + 4} ${y - 4}`, c.ink, 2, flat)
			);
		};
		const forward = fill(
			limb(
				elbow(true),
				[-13, -128],
				[
					[-0.1, 3.4],
					[0.4, 3.6],
					[1, 2.6]
				]
			),
			c.skinShade
		);
		/* The leg that carries, on the right. */
		const carry = () => {
			const thigh = blob([
				[1, -92],
				[1.8, -76],
				[3.2, -62],
				[4, -52],
				[4.4, -46],
				[11.8, -46],
				[13.4, -53],
				[15.4, -66],
				[16.6, -80],
				[16, -94]
			]);
			const calf = blob([
				[4.2, -51],
				[3, -43],
				[2.4, -34],
				[3.4, -23],
				[4.4, -14],
				[4.6, -5],
				[9.4, -5],
				[10, -14],
				[12.2, -24],
				[13.8, -34],
				[13.2, -43],
				[11.8, -51]
			]);
			const sock = cuffed(
				[
					[10.8, -15],
					[10, -9],
					[10, -4]
				],
				[
					[4.2, -4],
					[4.2, -9],
					[3.8, -15]
				]
			);
			return (
				fill(calf, c.skin) +
				inside(
					calf,
					line('M14.400 -52C15 -36 12.600 -22 10 -8', c.skinShade, 5) +
						fold([7.4, -44], [8.4, -34], [7.6, -22], 0.9, c.skinDeep, 'opacity=".5"') +
						fold([4.6, -42], [4, -34], [5.4, -25], 0.9, c.skinLight)
				) +
				fill(thigh, c.skin) +
				inside(
					thigh,
					line('M17 -72C16.400 -60 14.600 -52 12.600 -44', c.skinShade, 5) +
						fold([4.6, -50], [8, -47.6], [12, -50.6], 0.9, c.skinDeep, 'opacity=".55"') +
						fold([6, -60], [6.8, -54], [6, -50], 0.8, c.skinDeep, 'opacity=".4"') +
						fold([11.4, -60], [11.2, -54], [11.8, -50], 0.8, c.skinDeep, 'opacity=".4"')
				) +
				fill(sock, c.white) +
				line('M4 -12.600Q7.300 -11.400 10.800 -12.600', c.kit, 1.5, flat) +
				fill(
					'M2.800 -2C2 -6 2.800 -9.600 3.800 -11.800C5.800 -10.400 8.800 -10.400 10.600 -11.800C11.800 -9.600 12.600 -6 11.800 -2z',
					c.red
				) +
				fill(
					'M9 -10.700C10.400 -8 10.600 -5 10 -2H11.800C12.600 -6 11.800 -9.600 10.600 -11.800z',
					c.redDark
				) +
				line('M7.200 -10.200V-4.600', c.white, 1.3) +
				fill(
					'M2.200 -3.400C5 -2.400 9.600 -2.400 12.400 -3.400L12.900 -.900C10 .700 4.600 .700 1.700 -.900z',
					c.white
				) +
				line('M2.200 -.500C5 .700 9.600 .700 12.400 -.500', c.ink, 0.9)
			);
		};
		/* The leg behind, on the left: the heel comes up and the sole looks at us. */
		const swing = () => {
			const thigh = blob([
				[-1, -92],
				[-2, -76],
				[-3.4, -63],
				[-4.6, -54],
				[-6, -49.6],
				[-12.4, -49.6],
				[-14.2, -55],
				[-15.8, -68],
				[-16.6, -80],
				[-16, -94]
			]);
			const calf = blob([
				[-4.4, -56],
				[-3.4, -49],
				[-4.2, -41],
				[-5.6, -34],
				[-11.6, -34],
				[-13.6, -42],
				[-14.2, -50],
				[-12.8, -57]
			]);
			const sole =
				'M-13 -31C-13.400 -36.600 -4.200 -36.600 -4.400 -31C-4.600 -26.600 -2.800 -23 -2.800 -17.600C-2.800 -12 -5.400 -9.600 -8.400 -9.600C-11.600 -9.600 -13.800 -12.400 -13.600 -17.600C-13.400 -23 -12.600 -26.600 -13 -31z';
			return (
				fill(thigh, c.skin) +
				inside(thigh, line('M-3 -76C-3.600 -66 -5 -56 -7 -50', c.skinShade, 5)) +
				fill(calf, c.skin) +
				inside(
					calf,
					line('M-3.200 -58C-2.200 -48 -4 -40 -5.600 -32', c.skinShade, 4) +
						fold([-9, -53], [-8.4, -47], [-9, -40], 0.9, c.skinDeep, 'opacity=".5"')
				) +
				fold([-12.2, -56], [-8.6, -54], [-5, -56], 0.9, c.skinDeep, 'opacity=".55"') +
				fill('M-12.400 -40.500Q-8.600 -39.200 -5 -40.500L-4.900 -32H-12.600z', c.white) +
				line('M-12.500 -38.600Q-8.600 -37.300 -4.900 -38.600', c.kit, 1.5, flat) +
				fill(
					'M-13 -31C-13.600 -35 -12.800 -37 -12 -37.600C-9.800 -36.400 -7.400 -36.400 -5.400 -37.600C-4.600 -37 -3.800 -35 -4.400 -31z',
					c.red
				) +
				fill(sole, c.white) +
				inside(
					sole,
					fill(
						'M-11.800 -30.600C-11.800 -34.400 -5.600 -34.400 -5.600 -30.600C-5.800 -27 -5.400 -26 -5.400 -24.600H-11.600C-11.400 -26 -11.600 -27 -11.800 -30.600zM-11.800 -22.600H-4.800C-4.400 -21 -4.100 -19.600 -4.100 -17.600C-4.100 -13 -6 -10.900 -8.400 -10.900C-10.900 -10.900 -12.500 -13.200 -12.300 -17.600C-12.200 -19.600 -12.100 -21 -11.800 -22.600z',
						c.yellow
					) +
						line(
							'M-13 -29H-4M-13 -26.800H-4M-14 -20H-2M-14 -17.400H-2M-14 -14.800H-2',
							c.ink,
							0.7,
							'opacity=".55"'
						) +
						line('M-3 -34C-3.600 -26 -1.600 -22 -2.600 -10', c.whiteShade, 1.8)
				)
			);
		};
		const shorts = `M${-13.6 * wide} -104H${13.6 * wide}C17.600 -97 18.600 -85 19 -71.600L2.800 -68.600C1.800 -73 .900 -76.600 0 -79.600C-.900 -76.600 -1.800 -73.600 -2.800 -70.400L-18.800 -73.200C-18.600 -86 -17.600 -97 ${-13.6 * wide} -104z`;
		const half = [
			[5.6, -148.4],
			[11 * wide, -145.8],
			[18 * wide, -143],
			[20.4 * wide, -137.6],
			[17.4 * wide, -128],
			[16 * wide, -119],
			[13.4 * wide, -109],
			[13.8 * wide, -101],
			[15, -98]
		];
		const skin = `M0 -146.400L${at(half[0])}${flow(half)}H-15L${at(flip(half)[8])}${flow(flip(half).reverse())}z`;
		const edge = [
			[7.4, -147.6],
			[12.6 * wide, -145.4],
			[11.4 * wide, -138],
			[13.6 * wide, -131.6],
			[17.2 * wide, -127.4],
			[16.2 * wide, -119],
			[13.9 * wide, -109],
			[14.2 * wide, -101],
			[15.4, -94.6]
		];
		const shirt = `M0 -140.400C3.600 -140.600 6 -143 ${at(edge[0])}${flow(edge)}H-15.200L${at(flip(edge)[8])}${flow(flip(edge).reverse())}C-6 -143 -3.600 -140.600 0 -140.400z`;
		const cap =
			'M-10 -158.600C-10.800 -168.400 -6.800 -173 0 -173C6.800 -173 10.800 -168.400 10 -158.600C6 -156.400 -6 -156.400 -10 -158.600z';
		const head =
			fill('M-4.800 -152H4.800L5.800 -143.600C3 -141.800 -3 -141.800 -5.800 -143.600z', c.skin) +
			fill(
				'M1.800 -152H4.800L5.800 -143.600C4.600 -142.800 3.400 -142.600 2.600 -142.500z',
				c.skinShade
			) +
			fill(circleAt(-9.7, -157.4, 2.2) + circleAt(9.7, -157.4, 2.2), c.skinShade) +
			fill(
				'M-9.400 -161C-10 -154.600 -7.200 -149.800 -4 -148.600C-2 -149.600 2 -149.600 4 -148.600C7.200 -149.800 10 -154.600 9.400 -161z',
				c.hair
			) +
			line(
				'M-6 -157C-6 -153.600 -5 -151.400 -3.800 -150.200M0 -156.600V-151M5.600 -157C5.600 -153.600 4.800 -151.400 3.800 -150.200',
				c.hairLight,
				0.7,
				'opacity=".7"'
			) +
			fill(cap, c.white) +
			inside(
				cap,
				fill('M3.600 -174C8 -170 8.400 -160 7 -156H12V-174z', c.whiteShade) +
					line(
						'M0 -173.400V-166M-6.600 -171C-7.400 -167 -7.200 -162 -6.800 -157M6.600 -171C7.400 -167 7.200 -162 6.800 -157',
						c.whiteShade,
						0.8
					) +
					line('M-11 -159.400C-6 -157 6 -157 11 -159.400', c.kit, 2.6)
			) +
			fill(
				'M-4.400 -158C-4.400 -164.600 4.400 -164.600 4.400 -158C2 -157.400 -2 -157.400 -4.400 -158z',
				c.hair
			) +
			dot([0, -172.6], 1, c.kit) +
			(her
				? fill(
						'M-2.200 -160.600C1 -162.600 4.600 -160.600 6.600 -156C8.800 -151 7.600 -146 10.600 -140.600C5.600 -141.400 2.400 -145.600 1.600 -150.600C1 -154.600 -1 -157 -2.200 -160.600z',
						c.hair
					) +
					line('M1.600 -159.400C4.600 -156 4.400 -149 7.400 -143.600', c.hairLight, 0.9) +
					line('M-1.600 -160.200L2.800 -161.200', c.red, 1.8)
				: '');
		return (
			`<ellipse cx="2" cy="1" rx="25" ry="3.600" fill="currentColor" opacity=".28"/>` +
			forward +
			carry() +
			swing() +
			fill(shorts, c.kitDark) +
			inside(
				shorts,
				line('M19.800 -106C18 -96 19 -84 19.600 -68', c.kitDeep, 6) +
					line('M-16.800 -104C-19 -94 -19.400 -84 -19.600 -70', c.kit, 3) +
					line('M-19.600 -75.400L-2.400 -72.600M2.400 -70.800L20 -74', c.white, 0.9, flat) +
					fold([0.4, -98], [-0.6, -88], [0, -79], 0.9, c.kitDeep) +
					fold([4, -84], [8.6, -80], [13.6, -82], 1.1, c.kitDeep, 'opacity=".7"') +
					fold([-13, -84], [-8.6, -81.6], [-4, -85], 1.1, c.kitDeep, 'opacity=".7"')
			) +
			fill(skin, c.skin) +
			inside(
				skin,
				line(`M${21 * wide} -146C${19 * wide} -132 ${17 * wide} -120 15 -100`, c.skinShade, 5)
			) +
			back() +
			fill(shirt, c.kit) +
			inside(
				shirt,
				line(
					`M${18.4 * wide} -132C${16 * wide} -120 ${13 * wide} -110 16 -96`,
					c.kitDark,
					7,
					'opacity=".75"'
				) +
					line('M-24 -116.600Q0 -112.600 24 -116.600', c.white, 4, flat) +
					line('M-24 -112.900Q0 -108.900 24 -112.900', c.yellow, 1.5, flat) +
					fold([0, -139], [-0.8, -128], [0, -119], 0.9, c.kitDark, 'opacity=".7"') +
					fold([-5.6, -136], [-10.4, -131], [-9.4, -124], 1.2, c.kitDark, 'opacity=".55"') +
					fold([5.6, -136], [10.4, -131], [9.4, -124], 1.2, c.kitDark, 'opacity=".7"') +
					fold([-12, -106], [-6, -103], [1, -104.6], 1, c.kitDark, 'opacity=".5"')
			) +
			line(
				'M0 -140.400C3.600 -140.600 6 -143 7.400 -147.600M0 -140.400C-3.600 -140.600 -6 -143 -7.400 -147.600',
				c.white,
				1.1
			) +
			head +
			upper(true) +
			upper(false)
		);
	};
	/** The rider or the runner from the front, standing with the soles on y = 0. */
	const front = (who = 'man', { run = false, tight = false } = {}) => {
		const c = WHO[who];
		const her = who === 'woman';
		const h = headFront(c, her, run ? 'cap' : 'helmet');
		const body = her
			? [
					[5.8, -148.4],
					[11, -145.6],
					[16, -142.6],
					[17, -137],
					[14.6, -129],
					[14.8, -122],
					[12.6, -113],
					[11.8, -107],
					[14, -99],
					[17, -90],
					[17.2, -88],
					[8, -86.6]
				]
			: [
					[6.2, -148.6],
					[12, -146.4],
					[18.4, -143.4],
					[19.6, -138],
					[16.6, -129],
					[16.8, -121],
					[14.8, -112],
					[14, -105],
					[14.8, -97],
					[16.4, -90],
					[16.4, -88],
					[8, -86.6]
				];
		const torsoShape = `M${at([0, -146.6])}L${at(body[0])}${flow(body)}L0 -86.200L${at([-body[11][0], body[11][1]])}${flow(flip(body).reverse())}z`;
		const singlet = `M0 -139.500C3.400 -139.500 5.600 -142 6.600 -147.600L${her ? '10.600 -146' : '12 -146.400'}C${her ? '10.800 -139 11.400 -134 15.600 -130' : '12.400 -139 13.600 -133 17.600 -129.500'}${flow(
			her
				? [
						[15.6, -130],
						[15.2, -122],
						[13, -113],
						[12.4, -107],
						[14.6, -99],
						[17.8, -86.6]
					]
				: [
						[17.6, -129.5],
						[17.6, -121],
						[15.8, -112],
						[15, -105],
						[15.8, -97],
						[17.2, -86.6]
					]
		)}Q9 -83.800 0 -83.600`;
		/** Draws only inside a shape and its mirror image. */
		const mirror = (d, art) => {
			const name = id('both');
			return `<clipPath id="${name}"><path d="${d}z"/><path d="${d}z" transform="scale(-1 1)"/></clipPath><g clip-path="url(#${name})">${art}</g>`;
		};
		const hips = 'M-6 -93H6L4 -78.400Q0 -76.600 -4 -78.400z';
		const w = her ? 1.2 : 0;
		const shortLeg =
			run && !tight
				? /* Loose shorts with a slit. */
					`M0 -92H${n(15 + w)}C${n(17.4 + w)} -84 ${n(19 + w)} -76 ${n(19.6 + w)} -67.500C14 -65.500 7 -65.800 1.800 -68L.400 -79z`
				: `M0 -92H${n(15 + w)}C${n(17.4 + w)} -84 ${n(18 + w)} -72 ${n(16.6 + w * 0.8)} -59.500C12 -58 7 -58.200 3.600 -59.800L.600 -79z`;
		/** One leg of the shorts. */
		const shorts = (far) =>
			fill(shortLeg, c.kitDark) +
			inside(
				shortLeg,
				line(`M${n(18 + w)} -94C${n(20 + w)} -80 ${n(19 + w)} -68 ${n(18 + w)} -56`, c.kitDeep, 6) +
					fold([3, -80], [6, -78], [9, -82], 0.8, c.kitDeep, 'opacity=".8"') +
					fold(
						[7, -88],
						[9.4, -78],
						[8.6, -67],
						1.2,
						c.kit,
						far ? 'opacity=".3"' : 'opacity=".65"'
					) +
					(run && !tight
						? line(
								`M${n(17.4 + w)} -92C${n(18.2 + w)} -84 ${n(17.4 + w)} -76 ${n(16.6 + w)} -66`,
								c.white,
								1.3
							) + line('M0 -68.200Q9 -63.600 21 -67.700', c.kit, 1.6)
						: line('M0 -64.700Q9 -61.800 21 -64.900', c.white, 0.8, flat) +
							line('M0 -62.200Q9 -59.300 21 -62.400', c.kit, 3.2, flat))
			);
		const legs = [true, false]
			.map((left) => {
				const art =
					legFront(c, her, left) +
					sockFront(run ? -15 : -26, c, her) +
					(run ? runShoeFront(c) : shoeFront(c)) +
					shorts(left);
				return left ? other(art) : art;
			})
			.join('');
		const chest = her
			? line(
					'M-14 -124.600C-11 -119.600 -4.600 -119.600 -1.600 -123.600M1.600 -123.600C4.600 -119.600 11 -119.600 14 -124.600',
					c.kitDark,
					1.2,
					'opacity=".55"'
				) + fold([-13, -131], [-10, -127], [-11, -122], 1.6, c.kitLight, 'opacity=".55"')
			: line(
					'M-14.600 -126.600C-11 -123 -4.600 -123 -1.600 -125.600M1.600 -125.600C4.600 -123 11 -123 14.600 -126.600',
					c.kitDark,
					1.2,
					'opacity=".5"'
				) + fold([-14, -138], [-11, -133], [-12, -126], 1.8, c.kitLight, 'opacity=".55"');
		const shading =
			line(
				her
					? 'M18 -146C17 -134 16 -122 12.600 -111C12 -104 16.500 -96 17.600 -84'
					: 'M20 -146C18.400 -134 17.600 -122 15 -110C14.400 -102 16.500 -94 17 -84',
				c.kitDark,
				7,
				'opacity=".55"'
			) +
			fold([-12, -112], [-6, -108], [-1, -109.5], 0.9, c.kitDark, 'opacity=".5"') +
			fold([13, -108], [7, -104], [2, -105.5], 0.9, c.kitDark, 'opacity=".6"') +
			fold([-14, -101], [-9, -98], [-4, -99], 0.8, c.kitDark, 'opacity=".45"');
		const bands =
			line('M-24 -115.200Q0 -112.600 24 -115.200', c.white, 5, flat) +
			line('M-24 -111.600Q0 -109 24 -111.600', c.yellow, 1.2, flat);
		const jersey = run
			? mirror(
					singlet,
					`<rect x="-26" y="-150" width="52" height="66" fill="${c.kit}"/>${shading}${bands}${chest}`
				) +
				line(
					`M0 -139.500C3.400 -139.500 5.600 -142 6.600 -147.600M0 -139.500C-3.400 -139.500 -5.600 -142 -6.600 -147.600`,
					c.white,
					1.5
				) +
				line(
					her
						? 'M10.600 -146C10.800 -139 11.400 -134 15.600 -130M-10.600 -146C-10.800 -139 -11.400 -134 -15.600 -130'
						: 'M12 -146.400C12.400 -139 13.600 -133 17.600 -129.500M-12 -146.400C-12.400 -139 -13.600 -133 -17.600 -129.500',
					c.kitDark,
					1.1
				)
			: fill(torsoShape, c.kit) +
				inside(torsoShape, shading + bands + chest) +
				/* The zip and the collar. */
				line('M0 -146V-87', c.kitDeep, 0.9) +
				`<rect x="-.900" y="-142.500" width="1.800" height="3.400" rx=".7" fill="${c.white}"/>` +
				fill(
					'M-6.800 -149.200C-4 -146.600 -1.600 -145.600 0 -145.400C1.600 -145.600 4 -146.600 6.800 -149.200L7.200 -146.200C4.600 -143.600 2 -142.400 0 -142.200C-2 -142.400 -4.600 -143.600 -7.200 -146.200z',
					c.kitDark
				) +
				line(
					'M-6.800 -148.800C-4 -146.300 -1.600 -145.300 0 -145.100C1.600 -145.300 4 -146.300 6.800 -148.800',
					c.kitLight,
					0.7
				);
		const skinTorso = run
			? fill(torsoShape, c.skin) +
				inside(
					torsoShape,
					line(
						'M-9.600 -144.200Q-5 -142.400 -1.600 -142.800M9.600 -144.200Q5 -142.400 1.600 -142.800',
						c.skinDeep,
						0.8,
						'opacity=".55"'
					)
				)
			: '';
		const arms =
			other(armFront(c, her, { bare: run, glove: !run, left: true })) +
			armFront(c, her, { bare: run, watch: true, glove: !run });
		const hem = run
			? ''
			: line(`M-${n(16.4 + w)} -88Q0 -85.400 ${n(16.4 + w)} -88`, c.whiteShade, 1.1);
		return `<g>${legs}${fill(hips, c.kitDark)}${h.neck}${skinTorso}${arms}${jersey}${hem}${h.head}${h.tail}</g>`;
	};

	/** The bike packed for a holiday: bags, a rolled mat and a straw hat on the saddle. */
	const packed = (who = 'man') => {
		const c = WHO[who];
		/** One travel bag with its lid and strap. */
		const bag = (x, y, w, h, color, dark, light) =>
			fill(
				`M${x} ${y + 3}Q${x} ${y} ${x + 3} ${y}H${x + w - 3}Q${x + w} ${y} ${x + w} ${y + 3}L${x + w - 1.5} ${y + h - 4}Q${x + w - 2} ${y + h} ${x + w - 6} ${y + h}H${x + 6}Q${x + 2} ${y + h} ${x + 1.5} ${y + h - 4}z`,
				color
			) +
			fill(
				`M${x + w * 0.66} ${y}H${x + w - 3}Q${x + w} ${y} ${x + w} ${y + 3}L${x + w - 1.5} ${y + h - 4}Q${x + w - 2} ${y + h} ${x + w - 6} ${y + h}H${x + w * 0.62}z`,
				dark
			) +
			fill(
				`M${x - 0.8} ${y + 2.5}Q${x - 0.5} ${y - 1.6} ${x + 4} ${y - 1.6}H${x + w - 4}Q${x + w + 0.5} ${y - 1.6} ${x + w + 0.8} ${y + 2.5}L${x + w} ${y + h * 0.3}Q${x + w / 2} ${y + h * 0.42} ${x} ${y + h * 0.3}z`,
				light
			) +
			line(
				`M${x + w * 0.28} ${y + h * 0.18}V${y + h * 0.56}M${x + w * 0.72} ${y + h * 0.18}V${y + h * 0.56}`,
				c.ink,
				1.3
			) +
			line(`M${x + w * 0.28} ${y + h * 0.5}v.1M${x + w * 0.72} ${y + h * 0.5}v.1`, c.metal, 2.4);
		return (
			F.alone(who, { water: 1 }) +
			/* The rack and what lies on it. */
			line('M-14 -40H20M0 0L-9 -40M2 0L14 -40', c.carbon, 1.5) +
			fill('M-16 -51C-19 -51 -19 -41 -16 -41H15C18 -41 18 -51 15 -51z', '#3fae8c') +
			line('M-16 -49.500H15', '#7ddcb9', 1.2) +
			dot([15.5, -46], 5, '#2c8268') +
			F.ring([15.5, -46], 2.8, 0.9, '#7ddcb9') +
			line('M-9 -51V-41M7 -51V-41', c.ink, 1.3) +
			bag(-20, -37, 36, 33, '#fbb13c', '#dd8a1c', '#ffcf74') +
			bag(82, -26, 25, 25, '#fbb13c', '#dd8a1c', '#ffcf74') +
			bag(90, -60, 17, 15, '#3d5f8f', '#2b456b', '#5a80b5') +
			/* The hat. */
			fill('M2 -66C8 -71 32 -71 38 -66C32 -63.500 8 -63.500 2 -66z', '#e3b064') +
			fill('M10 -68C10 -77 30 -77 30 -68C24 -66.500 16 -66.500 10 -68z', '#f3cb86') +
			line('M10.200 -69.500C16 -67.800 24 -67.800 29.800 -69.500', c.red, 2)
		);
	};
	/** A fan on a stand, blowing to the right. */
	const fan = (body = '#fff3ea', dark = '#8f2412', blade = '#ffc2ae') =>
		fill('M-13 34C-13 30 13 30 13 34z', dark) +
		line('M0 31V-28', dark, 2.6) +
		dot([0, -46], 21, body, 'opacity=".25"') +
		fill(
			[0, 120, 240]
				.map((d) => {
					/** A point of the fan's blade, turned along with it. */
					const p = (x, y) => at(add([0, -46], turn([x, y], d)));
					return `M${p(0, 0)}C${p(8, -4)} ${p(16, -10)} ${p(13, -17)}C${p(4, -20)} ${p(-3, -10)} ${p(0, 0)}z`;
				})
				.join(''),
			blade
		) +
		F.ring([0, -46], 21, 1.8, dark) +
		F.ring([0, -46], 14, 0.7, dark) +
		line(
			[15, 45, 75, 105, 135, 165]
				.map(
					(d) => `M${at(add([0, -46], turn([21, 0], d)))}L${at(add([0, -46], turn([-21, 0], d)))}`
				)
				.join(''),
			dark,
			0.6
		) +
		dot([0, -46], 3.6, dark);

	/** Text for 0, 1, 2 and so on, joined together. */
	const range2 = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');
	/** The cat, sitting on y = 0 and looking up at somebody on its right; about 32 cm high. */
	const catSits = (fur = '#f2a03d', dark = '#cf7a1f', light = '#ffd9a0') => {
		const body =
			'M-8.600 .600C-14 -6.500 -12.400 -15 -6.800 -20C-3 -23.400 3.400 -24 6.600 -20.400C9.600 -17 9.400 -11 9.200 -6L10 .600z';
		const face =
			'M1.200 -24.500C.600 -28.500 2.600 -31.800 6.200 -33C9.800 -34.200 13.400 -32.800 14.800 -30C16.200 -28.600 16.400 -26.800 15 -25.600C13.800 -21.400 10.400 -19 6.800 -19.400C3.800 -19.800 1.600 -21.600 1.200 -24.500z';
		return (
			// The tail lies round it on the floor.
			line(
				'M-8 -1.600C-14 .400 -19 -1.400 -20.500 -5C-21.500 -8 -20 -10.500 -17.600 -10.500',
				dark,
				3.8
			) +
			line(
				'M-8 -2C-14 0 -18.600 -1.800 -20 -5.200C-20.800 -7.800 -19.600 -10 -17.700 -10.200',
				fur,
				3
			) +
			line('M-18.800 -9.800L-20.600 -8M-17 -1.700L-17.600 .100M-13.500 -.700L-13.800 1', dark, 1) +
			fill(body, fur) +
			inside(
				body,
				line(
					'M-14 -13Q-9 -13.500 -6 -10.500M-13.500 -17.500Q-7 -18 -3.500 -15M-10 -21.500Q-3 -21.500 0 -18.500',
					dark,
					1.7
				) +
					fill('M5.500 -22C11 -19 11 -8 9.500 -3L6.600 -4C7.600 -10 7 -17 3.600 -20z', light) +
					line('M-11 1C-13 -8 -6 -13.500 -1 -10', dark, 1.1)
			) +
			fill('M-8.600 .600C-10 -8 -4 -11.500 0 -8.500C3 -6 3.500 -2.500 3 .600z', fur) +
			line('M-6.400 -9C-2 -11.300 3.600 -7 3 -1', dark, 0.9) +
			fill('M-4 -1.900H3.800C5.900 -1.900 5.900 .600 3.800 .600H-4z', fur) +
			// The front legs.
			line('M6 -13C6.600 -8 6.200 -4 6.800 -1.200', dark, 3.6) +
			line('M8 -14C9 -9 8.600 -4 9.200 -1.200', fur, 3.6) +
			fill('M7.200 -2H11C13.200 -2 13.200 .800 11 .800H7.200z', light) +
			// The ears and the head, tilted up.
			fill('M2 -28L-1.600 -35.500L6 -32.600z', dark) +
			fill('M4.400 -31.500L3.600 -39.200L10.400 -33.600z', fur) +
			fill('M5.400 -32.800L5 -37L8.800 -33.800z', '#f7c7b0') +
			fill(face, fur) +
			inside(
				face,
				line(
					'M2 -31.500L5.600 -29.200M.500 -28.500L4.200 -27.200M8.200 -34.500L8.800 -31.200M11 -34L10.600 -31.200',
					dark,
					1.1
				) +
					fill(
						'M10.600 -27.500C12.500 -29.500 16 -29.600 17.500 -27C17 -23 13 -20 9.500 -20.500C8.600 -23 9 -25.800 10.600 -27.500z',
						light
					)
			) +
			fill('M14.600 -29.600L16.200 -28.900C16.300 -28 15.600 -27.500 14.900 -27.700z', '#a8464a') +
			// An eye that looks up.
			`<ellipse rx="1.200" ry="1.500" transform="translate(10.600 -29.400) rotate(24)" fill="#3a2413"/>` +
			dot([11.1, -30], 0.45, '#fff') +
			line('M9 -30.700C9.700 -31.500 11.200 -31.700 12.300 -31', dark, 0.7) +
			line('M12.500 -25.500L6.500 -26.500M12.500 -24.300L7 -23.500', '#fff6e6', 0.4) +
			line('M14.800 -27.500Q13.800 -25.500 11.800 -25.300', '#8d4a1c', 0.6)
		);
	};
	/** A bathroom scale with a dial; you stand on y = 0. `turn` moves the needle, in degrees. */
	const scale = (
		turnBy = 0,
		{
			body = '#0d3338',
			edge = '#2f6a70',
			mat = '#1a4a50',
			dial = '#ffffff',
			needle = '#f0533f',
			wide = 34
		} = {}
	) => {
		const w = wide;
		return (
			fill(
				`M${-w + 4} -5.500H${w - 4}C${w - 2} -5.500 ${w - 1} -5 ${w - 0.4} -4L${w + 1.6} 2H${-w - 1.6}L${-w + 0.4} -4C${-w + 1} -5 ${-w + 2} -5.500 ${-w + 4} -5.500z`,
				mat
			) +
			line(
				range2(
					9,
					(i) =>
						`M${n(-w + 6 + i * ((2 * w - 12) / 8))} -4L${n((-w + 5 + i * ((2 * w - 10) / 8)) * 1.03)} 1`
				),
				edge,
				0.7,
				'opacity=".8"'
			) +
			fill(
				`M${-w - 1.6} 1.600H${w + 1.6}V8C${w + 1.6} 11 ${w} 12.500 ${w - 2} 12.500H${-w + 2}C${-w} 12.500 ${-w - 1.6} 11 ${-w - 1.6} 8z`,
				body
			) +
			line(`M${-w - 0.8} 2.200H${w + 0.8}`, edge, 1) +
			fill(
				`M${w - 6} 3H${w + 1.6}V8C${w + 1.6} 11 ${w} 12.500 ${w - 2} 12.500H${w - 9}z`,
				'#000',
				'opacity=".16"'
			) +
			// The dial.
			fill(
				'M-10.600 11.500C-10.600 5.600 -6 1.200 0 1.200C6 1.200 10.600 5.600 10.600 11.500z',
				edge
			) +
			fill(
				'M-9.400 11.200C-9.400 6.200 -5.200 2.300 0 2.300C5.200 2.300 9.400 6.200 9.400 11.200z',
				dial
			) +
			line(
				[-72, -54, -36, -18, 0, 18, 36, 54, 72]
					.map(
						(d, i) =>
							`M${at(add([0, 11], turn([0, -8], d)))}L${at(add([0, 11], turn([0, i % 2 ? -6.9 : -6], d)))}`
					)
					.join(''),
				body,
				0.55
			) +
			line(`M0 10.400L${at(add([0, 11], turn([0, -7.2], turnBy)))}`, needle, 0.95) +
			fill('M-1.800 11.200A1.800 1.800 0 0 1 1.800 11.200z', body) +
			line('M-6.600 6.200C-5 4.200 -3 3.300 -1.200 3.100', '#fff', 0.7, 'opacity=".9"') +
			fill(`M${-w + 3} 12.500h6v1.500h-6zM${w - 9} 12.500h6v1.500h-6z`, body)
		);
	};
	/** A heart with a light and a dark side, about 11 cm wide, around [0, 0]. */
	const heart = (color = '#f0533f', dark = '#c93a2c', light = '#ff8d76') => {
		const shape =
			'M0 5.600C-4.800 2.400 -6 -.200 -6 -2.400A3.150 3.150 0 0 1 0 -3.500A3.150 3.150 0 0 1 6 -2.400C6 -.200 4.800 2.400 0 5.600z';
		return (
			fill(shape, color) +
			inside(
				shape,
				fill('M4.600 -6C6.200 -1 2 3.200 -2 6.500H8V-6z', dark, 'opacity=".7"') +
					line('M-4.400 -2.200C-4.300 -3.600 -3.400 -4.200 -2.400 -4.200', light, 1.3) +
					dot([-4.2, -0.2], 0.6, light)
			)
		);
	};
	return {
		runBehind,
		other,
		flip,
		both,
		helmetBack,
		behind,
		behindShadow,
		front,
		legFront,
		armFront,
		lit,
		headFront,
		packed,
		fan,
		catSits,
		scale,
		heart
	};
})();
